import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException
} from "@nestjs/common";
import jwt from "jsonwebtoken";
import { RowDataPacket } from "mysql2/promise";
import { randomUUID } from "node:crypto";
import { AppConfigService } from "../../config/app-config.service";
import { DatabaseService } from "../../database/database.service";
import { AuthUser } from "../auth/auth.types";
import { hashValue } from "../auth/hash-value";

interface ImpersonationTokenPayload {
  kind: "ADMIN_IMPERSONATION";
  logId: string;
  adminUserId: string;
  targetUserId: string;
}

interface AuthUserRow extends RowDataPacket {
  id: string;
  phone: string;
  password_hash: string;
  status: "ACTIVE" | "DISABLED";
  username: string;
  role: "user" | "admin";
}

interface ImpersonationLogRow extends RowDataPacket {
  id: string;
  admin_user_id: string;
  target_user_id: string;
  admin_username_snapshot: string;
  target_username_snapshot: string;
  token_hash: string;
  issued_at: Date;
  activated_at: Date | null;
  expires_at: Date;
  revoked_at: Date | null;
}

const message = {
  notAllowed: "不能代入当前管理员自己的账号。",
  tokenMissing: "缺少代入令牌。",
  tokenInvalid: "代入令牌无效或已失效。",
  targetNotFound: "未找到需要代入的目标用户。",
  targetDisabled: "目标用户当前不可用，无法代入登录。"
} as const;

