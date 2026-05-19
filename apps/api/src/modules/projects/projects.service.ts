import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { RowDataPacket } from "mysql2/promise";
import { randomUUID } from "node:crypto";
import { DatabaseService } from "../../database/database.service";
import { AuthUser } from "../auth/auth.types";
import { UploadService } from "../uploads/upload.service";

interface CreateProjectInput {
  friendName: string;
  friendGender?: string;
  ownerMessage?: string;
  coverAssetId?: string | null;
  sortOrder?: number;
}

interface UpdateProjectInput {
  friendName?: string;
  friendGender?: string;
  ownerMessage?: string;
  coverAssetId?: string | null;
  sortOrder?: number;
}

interface ProjectRow extends RowDataPacket {
  id: string;
  owner_user_id: string;
  cover_asset_id: string | null;
  friend_name: string;
  friend_gender: string | null;
  owner_message: string | null;
  sort_order: number;
  is_completed: 0 | 1;
  cover_object_key: string | null;
  created_at: Date;
  updated_at: Date;
}

interface AssetOwnerRow extends RowDataPacket {
  id: string;
}

interface ProjectAssetRow extends RowDataPacket {
  id: string;
  object_key: string;
}

interface FriendDetailRow extends RowDataPacket {
  id: string;
  project_id: string;
  birthday: string | Date | null;
  qq: string | null;
  phone: string | null;
  wechat: string | null;
  friend_message: string | null;
  created_at: Date;
  updated_at: Date;
}

