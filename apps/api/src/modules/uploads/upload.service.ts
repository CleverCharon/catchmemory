import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import OSS from "ali-oss";
import { RowDataPacket } from "mysql2/promise";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import { AppConfigService } from "../../config/app-config.service";
import { DatabaseService } from "../../database/database.service";

export type UploadUsage = "AVATAR" | "PROJECT_COVER" | "PROJECT_ATTACHMENT";

export interface UploadImageInput {
  dataUrl: string;
  fileName?: string;
  mimeType?: string;
  usage?: UploadUsage;
}

interface AssetRow extends RowDataPacket {
  id: string;
  object_key: string;
  original_name: string | null;
  mime_type: string;
  byte_size: number;
  asset_type: UploadUsage;
}

interface AssetObjectKeyRow extends RowDataPacket {
  object_key: string;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

@Injectable()
export class UploadService {
  private readonly ossClient: OSS;
  private readonly publicUrlClient: OSS;

  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(AppConfigService) private readonly config: AppConfigService
  ) {
    this.ossClient = new OSS({
      region: config.oss.region,
      bucket: config.oss.bucket,
      endpoint: config.oss.endpoint,
      accessKeyId: config.ossAccess.accessKeyId,
      accessKeySecret: config.ossAccess.accessKeySecret
    });
    this.publicUrlClient = new OSS({
      region: config.oss.region,
      bucket: config.oss.bucket,
      endpoint: config.oss.publicEndpoint,
      accessKeyId: config.ossAccess.accessKeyId,
      accessKeySecret: config.ossAccess.accessKeySecret
    });
  }

  async uploadImage(input: UploadImageInput, userId: string) {
    return this.uploadImageForUser(input, userId);
  }