@Injectable()
export class ImpersonationService {
  private readonly logger = new Logger(ImpersonationService.name);

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AppConfigService) private readonly config: AppConfigService
  ) {}

  async createImpersonation(adminUser: AuthUser, targetUserId: string) {
    if (adminUser.id === targetUserId) {
      throw new BadRequestException(message.notAllowed);
    }

    const targetUser = await this.findUserById(targetUserId);

    if (!targetUser) {
      throw new NotFoundException(message.targetNotFound);
    }

    if (targetUser.status !== "ACTIVE") {
      throw new BadRequestException(message.targetDisabled);
    }

    const logId = randomUUID();
    const expiresAt = new Date(Date.now() + 20 * 60 * 1000);
    const impersonationToken = jwt.sign(
      {
        kind: "ADMIN_IMPERSONATION",
        logId,
        adminUserId: adminUser.id,
        targetUserId
      } satisfies ImpersonationTokenPayload,
      this.config.accessTokenSecret,
      {
        expiresIn: "20m"
      }
    );

    await this.database.execute(
      `
        INSERT INTO admin_impersonation_logs (
          id,
          admin_user_id,
          target_user_id,
          admin_username_snapshot,
          target_username_snapshot,
          token_hash,
          issued_at,
          expires_at
        )
        VALUES (?, ?, ?, ?, ?, ?, NOW(), ?)
      `,
      [
        logId,
        adminUser.id,
        targetUserId,
        adminUser.username,
        targetUser.username,
        hashValue(impersonationToken),
        expiresAt
      ]
    );

    return {
      log: {
        id: logId,
        adminUserId: adminUser.id,
        adminUsername: adminUser.username,
        targetUserId,
        targetUsername: targetUser.username,
        issuedAt: new Date(),
        activatedAt: null,
        expiresAt,
        revokedAt: null,
        status: "PENDING" as const
      },
      loginUrl: `${this.config.appOriginUser.replace(/\/$/, "")}/auth/impersonate?token=${encodeURIComponent(
        impersonationToken
      )}`
    };
  }

  async exchangeImpersonationToken(token: string) {
    if (!token.trim()) {
      throw new BadRequestException(message.tokenMissing);
    }

    const payload = this.verifyImpersonationToken(token);
    const log = await this.getLog(payload.logId, payload.adminUserId, payload.targetUserId);

    if (
      log.revoked_at ||
      log.expires_at.getTime() <= Date.now() ||
      hashValue(token) !== log.token_hash
    ) {
      throw new UnauthorizedException(message.tokenInvalid);
    }

    const targetUser = await this.findUserById(payload.targetUserId);

    if (!targetUser) {
      throw new NotFoundException(message.targetNotFound);
    }

    if (targetUser.status !== "ACTIVE") {
      throw new UnauthorizedException(message.targetDisabled);
    }

    if (!log.activated_at) {
      await this.database.execute(
        `
          UPDATE admin_impersonation_logs
          SET activated_at = NOW()
          WHERE id = ? AND activated_at IS NULL
        `,
        [log.id]
      );
    }

    const user = this.toAuthUser(targetUser);
    const accessToken = jwt.sign(
      {
        sub: user.id,
        username: user.username,
        phone: user.phone,
        role: user.role,
        impersonationLogId: log.id,
        impersonatorAdminId: payload.adminUserId
      },
      this.config.accessTokenSecret,
      {
        expiresIn: "7d"
      }
    );

    try {
      await this.database.execute("UPDATE users SET last_login_at = NOW() WHERE id = ?", [
        user.id
      ]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unknown error";
      this.logger.warn(`Failed to update last_login_at for user ${user.id}: ${reason}`);
    }

    return {
      message: "代入登录成功。",
      accessToken,
      user
    };
  }

  async listLogs(targetUserId?: string) {
    const values: unknown[] = [];
    let whereSql = "";

    if (targetUserId) {
      whereSql = "WHERE target_user_id = ?";
      values.push(targetUserId);
    }

    const rows = await this.database.query<ImpersonationLogRow[]>(
      `
        SELECT
          id,
          admin_user_id,
          target_user_id,
          admin_username_snapshot,
          target_username_snapshot,
          token_hash,
          issued_at,
          activated_at,
          expires_at,
          revoked_at
        FROM admin_impersonation_logs
        ${whereSql}
        ORDER BY issued_at DESC
        LIMIT 60
      `,
      values
    );

    return {
      items: rows.map((row) => ({
        id: row.id,
        adminUserId: row.admin_user_id,
        targetUserId: row.target_user_id,
        adminUsername: row.admin_username_snapshot,
        targetUsername: row.target_username_snapshot,
        issuedAt: row.issued_at,
        activatedAt: row.activated_at,
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
        status: this.getLogStatus(row)
      }))
    };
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

  private async getLog(logId: string, adminUserId: string, targetUserId: string) {
    const rows = await this.database.query<ImpersonationLogRow[]>(
      `
        SELECT
          id,
          admin_user_id,
          target_user_id,
          admin_username_snapshot,
          target_username_snapshot,
          token_hash,
          issued_at,
          activated_at,
          expires_at,
          revoked_at
        FROM admin_impersonation_logs
        WHERE id = ? AND admin_user_id = ? AND target_user_id = ?
        LIMIT 1
      `,
      [logId, adminUserId, targetUserId]
    );

    const row = rows[0];

    if (!row) {
      throw new UnauthorizedException(message.tokenInvalid);
    }

    return row;
  }

  private getLogStatus(row: ImpersonationLogRow) {
    if (row.revoked_at) {
      return "REVOKED" as const;
    }

    if (row.expires_at.getTime() <= Date.now()) {
      return "EXPIRED" as const;
    }

    if (row.activated_at) {
      return "ACTIVATED" as const;
    }

    return "PENDING" as const;
  }

  private verifyImpersonationToken(token: string) {
    try {
      const payload = jwt.verify(token, this.config.accessTokenSecret) as Partial<ImpersonationTokenPayload>;

      if (
        payload.kind !== "ADMIN_IMPERSONATION" ||
        !payload.logId ||
        !payload.adminUserId ||
        !payload.targetUserId
      ) {
        throw new Error("invalid");
      }

      return payload as ImpersonationTokenPayload;
    } catch {
      throw new UnauthorizedException(message.tokenInvalid);
    }
  }

  private toAuthUser(user: AuthUserRow): AuthUser {
    return {
      id: user.id,
      username: user.username,
      phone: user.phone,
      role: user.role
    };
  }
}