interface InviteSummaryRow extends RowDataPacket {
  id: string;
  project_id: string;
  public_slug: string;
  code_value: string | null;
  expires_at: Date;
  status: "ACTIVE" | "EXPIRED" | "REVOKED";
  access_count: number;
  last_access_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

type SortMode = "updated" | "created" | "name" | "manual";

interface SaveFriendDetailInput {
  birthday?: string | null;
  qq?: string;
  phone?: string;
  wechat?: string;
  friendMessage?: string;
  markCompleted?: boolean;
}

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(UploadService) private readonly uploadService: UploadService
  ) {}

  async listProjects(user: AuthUser, keyword = "", sort: SortMode = "updated") {
    const normalizedKeyword = keyword.trim();
    const values: unknown[] = [user.id];
    let whereSql = "WHERE p.owner_user_id = ?";

    if (normalizedKeyword) {
      whereSql += " AND p.friend_name LIKE ?";
      values.push(`%${normalizedKeyword}%`);
    }

    const rows = await this.database.query<ProjectRow[]>(
      `
        ${this.projectSelectSql()}
        ${whereSql}
        ${this.sortSql(sort)}
      `,
      values
    );

    return {
      items: rows.map((row) => this.formatProjectCard(row))
    };
  }

  async createProject(user: AuthUser, input: CreateProjectInput) {
    const friendName = (input.friendName ?? "").trim();

    if (!friendName) {
      throw new BadRequestException("\u8bf7\u586b\u5199\u670b\u53cb\u59d3\u540d\u3002");
    }

    if (input.coverAssetId) {
      await this.ensureAssetBelongsToUser(input.coverAssetId, user.id);
    }

    const projectId = randomUUID();

    await this.database.execute(
      `
        INSERT INTO projects (
          id,
          owner_user_id,
          cover_asset_id,
          friend_name,
          friend_gender,
          owner_message,
          sort_order,
          is_completed
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 0)
      `,
      [
        projectId,
        user.id,
        input.coverAssetId ?? null,
        friendName,
        this.normalizeText(input.friendGender),
        this.normalizeText(input.ownerMessage),
        typeof input.sortOrder === "number" && Number.isFinite(input.sortOrder)
          ? input.sortOrder
          : 0
      ]
    );

    return this.getProject(user, projectId);
  }

  async getProject(user: AuthUser, projectId: string) {
    return {
      project: await this.getProjectDetailForOwner(user.id, projectId),
      viewer: {
        type: "OWNER"
      }
    };
  }

  async updateProject(user: AuthUser, projectId: string, input: UpdateProjectInput) {
    await this.getProjectRow(user.id, projectId);

    if (input.coverAssetId) {
      await this.ensureAssetBelongsToUser(input.coverAssetId, user.id);
    }

    const fields: string[] = [];
    const values: unknown[] = [];

    if (input.friendName !== undefined) {
      const friendName = input.friendName.trim();
      if (!friendName) {
        throw new BadRequestException("\u8bf7\u586b\u5199\u670b\u53cb\u59d3\u540d\u3002");
      }
      fields.push("friend_name = ?");
      values.push(friendName);
    }

    if (input.friendGender !== undefined) {
      fields.push("friend_gender = ?");
      values.push(this.normalizeText(input.friendGender));
    }

    if (input.ownerMessage !== undefined) {
      fields.push("owner_message = ?");
      values.push(this.normalizeText(input.ownerMessage));
    }

    if (input.coverAssetId !== undefined) {
      fields.push("cover_asset_id = ?");
      values.push(input.coverAssetId || null);
    }

    if (input.sortOrder !== undefined) {
      fields.push("sort_order = ?");
      values.push(Number.isFinite(input.sortOrder) ? input.sortOrder : 0);
    }

    if (fields.length > 0) {
      fields.push("updated_at = NOW()");
      values.push(projectId, user.id);

      await this.database.execute(
        `
          UPDATE projects
          SET ${fields.join(", ")}
          WHERE id = ? AND owner_user_id = ?
        `,
        values
      );
    }

    return this.getProject(user, projectId);
  }

  async deleteProject(user: AuthUser, projectId: string) {
    const project = await this.getProjectRow(user.id, projectId);
    const assetRows = await this.database.query<ProjectAssetRow[]>(
      `
        SELECT DISTINCT a.id, a.object_key
        FROM assets a
        WHERE
          a.id = ?
          OR a.id IN (
            SELECT pg.asset_id
            FROM project_gallery_items pg
            WHERE pg.project_id = ?
          )
      `,
      [project.cover_asset_id ?? "", projectId]
    );

    await this.database.withTransaction(async (connection) => {
      await connection.execute("DELETE FROM project_messages WHERE project_id = ?", [projectId]);
      await connection.execute("DELETE FROM project_gallery_items WHERE project_id = ?", [projectId]);
      await connection.execute("DELETE FROM project_friend_details WHERE project_id = ?", [projectId]);
      await connection.execute("DELETE FROM guest_sessions WHERE project_id = ?", [projectId]);
      await connection.execute("DELETE FROM project_invites WHERE project_id = ?", [projectId]);

      if (assetRows.length > 0) {
        await connection.execute(
          `
            DELETE FROM assets
            WHERE id IN (${assetRows.map(() => "?").join(", ")})
          `,
          assetRows.map((row) => row.id)
        );
      }

      await connection.execute("DELETE FROM projects WHERE id = ? AND owner_user_id = ?", [
        projectId,
        user.id
      ]);
    });

    for (const asset of assetRows) {
      try {
        await this.uploadService.deleteObject(asset.object_key);
      } catch {}
    }

    return {
      deleted: true,
      projectId
    };
  }

  async getProjectDetailForOwner(ownerUserId: string, projectId: string) {
    const row = await this.getProjectRow(ownerUserId, projectId);
    return this.getFormattedProjectDetail(row);
  }

  async getProjectDetailById(projectId: string) {
    const row = await this.getProjectRowById(projectId);
    return this.getFormattedProjectDetail(row);
  }

  async saveFriendDetails(projectId: string, input: SaveFriendDetailInput) {
    const projectRow = await this.getProjectRowById(projectId);
    const existing = await this.getFriendDetail(projectId);
    const values = {
      birthday: this.normalizeBirthday(input.birthday ?? existing?.birthday ?? null),
      qq: this.normalizeText(input.qq ?? existing?.qq),
      phone: this.normalizePhone(input.phone ?? existing?.phone),
      wechat: this.normalizeText(input.wechat ?? existing?.wechat),
      friendMessage: this.normalizeText(input.friendMessage ?? existing?.friend_message)
    };

    if (existing) {
      await this.database.execute(
        `
          UPDATE project_friend_details
          SET
            birthday = ?,
            qq = ?,
            phone = ?,
            wechat = ?,
            friend_message = ?,
            updated_at = NOW()
          WHERE project_id = ?
        `,
        [
          values.birthday,
          values.qq,
          values.phone,
          values.wechat,
          values.friendMessage,
          projectId
        ]
      );
    } else {
      await this.database.execute(
        `
          INSERT INTO project_friend_details (
            id,
            project_id,
            birthday,
            qq,
            phone,
            wechat,
            friend_message
          )
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
        [
          randomUUID(),
          projectId,
          values.birthday,
          values.qq,
          values.phone,
          values.wechat,
          values.friendMessage
        ]
      );
    }

    if (input.markCompleted) {
      await this.database.execute(
        `
          UPDATE projects
          SET is_completed = 1, updated_at = NOW()
          WHERE id = ?
        `,
        [projectId]
      );
    } else if (
      projectRow.is_completed === 0 &&
      (values.birthday || values.qq || values.phone || values.wechat || values.friendMessage)
    ) {
      await this.database.execute(
        `
          UPDATE projects
          SET updated_at = NOW()
          WHERE id = ?
        `,
        [projectId]
      );
    }

    return this.getProjectDetailById(projectId);
  }

  private async getProjectRow(ownerUserId: string, projectId: string) {
    const rows = await this.database.query<ProjectRow[]>(
      `
        ${this.projectSelectSql()}
        WHERE p.owner_user_id = ? AND p.id = ?
        LIMIT 1
      `,
      [ownerUserId, projectId]
    );

    if (!rows[0]) {
      throw new NotFoundException("\u672a\u627e\u5230\u8be5\u670b\u53cb\u9879\u76ee\u3002");
    }

    return rows[0];
  }

  private async getProjectRowById(projectId: string) {
    const rows = await this.database.query<ProjectRow[]>(
      `
        ${this.projectSelectSql()}
        WHERE p.id = ?
        LIMIT 1
      `,
      [projectId]
    );

    if (!rows[0]) {
      throw new NotFoundException("\u672a\u627e\u5230\u8be5\u670b\u53cb\u9879\u76ee\u3002");
    }

    return rows[0];
  }

  private async getFriendDetail(projectId: string) {
    const rows = await this.database.query<FriendDetailRow[]>(
      `
        SELECT
          id,
          project_id,
          birthday,
          qq,
          phone,
          wechat,
          friend_message,
          created_at,
          updated_at
        FROM project_friend_details
        WHERE project_id = ?
        LIMIT 1
      `,
      [projectId]
    );

    return rows[0] ?? null;
  }

  private async getLatestInvite(projectId: string) {
    const rows = await this.database.query<InviteSummaryRow[]>(
      `
        SELECT
          id,
          project_id,
          public_slug,
          code_value,
          expires_at,
          status,
          access_count,
          last_access_at,
          created_at,
          updated_at
        FROM project_invites
        WHERE project_id = ?
        ORDER BY created_at DESC
        LIMIT 1
      `,
      [projectId]
    );

    return rows[0] ?? null;
  }

  private async ensureAssetBelongsToUser(assetId: string, userId: string) {
    const rows = await this.database.query<AssetOwnerRow[]>(
      "SELECT id FROM assets WHERE id = ? AND owner_user_id = ? LIMIT 1",
      [assetId, userId]
    );

    if (!rows[0]) {
      throw new BadRequestException("\u9879\u76ee\u56fe\u7247\u4e0d\u5b58\u5728\u6216\u65e0\u6743\u4f7f\u7528\u3002");
    }
  }

  private projectSelectSql() {
    return `
      SELECT
        p.id,
        p.owner_user_id,
        p.cover_asset_id,
        p.friend_name,
        p.friend_gender,
        p.owner_message,
        p.sort_order,
        p.is_completed,
        a.object_key AS cover_object_key,
        p.created_at,
        p.updated_at
      FROM projects p
      LEFT JOIN assets a ON a.id = p.cover_asset_id
    `;
  }

  private sortSql(sort: SortMode) {
    if (sort === "created") {
      return "ORDER BY p.created_at DESC";
    }

    if (sort === "name") {
      return "ORDER BY p.friend_name ASC, p.updated_at DESC";
    }

    if (sort === "manual") {
      return "ORDER BY p.sort_order ASC, p.updated_at DESC";
    }

    return "ORDER BY p.updated_at DESC";
  }

  private normalizeText(value?: string | null) {
    const text = (value ?? "").trim();
    return text || null;
  }

  private normalizePhone(value?: string | null) {
    const phone = (value ?? "").trim();

    if (!phone) {
      return null;
    }

    if (phone.length > 32) {
      throw new BadRequestException("\u624b\u673a\u53f7\u6216\u8054\u7cfb\u65b9\u5f0f\u4e0d\u80fd\u8d85\u8fc7 32 \u4f4d\u3002");
    }

    return phone;
  }

  private normalizeBirthday(value?: string | Date | null) {
    if (!value) {
      return null;
    }

    if (value instanceof Date) {
      return this.formatDateOnly(value);
    }

    const birthday = String(value).trim();

    if (!birthday) {
      return null;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday)) {
      throw new BadRequestException("\u751f\u65e5\u683c\u5f0f\u8bf7\u4f7f\u7528 YYYY-MM-DD\u3002");
    }

    return birthday;
  }

  private normalizeDate(value?: string | Date | null) {
    if (!value) {
      return "";
    }

    if (value instanceof Date) {
      return this.formatDateOnly(value);
    }

    return String(value).slice(0, 10);
  }

  private formatDateOnly(value: Date) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
      value.getDate()
    ).padStart(2, "0")}`;
  }

  private async getFormattedProjectDetail(row: ProjectRow) {
    const [friendDetails, invite] = await Promise.all([
      this.getFriendDetail(row.id),
      this.getLatestInvite(row.id)
    ]);

    return this.formatProjectDetail(row, friendDetails, invite);
  }

  private formatProjectCard(row: ProjectRow) {
    return {
      id: row.id,
      ownerUserId: row.owner_user_id,
      coverAssetId: row.cover_asset_id,
      coverUrl: row.cover_object_key ? this.uploadService.getImageUrl(row.cover_object_key) : null,
      friendName: row.friend_name,
      friendGender: row.friend_gender ?? "",
      ownerMessage: row.owner_message ?? "",
      sortOrder: row.sort_order,
      isCompleted: Boolean(row.is_completed),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  private formatProjectDetail(
    row: ProjectRow,
    friendDetail: FriendDetailRow | null,
    invite: InviteSummaryRow | null
  ) {
    return {
      ...this.formatProjectCard(row),
      friendDetails: {
        birthday: this.normalizeDate(friendDetail?.birthday),
        qq: friendDetail?.qq ?? "",
        phone: friendDetail?.phone ?? "",
        wechat: friendDetail?.wechat ?? "",
        friendMessage: friendDetail?.friend_message ?? "",
        updatedAt: friendDetail?.updated_at ?? null,
        hasResponse: Boolean(friendDetail)
      },
      invite: invite
        ? {
            id: invite.id,
            publicSlug: invite.public_slug,
            codeValue: invite.code_value,
            expiresAt: invite.expires_at,
            status: invite.status,
            accessCount: invite.access_count,
            lastAccessAt: invite.last_access_at,
            createdAt: invite.created_at,
            updatedAt: invite.updated_at
          }
        : null
    };
  }
}