  async uploadImageForUser(input: UploadImageInput, userId: string) {
    if (!input || typeof input.dataUrl !== "string" || input.dataUrl.trim().length === 0) {
      throw new BadRequestException("\u56fe\u7247\u6570\u636e\u4e0d\u80fd\u4e3a\u7a7a\u3002");
    }

    const parsed = this.parseDataUrl(input.dataUrl, input.mimeType);
    const usage = this.normalizeUsage(input.usage);

    if (!parsed.mimeType.startsWith("image/")) {
      throw new BadRequestException("\u53ea\u652f\u6301\u4e0a\u4f20\u56fe\u7247\u6587\u4ef6\u3002");
    }

    if (parsed.buffer.byteLength > MAX_IMAGE_BYTES) {
      throw new BadRequestException("\u56fe\u7247\u5927\u5c0f\u4e0d\u80fd\u8d85\u8fc7 10MB\u3002");
    }

    const assetId = randomUUID();
    const objectKey = this.buildObjectKey(userId, usage, input.fileName, parsed.mimeType);

    await this.ossClient.put(objectKey, parsed.buffer, {
      headers: {
        "Content-Type": parsed.mimeType
      }
    });

    await this.database.execute(
      `
        INSERT INTO assets (
          id,
          owner_user_id,
          bucket,
          object_key,
          original_name,
          mime_type,
          byte_size,
          asset_type
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        assetId,
        userId,
        this.config.oss.bucket,
        objectKey,
        input.fileName ?? null,
        parsed.mimeType,
        parsed.buffer.byteLength,
        usage
      ]
    );

    const rows = await this.database.query<AssetRow[]>(
      `
        SELECT id, object_key, original_name, mime_type, byte_size, asset_type
        FROM assets
        WHERE id = ?
        LIMIT 1
      `,
      [assetId]
    );

    return {
      asset: this.formatAsset(rows[0])
    };
  }

  async getBucketObjectCount() {
    const objectKeys = await this.listAllObjectKeys();
    return objectKeys.length;
  }

  async clearBucket() {
    const objectKeys = await this.listAllObjectKeys();
    let deletedCount = 0;
    let missingCount = 0;

    for (const objectKey of objectKeys) {
      const result = await this.deleteObject(objectKey);

      if (result.deleted) {
        deletedCount += 1;
      } else if (result.missing) {
        missingCount += 1;
      }
    }

    return {
      objectKeys,
      deletedCount,
      missingCount
    };
  }

  async clearOrphanBucketObjects() {
    const objectKeys = await this.listOrphanBucketObjectKeys();
    let deletedCount = 0;
    let missingCount = 0;

    for (const objectKey of objectKeys) {
      const result = await this.deleteObject(objectKey);

      if (result.deleted) {
        deletedCount += 1;
      } else if (result.missing) {
        missingCount += 1;
      }
    }

    return {
      objectKeys,
      deletedCount,
      missingCount
    };
  }

  async countOrphanBucketObjects() {
    const objectKeys = await this.listOrphanBucketObjectKeys();
    return objectKeys.length;
  }

  async listAllObjectKeys() {
    const objectKeys: string[] = [];
    let total = 0;
    let continuationToken: string | undefined;

    do {
      const result = (await this.ossClient.listV2({
        "max-keys": 1000,
        "continuation-token": continuationToken
      })) as {
        objects?: Array<{ name?: string }>;
        nextContinuationToken?: string;
        isTruncated?: boolean;
      };

      if (Array.isArray(result.objects)) {
        total += result.objects.length;
        for (const object of result.objects) {
          if (object?.name) {
            objectKeys.push(object.name);
          }
        }
      }
      continuationToken = result.nextContinuationToken || undefined;

      if (!result.isTruncated) {
        break;
      }
    } while (continuationToken);

    if (total !== objectKeys.length) {
      return Array.from(new Set(objectKeys));
    }

    return objectKeys;
  }

  async listOrphanBucketObjectKeys() {
    const [bucketObjectKeys, indexedObjectKeys] = await Promise.all([
      this.listAllObjectKeys(),
      this.listIndexedObjectKeys()
    ]);
    const indexedObjectKeySet = new Set(indexedObjectKeys);

    return bucketObjectKeys.filter((objectKey) => !indexedObjectKeySet.has(objectKey));
  }

  async deleteObject(objectKey: string) {
    try {
      await this.ossClient.delete(objectKey);
      return {
        deleted: true,
        missing: false
      };
    } catch (error) {
      const normalizedError = error as { code?: string; status?: number };

      if (normalizedError.code === "NoSuchKey" || normalizedError.status === 404) {
        return {
          deleted: false,
          missing: true
        };
      }

      throw error;
    }
  }

  getImageUrl(objectKey: string) {
    if (this.config.assetUrlMode === "public") {
      return this.config.buildAssetUrl(objectKey);
    }

    return this.publicUrlClient.signatureUrl(objectKey, {
      expires: 3600
    });
  }

  private async listIndexedObjectKeys() {
    const rows = await this.database.query<AssetObjectKeyRow[]>(
      `
        SELECT object_key
        FROM assets
        WHERE COALESCE(object_key, '') <> ''
      `
    );

    return Array.from(
      new Set(
        rows
          .map((row) => row.object_key)
          .filter((objectKey): objectKey is string => objectKey.trim().length > 0)
      )
    );
  }

  private parseDataUrl(dataUrl: string, fallbackMimeType?: string) {
    if (typeof dataUrl !== "string") {
      throw new BadRequestException("\u56fe\u7247\u6570\u636e\u683c\u5f0f\u4e0d\u6b63\u786e\u3002");
    }

    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);

    if (!match) {
      throw new BadRequestException("\u56fe\u7247\u6570\u636e\u683c\u5f0f\u4e0d\u6b63\u786e\u3002");
    }

    return {
      mimeType: fallbackMimeType || match[1],
      buffer: Buffer.from(match[2], "base64")
    };
  }

  private buildObjectKey(
    userId: string,
    usage: UploadUsage,
    fileName: string | undefined,
    mimeType: string
  ) {
    const baseFolder =
      usage === "AVATAR"
        ? `avatars/${userId}`
        : usage === "PROJECT_COVER"
          ? `projects/${userId}/cover`
          : `projects/${userId}/gallery`;
    const fallbackExt = this.extensionFromMime(mimeType);
    const safeName = this.safeFileName(fileName, fallbackExt);
    return `${baseFolder}/${randomUUID()}-${safeName}`;
  }

  private normalizeUsage(usage?: UploadUsage): UploadUsage {
    if (usage === "PROJECT_COVER") {
      return "PROJECT_COVER";
    }

    if (usage === "PROJECT_ATTACHMENT") {
      return "PROJECT_ATTACHMENT";
    }

    return "AVATAR";
  }

  private safeFileName(fileName: string | undefined, fallbackExt: string) {
    const ext = extname(fileName ?? "") || fallbackExt;
    const base = (fileName ?? "image")
      .replace(ext, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48);

    return `${base || "image"}${ext}`;
  }

  private extensionFromMime(mimeType: string) {
    if (mimeType === "image/png") {
      return ".png";
    }
    if (mimeType === "image/webp") {
      return ".webp";
    }
    if (mimeType === "image/gif") {
      return ".gif";
    }
    return ".jpg";
  }

  private formatAsset(row: AssetRow) {
    return {
      id: row.id,
      objectKey: row.object_key,
      originalName: row.original_name,
      mimeType: row.mime_type,
      byteSize: row.byte_size,
      assetType: row.asset_type,
      url: this.getImageUrl(row.object_key)
    };
  }
}
