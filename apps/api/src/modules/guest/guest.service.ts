import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException
} from "@nestjs/common";
import jwt from "jsonwebtoken";
import { RowDataPacket } from "mysql2/promise";
import { randomUUID } from "node:crypto";
import { AppConfigService } from "../../config/app-config.service";
import { DatabaseService } from "../../database/database.service";
import { extractBearerToken } from "../auth/bearer-token";
import { GuestTokenPayload } from "../auth/auth.types";
import { hashValue } from "../auth/hash-value";
import { ProjectsService } from "../projects/projects.service";

interface RedeemInviteInput {
  code: string;
}

interface UpdateGuestProjectInput {
  birthday?: string | null;
  qq?: string;
  phone?: string;
  wechat?: string;
  friendMessage?: string;
  markCompleted?: boolean;
}

interface InviteRow extends RowDataPacket {
  id: string;
  project_id: string;
  public_slug: string;
  code_hash: string;
  expires_at: Date;
  status: "ACTIVE" | "EXPIRED" | "REVOKED";
}

interface ProjectOwnerRow extends RowDataPacket {
  id: string;
  owner_user_id: string;
  friend_name: string;
}

interface GuestSessionRow extends RowDataPacket {
  id: string;
  owner_user_id: string;
  invite_id: string;
  project_id: string;
  guest_name_hint: string | null;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
}

const message = {
  invalidCode: "\u4e13\u5c5e\u7801\u4e0d\u6b63\u786e\uff0c\u8bf7\u786e\u8ba4\u540e\u518d\u8bd5\u3002",
  inviteUnavailable:
    "\u9080\u8bf7\u94fe\u63a5\u5df2\u5931\u6548\u3001\u8fc7\u671f\u6216\u88ab\u64a4\u9500\uff0c\u65e0\u6cd5\u7ee7\u7eed\u586b\u5199\u3002",
  guestSessionExpired:
    "\u6765\u8bbf\u8eab\u4efd\u5df2\u5931\u6548\uff0c\u8bf7\u91cd\u65b0\u6253\u5f00\u9080\u8bf7\u94fe\u63a5\u3002",
  guestSessionDenied:
    "\u5f53\u524d\u8bbf\u95ee\u6743\u9650\u4e0d\u53ef\u7528\uff0c\u8bf7\u91cd\u65b0\u6253\u5f00\u9080\u8bf7\u94fe\u63a5\u3002"
} as const;

