import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException
} from "@nestjs/common";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { RowDataPacket } from "mysql2/promise";
import { randomUUID } from "node:crypto";
import { AppConfigService } from "../../config/app-config.service";
import { DatabaseService } from "../../database/database.service";
import { AuthTokenPayload, AuthUser } from "./auth.types";
import { SmsVerificationService } from "./sms-verification.service";

const ADMIN_INVITE_CODE = "AABBCC";
type VerificationScene = "REGISTER" | "LOGIN";

const message = {
  incompleteRegister:
    "\u8bf7\u5b8c\u6574\u586b\u5199\u7528\u6237\u540d\u3001\u5bc6\u7801\u3001\u786e\u8ba4\u5bc6\u7801\u548c\u624b\u673a\u53f7\u3002",
  passwordTooShort: "\u5bc6\u7801\u81f3\u5c11\u9700\u8981 6 \u4f4d\u3002",
  passwordMismatch: "\u4e24\u6b21\u8f93\u5165\u7684\u5bc6\u7801\u4e0d\u4e00\u81f4\u3002",
  invalidPhone: "\u8bf7\u8f93\u5165 11 \u4f4d\u624b\u673a\u53f7\u3002",
  invalidVerificationCode:
    "\u9a8c\u8bc1\u7801\u9519\u8bef\u6216\u5df2\u5931\u6548\uff0c\u8bf7\u91cd\u65b0\u8f93\u5165\u3002",
  invalidAdminCode: "\u7ba1\u7406\u5458\u8eab\u4efd\u7801\u4e0d\u6b63\u786e\u3002",
  phoneExists: "\u8be5\u624b\u673a\u53f7\u5df2\u6ce8\u518c\uff0c\u8bf7\u76f4\u63a5\u767b\u5f55\u3002",
  usernameExists: "\u8be5\u7528\u6237\u540d\u5df2\u5b58\u5728\uff0c\u8bf7\u66f4\u6362\u4e00\u4e2a\u7528\u6237\u540d\u3002",
  adminRegisterSuccess:
    "\u6ce8\u518c\u6210\u529f\uff0c\u5df2\u521b\u5efa\u7ba1\u7406\u5458\u8d26\u53f7\u3002",
  registerSuccess: "\u6ce8\u518c\u6210\u529f\uff0c\u8bf7\u524d\u5f80\u767b\u5f55\u3002",
  loginMissing: "\u8bf7\u8f93\u5165\u7528\u6237\u540d\u548c\u5bc6\u7801\u3002",
  loginFailed: "\u7528\u6237\u540d\u6216\u5bc6\u7801\u9519\u8bef\u3002",
  phoneNotFound:
    "\u8be5\u624b\u673a\u53f7\u5c1a\u672a\u6ce8\u518c\uff0c\u8bf7\u5148\u6ce8\u518c\u3002",
  verificationCodeSent: "\u9a8c\u8bc1\u7801\u5df2\u53d1\u9001\uff0c\u8bf7\u7559\u610f\u77ed\u4fe1\u3002",
  sessionExpired:
    "\u767b\u5f55\u72b6\u6001\u5df2\u5931\u6548\uff0c\u8bf7\u91cd\u65b0\u767b\u5f55\u3002",
  accountDisabled: "\u5f53\u524d\u8d26\u53f7\u4e0d\u53ef\u7528\uff0c\u8bf7\u8054\u7cfb\u7ba1\u7406\u5458\u3002",
  loginSuccess: "\u767b\u5f55\u6210\u529f\u3002"
} as const;

interface RegisterInput {
  username: string;
  password: string;
  confirmPassword: string;
  phone: string;
  verificationCode: string;
  inviteCode?: string;
}

interface PasswordLoginInput {
  username: string;
  password: string;
}

interface PhoneLoginInput {
  phone: string;
  verificationCode: string;
}

interface SendVerificationCodeInput {
  phone: string;
  scene: VerificationScene;
}

