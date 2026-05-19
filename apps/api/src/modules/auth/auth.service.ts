import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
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

const message = {
  incompleteRegister: "请完整填写用户名、密码、确认密码和手机号。",
  passwordTooShort: "密码至少需要 6 位。",
  passwordMismatch: "两次输入的密码不一致。",
  invalidPhone: "请输入 11 位手机号。",
  invalidVerificationCode: "验证码错误或已失效，请重新输入。",
  invalidAdminCode: "管理员身份码不正确。",
  phoneExists: "该手机号已注册，请直接登录。",
  usernameExists: "该用户名已存在，请更换一个用户名。",
  adminRegisterSuccess: "注册成功，已创建管理员账号。",
  registerSuccess: "注册成功，请前往登录。",
  loginMissing: "请输入用户名和密码。",
  loginFailed: "用户名或密码错误。",
  phoneNotFound: "该手机号尚未注册，请先注册。",
  verificationCodeSent: "验证码已发送，请留意短信。",
  sessionExpired: "登录状态已失效，请重新登录。",
  accountDisabled: "当前账号不可用，请联系管理员。",
  loginSuccess: "登录成功。"
} as const;

type VerificationScene = "REGISTER" | "LOGIN";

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
  private readonly logger = new Logger(AuthService.name);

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
    try {
      await this.database.execute("UPDATE users SET last_login_at = NOW() WHERE id = ?", [
        userId
      ]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unknown error";
      this.logger.warn(`Failed to update last_login_at for user ${userId}: ${reason}`);
    }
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