@Injectable()
export class GuestService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AppConfigService) private readonly config: AppConfigService,
    @Inject(ProjectsService) private readonly projectsService: ProjectsService
  ) {}

  async redeemInvite(publicSlug: string, input: RedeemInviteInput) {
    const normalizedCode = (input.code ?? "").trim().toUpperCase();

    if (!normalizedCode) {
      throw new BadRequestException(message.invalidCode);
    }

    const invite = await this.getInviteBySlug(publicSlug);
    const normalizedInvite = await this.normalizeInvite(invite);

    if (normalizedInvite.status !== "ACTIVE" || normalizedInvite.expires_at.getTime() <= Date.now()) {
      throw new BadRequestException(message.inviteUnavailable);
    }

    if (hashValue(normalizedCode) !== normalizedInvite.code_hash) {
      throw new BadRequestException(message.invalidCode);
    }

    const project = await this.getProjectOwner(normalizedInvite.project_id);
    const sessionId = randomUUID();
    const expiresInSeconds = Math.max(
      1,
      Math.floor((normalizedInvite.expires_at.getTime() - Date.now()) / 1000)
    );
    const accessToken = jwt.sign(
      {
        sid: sessionId,
        inviteId: normalizedInvite.id,
        projectId: normalizedInvite.project_id,
        ownerUserId: project.owner_user_id,
        actorType: "GUEST"
      } satisfies GuestTokenPayload,
      this.config.guestTokenSecret,
      {
        expiresIn: expiresInSeconds
      }
    );

    await this.database.withTransaction(async (connection) => {
      await connection.execute(
        `
          INSERT INTO guest_sessions (
            id,
            owner_user_id,
            invite_id,
            project_id,
            guest_name_hint,
            token_hash,
            expires_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        [
          sessionId,
          project.owner_user_id,
          normalizedInvite.id,
          normalizedInvite.project_id,
          project.friend_name,
          hashValue(accessToken),
          normalizedInvite.expires_at
        ]
      );

      await connection.execute(
        `
          UPDATE project_invites
          SET
            access_count = access_count + 1,
            last_access_at = NOW(),
            updated_at = NOW()
          WHERE id = ?
        `,
        [normalizedInvite.id]
      );
    });

    return {
      accessToken,
      project: await this.projectsService.getProjectDetailById(normalizedInvite.project_id),
      viewer: {
        type: "GUEST",
        projectId: normalizedInvite.project_id,
        inviteId: normalizedInvite.id,
        friendName: project.friend_name,
        expiresAt: normalizedInvite.expires_at
      }
    };
  }

  async getGuestProject(authorization: string | undefined, projectId: string) {
    const session = await this.getGuestSessionFromAuthorization(authorization, projectId);

    return {
      project: await this.projectsService.getProjectDetailById(projectId),
      viewer: {
        type: "GUEST",
        projectId,
        inviteId: session.invite_id,
        friendName: session.guest_name_hint ?? "",
        expiresAt: session.expires_at
      }
    };
  }

  async updateGuestProject(
    authorization: string | undefined,
    projectId: string,
    input: UpdateGuestProjectInput
  ) {
    const session = await this.getGuestSessionFromAuthorization(authorization, projectId);
    const project = await this.projectsService.saveFriendDetails(projectId, input);

    return {
      project,
      viewer: {
        type: "GUEST",
        projectId,
        inviteId: session.invite_id,
        friendName: session.guest_name_hint ?? "",
        expiresAt: session.expires_at
      }
    };
  }

  async getGuestSessionFromAuthorization(
    authorization: string | undefined,
    projectId?: string
  ) {
    const token = extractBearerToken(authorization);
    return this.getGuestSessionFromToken(token, projectId);
  }

  async getGuestSessionFromToken(token: string, projectId?: string) {
    const payload = this.verifyGuestToken(token);

    const rows = await this.database.query<GuestSessionRow[]>(
      `
        SELECT
          id,
          owner_user_id,
          invite_id,
          project_id,
          guest_name_hint,
          token_hash,
          expires_at,
          revoked_at
        FROM guest_sessions
        WHERE id = ? AND invite_id = ? AND project_id = ? AND owner_user_id = ?
        LIMIT 1
      `,
      [payload.sid, payload.inviteId, payload.projectId, payload.ownerUserId]
    );

    const session = rows[0];

    if (!session || session.revoked_at || session.expires_at.getTime() <= Date.now()) {
      throw new UnauthorizedException(message.guestSessionExpired);
    }

    if (hashValue(token) !== session.token_hash) {
      throw new UnauthorizedException(message.guestSessionDenied);
    }

    const invite = await this.getInviteById(session.invite_id);
    const normalizedInvite = await this.normalizeInvite(invite);

    if (normalizedInvite.status !== "ACTIVE" || normalizedInvite.expires_at.getTime() <= Date.now()) {
      if (!session.revoked_at) {
        await this.database.execute(
          `
            UPDATE guest_sessions
            SET revoked_at = NOW()
            WHERE id = ? AND revoked_at IS NULL
          `,
          [session.id]
        );
      }

      throw new UnauthorizedException(message.inviteUnavailable);
    }

    if (projectId && session.project_id !== projectId) {
      throw new UnauthorizedException(message.guestSessionDenied);
    }

    return session;
  }

  private verifyGuestToken(token: string) {
    try {
      return jwt.verify(token, this.config.guestTokenSecret) as GuestTokenPayload;
    } catch {
      throw new UnauthorizedException(message.guestSessionExpired);
    }
  }

  private async getInviteBySlug(publicSlug: string) {
    const rows = await this.database.query<InviteRow[]>(
      `
        SELECT id, project_id, public_slug, code_hash, expires_at, status
        FROM project_invites
        WHERE public_slug = ?
        LIMIT 1
      `,
      [publicSlug]
    );

    if (!rows[0]) {
      throw new NotFoundException(message.inviteUnavailable);
    }

    return rows[0];
  }

  private async getInviteById(inviteId: string) {
    const rows = await this.database.query<InviteRow[]>(
      `
        SELECT id, project_id, public_slug, code_hash, expires_at, status
        FROM project_invites
        WHERE id = ?
        LIMIT 1
      `,
      [inviteId]
    );

    if (!rows[0]) {
      throw new NotFoundException(message.inviteUnavailable);
    }

    return rows[0];
  }

  private async normalizeInvite(invite: InviteRow) {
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

  private async getProjectOwner(projectId: string) {
    const rows = await this.database.query<ProjectOwnerRow[]>(
      `
        SELECT id, owner_user_id, friend_name
        FROM projects
        WHERE id = ?
        LIMIT 1
      `,
      [projectId]
    );

    if (!rows[0]) {
      throw new NotFoundException("\u9080\u8bf7\u5bf9\u5e94\u7684\u9879\u76ee\u4e0d\u5b58\u5728\u3002");
    }

    return rows[0];
  }
}