interface AuthUserRow extends RowDataPacket {
  id: string;
  phone: string;
  password_hash: string;
  status: "ACTIVE" | "DISABLED";
  username: string;
  role: "user" | "admin";
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(SmsVerificationService)
    private readonly smsVerificationService: SmsVerificationService
  ) {}

  async sendVerificationCode(input: SendVerificationCodeInput) {
    const phone = input.phone.trim();

    if (!/^\d{11}$/.test(phone)) {
      throw new BadRequestException(message.invalidPhone);
    }

    await this.assertPhoneAllowedForScene(phone, input.scene);

    const result = await this.smsVerificationService.sendLoginOrRegisterCode(phone);

    return {
      message: result.message || message.verificationCodeSent,
      provider: result.provider,
      retryAfterSeconds: result.retryAfterSeconds,
      expiresInSeconds: result.expiresInSeconds
    };
  }

  async register(input: RegisterInput) {
    const username = input.username.trim();
    const phone = input.phone.trim();
    const inviteCode = (input.inviteCode ?? "").trim();

    if (!username || !phone || !input.password || !input.confirmPassword) {
      throw new BadRequestException(message.incompleteRegister);
    }

    if (input.password.length < 6) {
      throw new BadRequestException(message.passwordTooShort);
    }

    if (input.password !== input.confirmPassword) {
      throw new BadRequestException(message.passwordMismatch);
    }

    if (!/^\d{11}$/.test(phone)) {
      throw new BadRequestException(message.invalidPhone);
    }

    await this.verifyPhoneCode(phone, input.verificationCode);

    if (inviteCode && inviteCode !== ADMIN_INVITE_CODE) {
      throw new BadRequestException(message.invalidAdminCode);
    }

    const passwordHash = await bcrypt.hash(input.password, 10);

    const existingByPhone = await this.database.query<RowDataPacket[]>(
      "SELECT id FROM users WHERE phone = ? LIMIT 1",
      [phone]
    );

    if (existingByPhone.length > 0) {
      throw new BadRequestException(message.phoneExists);
    }

    const existingByUsername = await this.database.query<RowDataPacket[]>(
      "SELECT id FROM user_profiles WHERE display_name = ? LIMIT 1",
      [username]
    );

    if (existingByUsername.length > 0) {
      throw new BadRequestException(message.usernameExists);
    }

    const role = inviteCode === ADMIN_INVITE_CODE ? "admin" : "user";
    const userId = randomUUID();
    const profileId = randomUUID();
    const adminId = randomUUID();

    await this.database.withTransaction(async (connection) => {
      await connection.execute(
        `
          INSERT INTO users (id, phone, password_hash, status)
          VALUES (?, ?, ?, 'ACTIVE')
        `,
        [userId, phone, passwordHash]
      );

      await connection.execute(
        `
          INSERT INTO user_profiles (id, user_id, display_name, phone)
          VALUES (?, ?, ?, ?)
        `,
        [profileId, userId, username, phone]
      );

      if (role === "admin") {
        await connection.execute(
          `
            INSERT INTO admin_users (id, username, password_hash, is_super_admin)
            VALUES (?, ?, ?, 0)
          `,
          [adminId, username, passwordHash]
        );
      }
    });

    return {
      message: role === "admin" ? message.adminRegisterSuccess : message.registerSuccess,
      user: {
        id: userId,
        username,
        phone,
        role
      } satisfies AuthUser
    };
  }

  async loginWithPassword(input: PasswordLoginInput) {
    const username = input.username.trim();

    if (!username || !input.password) {
      throw new BadRequestException(message.loginMissing);
    }

    const user = await this.findUserByUsername(username);

    if (!user) {
      throw new UnauthorizedException(message.loginFailed);
    }

    await this.ensureUserActive(user);

    const matched = await bcrypt.compare(input.password, user.password_hash);

    if (!matched) {
      throw new UnauthorizedException(message.loginFailed);
    }

    await this.touchLastLogin(user.id);

    return this.buildAuthResponse(user);
  }

  async loginWithPhone(input: PhoneLoginInput) {
    const phone = input.phone.trim();

    if (!/^\d{11}$/.test(phone)) {
      throw new BadRequestException(message.invalidPhone);
    }

    await this.verifyPhoneCode(phone, input.verificationCode);

    const user = await this.findUserByPhone(phone);

    if (!user) {
      throw new NotFoundException(message.phoneNotFound);
    }

    await this.ensureUserActive(user);
    await this.touchLastLogin(user.id);

    return this.buildAuthResponse(user);
  }

  async getCurrentUser(token: string) {
    const payload = this.verifyToken(token);
    const user = await this.findUserById(payload.sub);

    if (!user) {
      throw new UnauthorizedException(message.sessionExpired);
    }

    await this.ensureUserActive(user);

    return {
      user: this.toAuthUser(user)
    };
  }

  private async ensureUserActive(user: AuthUserRow) {
    if (user.status !== "ACTIVE") {
      throw new UnauthorizedException(message.accountDisabled);
    }
  }

  private async touchLastLogin(userId: string) {
    await this.database.execute(
      "UPDATE users SET last_login_at = NOW() WHERE id = ?",
      [userId]
    );
  }

  private async findUserByUsername(username: string) {
    const rows = await this.database.query<AuthUserRow[]>(
      `
        SELECT
          u.id,
          u.phone,
          u.password_hash,
          u.status,
          p.display_name AS username,
          CASE WHEN a.id IS NULL THEN 'user' ELSE 'admin' END AS role
        FROM users u
        INNER JOIN user_profiles p ON p.user_id = u.id
        LEFT JOIN admin_users a ON a.username = p.display_name
        WHERE p.display_name = ?
        LIMIT 1
      `,
      [username]
    );

    return rows[0] ?? null;
  }

  private async findUserByPhone(phone: string) {
    const rows = await this.database.query<AuthUserRow[]>(
      `
        SELECT
          u.id,
          u.phone,
          u.password_hash,
          u.status,
          p.display_name AS username,
          CASE WHEN a.id IS NULL THEN 'user' ELSE 'admin' END AS role
        FROM users u
        INNER JOIN user_profiles p ON p.user_id = u.id
        LEFT JOIN admin_users a ON a.username = p.display_name
        WHERE u.phone = ?
        LIMIT 1
      `,
      [phone]
    );

    return rows[0] ?? null;
  }

  private async findUserById(userId: string) {
    const rows = await this.database.query<AuthUserRow[]>(
      `
        SELECT
          u.id,
          u.phone,
          u.password_hash,
          u.status,
          p.display_name AS username,
          CASE WHEN a.id IS NULL THEN 'user' ELSE 'admin' END AS role
        FROM users u
        INNER JOIN user_profiles p ON p.user_id = u.id
        LEFT JOIN admin_users a ON a.username = p.display_name
        WHERE u.id = ?
        LIMIT 1
      `,
      [userId]
    );

    return rows[0] ?? null;
  }

  private buildAuthResponse(user: AuthUserRow) {
    const authUser = this.toAuthUser(user);
    const accessToken = this.signToken(authUser);

    return {
      message: message.loginSuccess,
      accessToken,
      user: authUser
    };
  }

  private toAuthUser(user: AuthUserRow): AuthUser {
    return {
      id: user.id,
      username: user.username,
      phone: user.phone,
      role: user.role
    };
  }

  private signToken(user: AuthUser) {
    return jwt.sign(
      {
        sub: user.id,
        username: user.username,
        phone: user.phone,
        role: user.role
      },
      this.config.accessTokenSecret,
      {
        expiresIn: "7d"
      }
    );
  }

  private verifyToken(token: string) {
    try {
      return jwt.verify(token, this.config.accessTokenSecret) as AuthTokenPayload;
    } catch {
      throw new UnauthorizedException(message.sessionExpired);
    }
  }

  private async verifyPhoneCode(phone: string, verificationCode: string) {
    await this.smsVerificationService.verifyCode(phone, verificationCode);
  }

  private async assertPhoneAllowedForScene(phone: string, scene: VerificationScene) {
    const user = await this.findUserByPhone(phone);

    if (scene === "REGISTER") {
      if (user) {
        throw new BadRequestException(message.phoneExists);
      }

      return;
    }

    if (!user) {
      throw new NotFoundException(message.phoneNotFound);
    }

    await this.ensureUserActive(user);
  }
}
