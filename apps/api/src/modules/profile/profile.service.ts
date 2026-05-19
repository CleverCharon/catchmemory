import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { RowDataPacket } from "mysql2/promise";
import { DatabaseService } from "../../database/database.service";
import { AuthUser } from "../auth/auth.types";
import { UploadService } from "../uploads/upload.service";

interface UpdateProfileInput {
  realName?: string;
  phone?: string;
  gender?: string;
  birthday?: string | null;
  avatarAssetId?: string | null;
}

interface ProfileRow extends RowDataPacket {
  id: string;
  user_id: string;
  display_name: string;
  real_name: string | null;
  phone: string | null;
  gender: string | null;
  birthday: string | Date | null;
  avatar_asset_id: string | null;
  avatar_object_key: string | null;
  created_at: Date;
  updated_at: Date;
}

interface AssetOwnerRow extends RowDataPacket {
  id: string;
}

@Injectable()
export class ProfileService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(UploadService) private readonly uploadService: UploadService
  ) {}

  async getProfile(user: AuthUser) {
    const profile = await this.getProfileRow(user.id);

    return {
      profile: this.formatProfile(profile, user)
    };
  }

  async updateProfile(user: AuthUser, input: UpdateProfileInput) {
    const existing = await this.getProfileRow(user.id);
    const realName = (input.realName ?? "").trim();

    if (!realName) {
      throw new BadRequestException("\u8bf7\u586b\u5199\u771f\u5b9e\u59d3\u540d\u540e\u518d\u7ee7\u7eed\u3002");
    }

    const avatarAssetId =
      input.avatarAssetId === undefined ? existing.avatar_asset_id : input.avatarAssetId;

    if (avatarAssetId) {
      await this.ensureAssetBelongsToUser(avatarAssetId, user.id);
    }

    await this.database.execute(
      `
        UPDATE user_profiles
        SET
          real_name = ?,
          phone = ?,
          gender = ?,
          birthday = ?,
          avatar_asset_id = ?,
          updated_at = NOW()
        WHERE user_id = ?
      `,
      [
        realName,
        (input.phone ?? existing.phone ?? user.phone).trim(),
        this.normalizeGender(input.gender ?? existing.gender),
        this.normalizeBirthday(input.birthday ?? existing.birthday),
        avatarAssetId ?? null,
        user.id
      ]
    );

    return this.getProfile(user);
  }

  private async getProfileRow(userId: string) {
    const rows = await this.database.query<ProfileRow[]>(
      `
        SELECT
          p.id,
          p.user_id,
          p.display_name,
          p.real_name,
          p.phone,
          p.gender,
          p.birthday,
          p.avatar_asset_id,
          a.object_key AS avatar_object_key,
          p.created_at,
          p.updated_at
        FROM user_profiles p
        LEFT JOIN assets a ON a.id = p.avatar_asset_id
        WHERE p.user_id = ?
        LIMIT 1
      `,
      [userId]
    );

    if (!rows[0]) {
      throw new NotFoundException("\u672a\u627e\u5230\u7528\u6237\u8d44\u6599\u3002");
    }

    return rows[0];
  }

  private async ensureAssetBelongsToUser(assetId: string, userId: string) {
    const rows = await this.database.query<AssetOwnerRow[]>(
      "SELECT id FROM assets WHERE id = ? AND owner_user_id = ? LIMIT 1",
      [assetId, userId]
    );

    if (!rows[0]) {
      throw new BadRequestException("\u5934\u50cf\u56fe\u7247\u4e0d\u5b58\u5728\u6216\u65e0\u6743\u4f7f\u7528\u3002");
    }
  }

  private normalizeGender(value?: string | null) {
    const gender = (value ?? "").trim();
    return gender || null;
  }

  private normalizeBirthday(value?: string | Date | null) {
    if (!value) {
      return null;
    }

    if (value instanceof Date) {
      return this.formatDateOnly(value);
    }

    const birthday = value.trim();
    if (!birthday) {
      return null;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(birthday)) {
      throw new BadRequestException("\u751f\u65e5\u683c\u5f0f\u8bf7\u4f7f\u7528 YYYY-MM-DD\u3002");
    }

    return birthday;
  }

  private formatDateOnly(value: Date) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(
      value.getDate()
    ).padStart(2, "0")}`;
  }

  private formatProfile(row: ProfileRow, user: AuthUser) {
    return {
      id: row.id,
      userId: row.user_id,
      username: row.display_name || user.username,
      realName: row.real_name ?? "",
      phone: row.phone ?? user.phone,
      gender: row.gender ?? "",
      birthday: this.normalizeBirthday(row.birthday) ?? "",
      avatarAssetId: row.avatar_asset_id,
      avatarUrl: row.avatar_object_key ? this.uploadService.getImageUrl(row.avatar_object_key) : null,
      isComplete: Boolean(row.real_name?.trim()),
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}
