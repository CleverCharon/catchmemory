import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { RowDataPacket } from "mysql2/promise";
import { randomBytes, randomUUID } from "node:crypto";
import { AppConfigService } from "../../config/app-config.service";
import { DatabaseService } from "../../database/database.service";
import { hashValue } from "../auth/hash-value";
import { AuthUser } from "../auth/auth.types";
import { UploadService } from "../uploads/upload.service";

interface CreateInviteInput {
  customCode?: string;
  expiresAt: string;
}

interface ProjectInviteRow extends RowDataPacket {
  id: string;
  project_id: string;
  public_slug: string;
  code_hash: string;
  code_value: string | null;
  expires_at: Date;
  status: "ACTIVE" | "EXPIRED" | "REVOKED";
  access_count: number;
  last_access_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

interface InviteProjectRow extends RowDataPacket {
  project_id: string;
  owner_user_id: string;
  friend_name: string;
  friend_gender: string | null;
  owner_message: string | null;
  cover_object_key: string | null;
}

const MIN_INVITE_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_INVITE_MS = 5 * 365 * 24 * 60 * 60 * 1000;

@Injectable()
export class InvitesService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(UploadService) private readonly uploadService: UploadService
  ) {}

  async createInvite(user: AuthUser, projectId: string, input: CreateInviteInput) {
    const project = await this.getOwnedProject(projectId, user.id);
    const codeValue = this.normalizeInviteCode(input.customCode);
    const expiresAt = this.normalizeExpiry(input.expiresAt);
    const publicSlug = this.generatePublicSlug();
    const inviteId = randomUUID();

    await this.database.withTransaction(async (connection) => {
      await connection.execute(
        `
          UPDATE guest_sessions gs
          INNER JOIN project_invites pi ON pi.id = gs.invite_id
          SET gs.revoked_at = NOW()
          WHERE pi.project_id = ? AND pi.status = 'ACTIVE' AND gs.revoked_at IS NULL
        `,
        [projectId]
      );

      await connection.execute(
        `
          UPDATE project_invites
          SET status = 'REVOKED', updated_at = NOW()
          WHERE project_id = ? AND status = 'ACTIVE'
        `,
        [projectId]
      );

      await connection.execute(
        `
          INSERT INTO project_invites (
            id,
            project_id,
            public_slug,
            code_hash,
            code_value,
            expires_at,
            status,
            access_count
          )
          VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', 0)
        `,
        [
          inviteId,
          projectId,
          publicSlug,
          hashValue(codeValue),
          codeValue,
          expiresAt
        ]
      );
    });

    const invite = await this.getInviteRowById(inviteId);

    return {
      invite: this.formatOwnerInvite(invite),
      project: this.formatInviteProject(project),
      shareUrl: this.buildInviteUrl(invite.public_slug, codeValue)
    };
  }

  async getCurrentInvite(user: AuthUser, projectId: string) {
    await this.getOwnedProject(projectId, user.id);
    const invite = await this.getLatestInviteByProject(projectId);

    return {
      invite: invite ? this.formatOwnerInvite(invite) : null,
      shareUrl: invite?.code_value ? this.buildInviteUrl(invite.public_slug, invite.code_value) : null
    };
  }

  async revokeInvite(user: AuthUser, inviteId: string) {
    const invite = await this.getOwnedInvite(inviteId, user.id);

    if (invite.status !== "REVOKED") {
      await this.database.withTransaction(async (connection) => {
        await connection.execute(
          `
            UPDATE project_invites
            SET status = 'REVOKED', updated_at = NOW()
            WHERE id = ?
          `,
          [inviteId]
        );

        await connection.execute(
          `
            UPDATE guest_sessions
            SET revoked_at = NOW()
            WHERE invite_id = ? AND revoked_at IS NULL
          `,
          [inviteId]
        );
      });
    }

    return {
      revoked: true,
      inviteId
    };
  }

  async getPublicInvite(publicSlug: string) {
    const invite = await this.getInviteBySlug(publicSlug);
    const project = await this.getInviteProject(invite.project_id);
    const normalizedInvite = await this.normalizeInviteStatus(invite);

    return {
      invite: {
        publicSlug: normalizedInvite.public_slug,
        expiresAt: normalizedInvite.expires_at,
        status: normalizedInvite.status,
        accessCount: normalizedInvite.access_count,
        lastAccessAt: normalizedInvite.last_access_at
      },
      project: this.formatInviteProject(project)
    };
  }

  private async normalizeInviteStatus(invite: ProjectInviteRow) {
    if (invite.status === "ACTIVE" && invite.expires_at.getTime() <= Date.now()) {
      await this.database.execute(
        `
          UPDATE project_invites
          SET status = 'EXPIRED', updated_at = NOW()
          WHERE id = ?
        `,
        [invite.id]
      );

      return {
        ...invite,
        status: "EXPIRED" as const
      };
    }

    return invite;
  }

  private async getOwnedProject(projectId: string, ownerUserId: string) {
    const rows = await this.database.query<InviteProjectRow[]>(
      `
        SELECT
          p.id AS project_id,
          p.owner_user_id,
          p.friend_name,
          p.friend_gender,
          p.owner_message,
          a.object_key AS cover_object_key
        FROM projects p
        LEFT JOIN assets a ON a.id = p.cover_asset_id
        WHERE p.id = ? AND p.owner_user_id = ?
        LIMIT 1
      `,
      [projectId, ownerUserId]
    );

    if (!rows[0]) {
      throw new NotFoundException("\u672a\u627e\u5230\u53ef\u7528\u7684\u9879\u76ee\u6765\u751f\u6210\u9080\u8bf7\u3002");
    }

    return rows[0];
  }

  private async getInviteProject(projectId: string) {
    const rows = await this.database.query<InviteProjectRow[]>(
      `
        SELECT
          p.id AS project_id,
          p.owner_user_id,
          p.friend_name,
          p.friend_gender,
          p.owner_message,
          a.object_key AS cover_object_key
        FROM projects p
        LEFT JOIN assets a ON a.id = p.cover_asset_id
        WHERE p.id = ?
        LIMIT 1
      `,
      [projectId]
    );

    if (!rows[0]) {
      throw new NotFoundException("\u672a\u627e\u5230\u9080\u8bf7\u5bf9\u5e94\u7684\u9879\u76ee\u3002");
    }

    return rows[0];
  }

  private async getOwnedInvite(inviteId: string, ownerUserId: string) {
    const rows = await this.database.query<ProjectInviteRow[]>(
      `
        SELECT i.*
        FROM project_invites i
        INNER JOIN projects p ON p.id = i.project_id
        WHERE i.id = ? AND p.owner_user_id = ?
        LIMIT 1
      `,
      [inviteId, ownerUserId]
    );

    if (!rows[0]) {
      throw new NotFoundException("\u672a\u627e\u5230\u53ef\u64cd\u4f5c\u7684\u9080\u8bf7\u94fe\u63a5\u3002");
    }

    return this.normalizeInviteStatus(rows[0]);
  }

  private async getInviteBySlug(publicSlug: string) {
    const rows = await this.database.query<ProjectInviteRow[]>(
      `
        SELECT *
        FROM project_invites
        WHERE public_slug = ?
        LIMIT 1
      `,
      [publicSlug]
    );

    if (!rows[0]) {
      throw new NotFoundException("\u9080\u8bf7\u94fe\u63a5\u4e0d\u5b58\u5728\u6216\u5df2\u88ab\u79fb\u9664\u3002");
    }

    return rows[0];
  }

  private async getInviteRowById(inviteId: string) {
    const rows = await this.database.query<ProjectInviteRow[]>(
      `
        SELECT *
        FROM project_invites
        WHERE id = ?
        LIMIT 1
      `,
      [inviteId]
    );

    if (!rows[0]) {
      throw new NotFoundException("\u9080\u8bf7\u8bb0\u5f55\u4e0d\u5b58\u5728\u3002");
    }

    return rows[0];
  }

  private async getLatestInviteByProject(projectId: string) {
    const rows = await this.database.query<ProjectInviteRow[]>(
      `
        SELECT *
        FROM project_invites
        WHERE project_id = ?
        ORDER BY created_at DESC
        LIMIT 1
      `,
      [projectId]
    );

    if (!rows[0]) {
      return null;
    }

    return this.normalizeInviteStatus(rows[0]);
  }

  private normalizeInviteCode(customCode?: string) {
    const normalizedCode = (customCode ?? "").trim().toUpperCase();

    if (!normalizedCode) {
      return randomBytes(4).toString("hex").toUpperCase();
    }

    if (!/^[A-Z0-9]{4,24}$/.test(normalizedCode)) {
      throw new BadRequestException(
        "\u4e13\u5c5e\u7801\u53ea\u80fd\u5305\u542b 4 \u81f3 24 \u4f4d\u5927\u5199\u5b57\u6bcd\u6216\u6570\u5b57\u3002"
      );
    }

    return normalizedCode;
  }

  private normalizeExpiry(expiresAtInput: string) {
    const expiresAt = new Date(expiresAtInput);

    if (Number.isNaN(expiresAt.getTime())) {
      throw new BadRequestException("\u8bf7\u63d0\u4f9b\u6709\u6548\u7684\u8fc7\u671f\u65f6\u95f4\u3002");
    }

    const duration = expiresAt.getTime() - Date.now();

    if (duration < MIN_INVITE_MS || duration > MAX_INVITE_MS) {
      throw new BadRequestException(
        "\u9080\u8bf7\u7801\u65f6\u6548\u5fc5\u987b\u5728 7 \u5929 \u5230 5 \u5e74\u4e4b\u95f4\u3002"
      );
    }

    return expiresAt;
  }

  private buildInviteUrl(publicSlug: string, codeValue: string) {
    const baseUrl = (this.config.domains.user ?? this.config.appOriginUser).replace(/\/$/, "");
    return `${baseUrl}/invite/${publicSlug}?code=${encodeURIComponent(codeValue)}`;
  }

  private generatePublicSlug() {
    return randomBytes(6).toString("base64url");
  }

  private formatOwnerInvite(invite: ProjectInviteRow) {
    return {
      id: invite.id,
      projectId: invite.project_id,
      publicSlug: invite.public_slug,
      codeValue: invite.code_value,
      expiresAt: invite.expires_at,
      status: invite.status,
      accessCount: invite.access_count,
      lastAccessAt: invite.last_access_at,
      createdAt: invite.created_at,
      updatedAt: invite.updated_at
    };
  }

  private formatInviteProject(project: InviteProjectRow) {
    return {
      projectId: project.project_id,
      friendName: project.friend_name,
      friendGender: project.friend_gender ?? "",
      ownerMessage: project.owner_message ?? "",
      coverUrl: project.cover_object_key ? this.uploadService.getImageUrl(project.cover_object_key) : null
    };
  }
}
