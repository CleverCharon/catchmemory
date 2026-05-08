import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { RowDataPacket } from "mysql2/promise";
import { randomUUID } from "node:crypto";
import { DatabaseService } from "../../database/database.service";
import { AuthUser } from "../auth/auth.types";
import { GuestService } from "../guest/guest.service";
import { ProjectsService } from "../projects/projects.service";
import { UploadImageInput, UploadService } from "../uploads/upload.service";

interface GalleryRow extends RowDataPacket {
  id: string;
  project_id: string;
  asset_id: string;
  uploaded_by_type: "OWNER" | "GUEST";
  uploaded_by_name_snapshot: string | null;
  created_at: Date;
  object_key: string;
  original_name: string | null;
  mime_type: string;
  byte_size: number;
  asset_type: "PROJECT_ATTACHMENT";
}

interface GalleryItemLookupRow extends RowDataPacket {
  id: string;
  project_id: string;
  asset_id: string;
  object_key: string;
}

interface CountRow extends RowDataPacket {
  count: number;
}

interface OwnerProfileRow extends RowDataPacket {
  display_name: string;
  real_name: string | null;
}

interface CreateGalleryInput {
  dataUrl: string;
  fileName?: string;
  mimeType?: string;
}

const MAX_GALLERY_ITEMS = 20;

@Injectable()
export class GalleryService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(UploadService) private readonly uploadService: UploadService,
    @Inject(ProjectsService) private readonly projectsService: ProjectsService,
    @Inject(GuestService) private readonly guestService: GuestService
  ) {}

  async listOwnerGallery(ownerUserId: string, projectId: string) {
    await this.projectsService.getProjectDetailForOwner(ownerUserId, projectId);
    return this.listGallery(projectId);
  }

  async listGuestGallery(projectId: string, token: string) {
    await this.guestService.getGuestSessionFromToken(token, projectId);
    return this.listGallery(projectId);
  }

  async uploadOwnerGalleryImage(user: AuthUser, projectId: string, input: CreateGalleryInput) {
    await this.projectsService.getProjectDetailForOwner(user.id, projectId);
    const uploaderName = await this.getOwnerDisplayName(user.id, user.username);
    return this.createGalleryItem(projectId, user.id, "OWNER", uploaderName, input);
  }

  async uploadGuestGalleryImage(token: string, projectId: string, input: CreateGalleryInput) {
    const session = await this.guestService.getGuestSessionFromToken(token, projectId);
    const uploaderName = (session.guest_name_hint ?? "").trim() || "\u670b\u53cb";
    return this.createGalleryItem(
      projectId,
      session.owner_user_id,
      "GUEST",
      uploaderName,
      input
    );
  }

  async deleteOwnerGalleryItem(ownerUserId: string, itemId: string) {
    const item = await this.getGalleryItemById(itemId);
    await this.projectsService.getProjectDetailForOwner(ownerUserId, item.project_id);
    return this.deleteGalleryItem(item);
  }

  async deleteGuestGalleryItem(token: string, itemId: string) {
    const item = await this.getGalleryItemById(itemId);
    await this.guestService.getGuestSessionFromToken(token, item.project_id);
    return this.deleteGalleryItem(item);
  }

  async deleteGalleryItemByAdmin(itemId: string) {
    const item = await this.getGalleryItemById(itemId);
    return this.deleteGalleryItem(item);
  }

  private async listGallery(projectId: string) {
    const rows = await this.database.query<GalleryRow[]>(
      `
        SELECT
          g.id,
          g.project_id,
          g.asset_id,
          g.uploaded_by_type,
          g.uploaded_by_name_snapshot,
          g.created_at,
          a.object_key,
          a.original_name,
          a.mime_type,
          a.byte_size,
          a.asset_type
        FROM project_gallery_items g
        INNER JOIN assets a ON a.id = g.asset_id
        WHERE g.project_id = ?
        ORDER BY g.created_at DESC
      `,
      [projectId]
    );

    return {
      items: rows.map((row) => ({
        id: row.id,
        projectId: row.project_id,
        assetId: row.asset_id,
        uploadedByType: row.uploaded_by_type,
        uploadedByName: row.uploaded_by_name_snapshot ?? "",
        createdAt: row.created_at,
        originalName: row.original_name,
        mimeType: row.mime_type,
        byteSize: row.byte_size,
        assetType: row.asset_type,
        objectKey: row.object_key,
        url: this.uploadService.getImageUrl(row.object_key)
      }))
    };
  }

  private async createGalleryItem(
    projectId: string,
    ownerUserId: string,
    uploadedByType: "OWNER" | "GUEST",
    uploadedByName: string,
    input: CreateGalleryInput
  ) {
    await this.ensureGalleryCapacity(projectId);

    const uploadResult = await this.uploadService.uploadImageForUser(
      {
        ...input,
        usage: "PROJECT_ATTACHMENT"
      } satisfies UploadImageInput,
      ownerUserId
    );
    const asset = uploadResult.asset;

    const itemId = randomUUID();

    try {
      await this.database.execute(
        `
          INSERT INTO project_gallery_items (
            id,
            project_id,
            asset_id,
            uploaded_by_type,
            uploaded_by_name_snapshot
          )
          VALUES (?, ?, ?, ?, ?)
        `,
        [itemId, projectId, asset.id, uploadedByType, uploadedByName.trim() || null]
      );
    } catch (error) {
      await this.safeDeleteAsset(asset.id, asset.objectKey);
      throw error;
    }

    const payload = await this.listGallery(projectId);
    const item = payload.items.find((entry) => entry.id === itemId);

    if (!item) {
      throw new NotFoundException("\u7ea2\u8c46\u56fe\u96c6\u56fe\u7247\u672a\u80fd\u6b63\u5e38\u751f\u6210\u3002");
    }

    return {
      item
    };
  }

  private async deleteGalleryItem(item: GalleryItemLookupRow) {
    await this.database.withTransaction(async (connection) => {
      await connection.execute("DELETE FROM project_gallery_items WHERE id = ?", [item.id]);
      await connection.execute("DELETE FROM assets WHERE id = ?", [item.asset_id]);
    });

    const deleteResult = await this.uploadService.deleteObject(item.object_key);

    return {
      deleted: true,
      itemId: item.id,
      objectDeleted: deleteResult.deleted,
      objectMissing: deleteResult.missing
    };
  }

  private async getGalleryItemById(itemId: string) {
    const rows = await this.database.query<GalleryItemLookupRow[]>(
      `
        SELECT
          g.id,
          g.project_id,
          g.asset_id,
          a.object_key
        FROM project_gallery_items g
        INNER JOIN assets a ON a.id = g.asset_id
        WHERE g.id = ?
        LIMIT 1
      `,
      [itemId]
    );

    if (!rows[0]) {
      throw new NotFoundException("\u672a\u627e\u5230\u8fd9\u5f20\u7ea2\u8c46\u56fe\u7247\u3002");
    }

    return rows[0];
  }

  private async ensureGalleryCapacity(projectId: string) {
    const rows = await this.database.query<CountRow[]>(
      `
        SELECT COUNT(*) AS count
        FROM project_gallery_items
        WHERE project_id = ?
      `,
      [projectId]
    );

    if (Number(rows[0]?.count ?? 0) >= MAX_GALLERY_ITEMS) {
      throw new BadRequestException(
        "\u7ea2\u8c46\u56fe\u96c6\u5df2\u8fbe\u5230\u4e0a\u9650\uff0c\u6682\u65f6\u65e0\u6cd5\u7ee7\u7eed\u4e0a\u4f20\u3002"
      );
    }
  }

  private async getOwnerDisplayName(userId: string, fallbackName: string) {
    const rows = await this.database.query<OwnerProfileRow[]>(
      `
        SELECT display_name, real_name
        FROM user_profiles
        WHERE user_id = ?
        LIMIT 1
      `,
      [userId]
    );

    const profile = rows[0];
    return profile?.real_name?.trim() || profile?.display_name?.trim() || fallbackName;
  }

  private async safeDeleteAsset(assetId: string, objectKey: string) {
    try {
      await this.database.execute("DELETE FROM assets WHERE id = ?", [assetId]);
    } catch {}

    try {
      await this.uploadService.deleteObject(objectKey);
    } catch {}
  }
}
