import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException
} from "@nestjs/common";
import { RowDataPacket } from "mysql2/promise";
import { DatabaseService } from "../../database/database.service";
import { GalleryService } from "../gallery/gallery.service";
import { UploadService } from "../uploads/upload.service";

type AdminTableName =
  | "users"
  | "user_profiles"
  | "projects"
  | "project_invites"
  | "project_friend_details"
  | "project_messages"
  | "project_gallery_items"
  | "assets"
  | "admin_users"
  | "refresh_tokens"
  | "guest_sessions";

type ColumnType = "text" | "longtext" | "number" | "boolean" | "date" | "datetime";

interface AdminTableColumnMeta {
  name: string;
  label: string;
  description: string;
  type: ColumnType;
  editable?: boolean;
}

interface AdminTableMeta {
  name: AdminTableName;
  label: string;
  description: string;
  primaryKey: string;
  timeColumn?: string;
  updatedAtColumn?: string;
  supportsBulkDelete: boolean;
  columns: AdminTableColumnMeta[];
}

interface CountRow extends RowDataPacket {
  count: number;
}

interface UserListRow extends RowDataPacket {
  id: string;
  username: string;
  real_name: string | null;
  phone: string | null;
  role: "user" | "admin";
  status: string;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
  project_count: number;
  asset_count: number;
}

interface UserDetailRow extends RowDataPacket {
  id: string;
  username: string;
  real_name: string | null;
  phone: string | null;
  role: "user" | "admin";
  status: string;
  password_hash: string;
  gender: string | null;
  birthday: Date | string | null;
  avatar_asset_id: string | null;
  avatar_object_key: string | null;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
  profile_created_at: Date | null;
  profile_updated_at: Date | null;
  project_count: number;
  asset_count: number;
  guest_session_count: number;
  is_super_admin: 0 | 1 | null;
}

interface AssetListRow extends RowDataPacket {
  id: string;
  owner_user_id: string | null;
  owner_username: string | null;
  bucket: string;
  object_key: string;
  original_name: string | null;
  mime_type: string | null;
  byte_size: number | string | null;
  asset_type: string;
  created_at: Date;
  updated_at: Date;
  avatar_ref_count: number;
  project_ref_count: number;
}

interface AssetRow extends RowDataPacket {
  id: string;
  object_key: string;
}

interface UserDeletionProfileRow extends RowDataPacket {
  user_id: string;
  username: string;
  is_super_admin: 0 | 1 | null;
}

interface GuestSessionListRow extends RowDataPacket {
  id: string;
  owner_user_id: string;
  owner_username: string | null;
  invite_id: string;
  public_slug: string | null;
  project_id: string;
  friend_name: string | null;
  guest_name_hint: string | null;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  created_at: Date;
  session_status: "ACTIVE" | "EXPIRED" | "REVOKED";
}

const ADMIN_TABLES: Record<AdminTableName, AdminTableMeta> = {
  users: {
    name: "users",
    label: "用户主表",
    description: "保存登录手机号、密码哈希、账号状态与最近登录时间。删除账号请进入用户详情页，避免只看 ID 误删。",
    primaryKey: "id",
    timeColumn: "created_at",
    updatedAtColumn: "updated_at",
    supportsBulkDelete: false,
    columns: [
      { name: "id", label: "ID", description: "用户主键", type: "text" },
      { name: "phone", label: "手机号", description: "登录手机号", type: "text", editable: true },
      {
        name: "password_hash",
        label: "密码哈希",
        description: "加密后的密码摘要，无法反推出原密码",
        type: "text",
        editable: true
      },
      { name: "status", label: "状态", description: "ACTIVE 或 DISABLED", type: "text", editable: true },
      {
        name: "last_login_at",
        label: "最近登录",
        description: "最近一次登录时间",
        type: "datetime",
        editable: true
      },
      { name: "created_at", label: "创建时间", description: "注册时间", type: "datetime" },
      { name: "updated_at", label: "更新时间", description: "最后一次更新时间", type: "datetime" }
    ]
  },
  user_profiles: {
    name: "user_profiles",
    label: "用户资料表",
    description: "保存用户名、真实姓名、头像、生日、性别等资料。",
    primaryKey: "id",
    timeColumn: "created_at",
    updatedAtColumn: "updated_at",
    supportsBulkDelete: true,
    columns: [
      { name: "id", label: "ID", description: "资料主键", type: "text" },
      { name: "user_id", label: "用户ID", description: "关联 users.id", type: "text" },
      { name: "display_name", label: "用户名", description: "注册用户名", type: "text", editable: true },
      { name: "real_name", label: "真实姓名", description: "展示姓名", type: "text", editable: true },
      { name: "avatar_asset_id", label: "头像资源ID", description: "关联 assets.id", type: "text" },
      { name: "phone", label: "手机号", description: "资料手机号", type: "text", editable: true },
      { name: "gender", label: "性别", description: "用户性别", type: "text", editable: true },
      { name: "birthday", label: "生日", description: "用户生日", type: "date", editable: true },
      { name: "created_at", label: "创建时间", description: "资料创建时间", type: "datetime" },
      { name: "updated_at", label: "更新时间", description: "资料更新时间", type: "datetime" }
    ]
  },
  projects: {
    name: "projects",
    label: "项目主表",
    description: "保存朋友项目的基础信息、封面图、寄语与完成状态。",
    primaryKey: "id",
    timeColumn: "created_at",
    updatedAtColumn: "updated_at",
    supportsBulkDelete: true,
    columns: [
      { name: "id", label: "ID", description: "项目主键", type: "text" },
      { name: "owner_user_id", label: "拥有者ID", description: "关联 users.id", type: "text" },
      { name: "cover_asset_id", label: "封面资源ID", description: "关联 assets.id", type: "text" },
      { name: "friend_name", label: "朋友姓名", description: "卡片主标题", type: "text", editable: true },
      { name: "friend_gender", label: "朋友性别", description: "朋友性别", type: "text", editable: true },
      { name: "owner_message", label: "我的寄语", description: "用户给朋友的寄语", type: "longtext", editable: true },
      { name: "sort_order", label: "排序值", description: "手动排序权重", type: "number", editable: true },
      { name: "is_completed", label: "已完成", description: "朋友是否完成填写", type: "boolean", editable: true },
      { name: "created_at", label: "创建时间", description: "项目创建时间", type: "datetime" },
      { name: "updated_at", label: "更新时间", description: "项目更新时间", type: "datetime" }
    ]
  },
  project_invites: {
    name: "project_invites",
    label: "邀请链接表",
    description: "保存专属码、分享 slug、过期时间和链接状态。",
    primaryKey: "id",
    timeColumn: "created_at",
    updatedAtColumn: "updated_at",
    supportsBulkDelete: true,
    columns: [
      { name: "id", label: "ID", description: "邀请主键", type: "text" },
      { name: "project_id", label: "项目ID", description: "关联 projects.id", type: "text" },
      { name: "public_slug", label: "公开 slug", description: "邀请链接路径", type: "text" },
      { name: "code_hash", label: "专属码哈希", description: "专属码的哈希值", type: "text" },
      { name: "code_value", label: "专属码明文", description: "当前演示期方便运营核对", type: "text", editable: true },
      { name: "expires_at", label: "到期时间", description: "邀请链接的到期时间", type: "datetime", editable: true },
      { name: "status", label: "状态", description: "ACTIVE / EXPIRED / REVOKED", type: "text", editable: true },
      { name: "access_count", label: "访问次数", description: "访问累计次数", type: "number", editable: true },
      { name: "last_access_at", label: "最近访问", description: "最近一次打开时间", type: "datetime", editable: true },
      { name: "created_at", label: "创建时间", description: "邀请创建时间", type: "datetime" },
      { name: "updated_at", label: "更新时间", description: "邀请更新时间", type: "datetime" }
    ]
  },
  project_friend_details: {
    name: "project_friend_details",
    label: "朋友补充资料表",
    description: "保存朋友填写的生日、QQ、微信、手机号与回信。",
    primaryKey: "id",
    timeColumn: "created_at",
    updatedAtColumn: "updated_at",
    supportsBulkDelete: true,
    columns: [
      { name: "id", label: "ID", description: "补充资料主键", type: "text" },
      { name: "project_id", label: "项目ID", description: "关联 projects.id", type: "text" },
      { name: "birthday", label: "生日", description: "朋友生日", type: "date", editable: true },
      { name: "qq", label: "QQ", description: "朋友 QQ", type: "text", editable: true },
      { name: "phone", label: "手机号", description: "朋友手机号", type: "text", editable: true },
      { name: "wechat", label: "微信", description: "朋友微信号", type: "text", editable: true },
      { name: "friend_message", label: "朋友寄语", description: "朋友写给用户的寄语", type: "longtext", editable: true },
      { name: "created_at", label: "创建时间", description: "首次填写时间", type: "datetime" },
      { name: "updated_at", label: "更新时间", description: "最近修改时间", type: "datetime" }
    ]
  },
  project_messages: {
    name: "project_messages",
    label: "悄悄话消息表",
    description: "保存 owner 与 guest 的悄悄话记录。",
    primaryKey: "id",
    timeColumn: "created_at",
    supportsBulkDelete: true,
    columns: [
      { name: "id", label: "ID", description: "消息主键", type: "text" },
      { name: "project_id", label: "项目ID", description: "关联 projects.id", type: "text" },
      { name: "actor_type", label: "发送方类型", description: "OWNER / GUEST / ADMIN", type: "text", editable: true },
      {
        name: "actor_name_snapshot",
        label: "发送方名称快照",
        description: "发送时记录的名称",
        type: "text",
        editable: true
      },
      { name: "content", label: "消息内容", description: "悄悄话正文", type: "longtext", editable: true },
      { name: "created_at", label: "创建时间", description: "消息发送时间", type: "datetime" }
    ]
  },
  project_gallery_items: {
    name: "project_gallery_items",
    label: "红豆图集表",
    description: "保存项目图集中的图片资源关联、上传人类型和创建时间。",
    primaryKey: "id",
    timeColumn: "created_at",
    supportsBulkDelete: true,
    columns: [
      { name: "id", label: "ID", description: "图集项主键", type: "text" },
      { name: "project_id", label: "项目ID", description: "关联 projects.id", type: "text" },
      { name: "asset_id", label: "资源ID", description: "关联 assets.id", type: "text" },
      {
        name: "uploaded_by_type",
        label: "上传方类型",
        description: "OWNER / GUEST",
        type: "text",
        editable: true
      },
      {
        name: "uploaded_by_name_snapshot",
        label: "上传方名称快照",
        description: "上传时记录的名称",
        type: "text",
        editable: true
      },
      { name: "created_at", label: "创建时间", description: "图片加入图集时间", type: "datetime" }
    ]
  },
  assets: {
    name: "assets",
    label: "资源文件表",
    description: "记录 OSS 中图片资源的对象键、类型、大小与归属。",
    primaryKey: "id",
    timeColumn: "created_at",
    updatedAtColumn: "updated_at",
    supportsBulkDelete: true,
    columns: [
      { name: "id", label: "ID", description: "资源主键", type: "text" },
      { name: "owner_user_id", label: "拥有者ID", description: "关联 users.id", type: "text" },
      { name: "bucket", label: "Bucket", description: "OSS 存储桶名", type: "text" },
      { name: "object_key", label: "对象键", description: "OSS 文件路径", type: "text" },
      { name: "original_name", label: "原始文件名", description: "上传时的原文件名", type: "text", editable: true },
      { name: "mime_type", label: "MIME 类型", description: "文件内容类型", type: "text", editable: true },
      { name: "byte_size", label: "字节大小", description: "文件大小（字节）", type: "number" },
      {
        name: "asset_type",
        label: "资源用途",
        description: "AVATAR / PROJECT_COVER / PROJECT_ATTACHMENT",
        type: "text",
        editable: true
      },
      { name: "created_at", label: "创建时间", description: "上传时间", type: "datetime" },
      { name: "updated_at", label: "更新时间", description: "资源记录更新时间", type: "datetime" }
    ]
  },
  admin_users: {
    name: "admin_users",
    label: "管理员表",
    description: "保存管理员账号和超管标记。",
    primaryKey: "id",
    timeColumn: "created_at",
    updatedAtColumn: "updated_at",
    supportsBulkDelete: true,
    columns: [
      { name: "id", label: "ID", description: "管理员主键", type: "text" },
      { name: "username", label: "用户名", description: "管理员用户名", type: "text", editable: true },
      { name: "password_hash", label: "密码哈希", description: "管理员密码哈希", type: "text", editable: true },
      { name: "is_super_admin", label: "超管", description: "是否超管", type: "boolean", editable: true },
      { name: "created_at", label: "创建时间", description: "管理员创建时间", type: "datetime" },
      { name: "updated_at", label: "更新时间", description: "管理员更新时间", type: "datetime" }
    ]
  },
  refresh_tokens: {
    name: "refresh_tokens",
    label: "刷新令牌表",
    description: "保存登录续期令牌的哈希与失效时间。",
    primaryKey: "id",
    timeColumn: "created_at",
    supportsBulkDelete: true,
    columns: [
      { name: "id", label: "ID", description: "令牌主键", type: "text" },
      { name: "user_id", label: "用户ID", description: "关联 users.id", type: "text" },
      { name: "token_hash", label: "令牌哈希", description: "刷新令牌哈希值", type: "text", editable: true },
      { name: "expires_at", label: "到期时间", description: "令牌到期时间", type: "datetime", editable: true },
      { name: "revoked_at", label: "撤销时间", description: "令牌撤销时间", type: "datetime", editable: true },
      { name: "created_at", label: "创建时间", description: "令牌创建时间", type: "datetime" }
    ]
  },
  guest_sessions: {
    name: "guest_sessions",
    label: "Guest 会话表",
    description: "保存访客访问项目的受限会话与到期信息。",
    primaryKey: "id",
    timeColumn: "created_at",
    supportsBulkDelete: true,
    columns: [
      { name: "id", label: "ID", description: "会话主键", type: "text" },
      { name: "owner_user_id", label: "拥有者ID", description: "关联 users.id", type: "text" },
      { name: "invite_id", label: "邀请ID", description: "关联 project_invites.id", type: "text" },
      { name: "project_id", label: "项目ID", description: "关联 projects.id", type: "text" },
      {
        name: "guest_name_hint",
        label: "朋友名称快照",
        description: "朋友名称的展示快照",
        type: "text",
        editable: true
      },
      { name: "token_hash", label: "令牌哈希", description: "guest token 哈希", type: "text", editable: true },
      { name: "expires_at", label: "到期时间", description: "会话到期时间", type: "datetime", editable: true },
      { name: "revoked_at", label: "撤销时间", description: "强制失效时间", type: "datetime", editable: true },
      { name: "created_at", label: "创建时间", description: "会话创建时间", type: "datetime" }
    ]
  }
};

@Injectable()
export class AdminService {
  constructor(
    @Inject(DatabaseService) private readonly database: DatabaseService,
    @Inject(UploadService) private readonly uploadService: UploadService,
    @Inject(GalleryService) private readonly galleryService: GalleryService
  ) {}

  async getOverview() {
    const [userCount, projectCount, inviteCount, activeGuestCount, dbAssetCount, bucketCount] =
      await Promise.all([
        this.getCount("SELECT COUNT(*) AS count FROM users"),
        this.getCount("SELECT COUNT(*) AS count FROM projects"),
        this.getCount("SELECT COUNT(*) AS count FROM project_invites"),
        this.getCount(
          `
            SELECT COUNT(*) AS count
            FROM guest_sessions
            WHERE revoked_at IS NULL AND expires_at > NOW()
          `
        ),
        this.getCount("SELECT COUNT(*) AS count FROM assets"),
        this.safeBucketCount()
      ]);

    return {
      cards: [
        { key: "users", label: "注册用户", value: userCount },
        { key: "projects", label: "朋友项目", value: projectCount },
        { key: "invites", label: "邀请链接", value: inviteCount },
        { key: "guestSessions", label: "活跃 Guest 会话", value: activeGuestCount },
        { key: "assets", label: "数据库资源记录", value: dbAssetCount },
        { key: "bucketObjects", label: "OSS 当前对象数", value: bucketCount }
      ]
    };
  }

  async listUsers(keyword?: string) {
    const normalizedKeyword = (keyword ?? "").trim();
    const values: unknown[] = [];
    let whereSql = "";

    if (normalizedKeyword) {
      whereSql = `
        WHERE (
          p.display_name LIKE ?
          OR COALESCE(p.real_name, '') LIKE ?
          OR COALESCE(u.phone, '') LIKE ?
        )
      `;
      values.push(
        `%${normalizedKeyword}%`,
        `%${normalizedKeyword}%`,
        `%${normalizedKeyword}%`
      );
    }

    const rows = await this.database.query<UserListRow[]>(
      `
        SELECT
          u.id,
          p.display_name AS username,
          p.real_name,
          COALESCE(p.phone, u.phone) AS phone,
          CASE WHEN a.id IS NULL THEN 'user' ELSE 'admin' END AS role,
          u.status,
          u.last_login_at,
          u.created_at,
          u.updated_at,
          (
            SELECT COUNT(*)
            FROM projects pr
            WHERE pr.owner_user_id = u.id
          ) AS project_count,
          (
            SELECT COUNT(*)
            FROM assets s
            WHERE s.owner_user_id = u.id
          ) AS asset_count
        FROM users u
        INNER JOIN user_profiles p ON p.user_id = u.id
        LEFT JOIN admin_users a ON a.username = p.display_name
        ${whereSql}
        ORDER BY u.created_at DESC
      `,
      values
    );

    return {
      items: rows.map((row) => ({
        id: row.id,
        username: row.username,
        realName: row.real_name ?? "",
        phone: row.phone ?? "",
        role: row.role,
        status: row.status,
        lastLoginAt: row.last_login_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        projectCount: Number(row.project_count ?? 0),
        assetCount: Number(row.asset_count ?? 0)
      }))
    };
  }

  async getUserDetail(userId: string) {
    const rows = await this.database.query<UserDetailRow[]>(
      `
        SELECT
          u.id,
          p.display_name AS username,
          p.real_name,
          COALESCE(p.phone, u.phone) AS phone,
          CASE WHEN a.id IS NULL THEN 'user' ELSE 'admin' END AS role,
          u.status,
          u.password_hash,
          p.gender,
          p.birthday,
          p.avatar_asset_id,
          avatar.object_key AS avatar_object_key,
          u.last_login_at,
          u.created_at,
          u.updated_at,
          p.created_at AS profile_created_at,
          p.updated_at AS profile_updated_at,
          (
            SELECT COUNT(*)
            FROM projects pr
            WHERE pr.owner_user_id = u.id
          ) AS project_count,
          (
            SELECT COUNT(*)
            FROM assets s
            WHERE s.owner_user_id = u.id
          ) AS asset_count,
          (
            SELECT COUNT(*)
            FROM guest_sessions gs
            WHERE gs.owner_user_id = u.id
          ) AS guest_session_count,
          a.is_super_admin
        FROM users u
        INNER JOIN user_profiles p ON p.user_id = u.id
        LEFT JOIN admin_users a ON a.username = p.display_name
        LEFT JOIN assets avatar ON avatar.id = p.avatar_asset_id
        WHERE u.id = ?
        LIMIT 1
      `,
      [userId]
    );

    const row = rows[0];

    if (!row) {
      throw new NotFoundException("未找到该用户。");
    }

    return {
      user: {
        id: row.id,
        username: row.username,
        realName: row.real_name ?? "",
        phone: row.phone ?? "",
        role: row.role,
        status: row.status,
        passwordHash: row.password_hash,
        gender: row.gender ?? "",
        birthday: this.serializeScalar(row.birthday),
        avatarAssetId: row.avatar_asset_id,
        avatarUrl: row.avatar_object_key
          ? this.uploadService.getImageUrl(row.avatar_object_key)
          : null,
        lastLoginAt: row.last_login_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        profileCreatedAt: row.profile_created_at,
        profileUpdatedAt: row.profile_updated_at,
        projectCount: Number(row.project_count ?? 0),
        assetCount: Number(row.asset_count ?? 0),
        guestSessionCount: Number(row.guest_session_count ?? 0),
        isSuperAdmin: Boolean(row.is_super_admin)
      }
    };
  }

  async getAssetSummary() {
    const [
      indexedAssetCount,
      indexedImageCount,
      orphanAssetCount,
      bucketObjectCount,
      orphanBucketObjectCount
    ] =
      await Promise.all([
        this.getCount("SELECT COUNT(*) AS count FROM assets"),
        this.getCount("SELECT COUNT(*) AS count FROM assets WHERE COALESCE(mime_type, '') LIKE 'image/%'"),
        this.getCount(
          `
            SELECT COUNT(*) AS count
            FROM assets a
            WHERE
              COALESCE(a.mime_type, '') LIKE 'image/%'
              AND (SELECT COUNT(*) FROM user_profiles up WHERE up.avatar_asset_id = a.id) = 0
              AND (SELECT COUNT(*) FROM projects p WHERE p.cover_asset_id = a.id) = 0
              AND (SELECT COUNT(*) FROM project_gallery_items pg WHERE pg.asset_id = a.id) = 0
            `
          ),
        this.safeBucketCount(),
        this.safeOrphanBucketCount()
      ]);

    return {
      summary: {
        indexedAssetCount,
        indexedImageCount,
        orphanAssetCount,
        bucketObjectCount,
        orphanBucketObjectCount
      }
    };
  }

  async listAssetsByRange(startAt: string, endAt: string) {
    const range = this.requireRange(startAt, endAt);
    const rows = await this.database.query<AssetListRow[]>(
      `
        SELECT
          a.id,
          a.owner_user_id,
          owner_profile.display_name AS owner_username,
          a.bucket,
          a.object_key,
          a.original_name,
          a.mime_type,
          a.byte_size,
          a.asset_type,
          a.created_at,
          a.updated_at,
          (
            SELECT COUNT(*)
            FROM user_profiles up
            WHERE up.avatar_asset_id = a.id
          ) AS avatar_ref_count,
          (
            SELECT COUNT(*)
            FROM projects p
            WHERE p.cover_asset_id = a.id
          ) + (
            SELECT COUNT(*)
            FROM project_gallery_items pg
            WHERE pg.asset_id = a.id
          ) AS project_ref_count
        FROM assets a
        LEFT JOIN user_profiles owner_profile ON owner_profile.user_id = a.owner_user_id
        WHERE
          COALESCE(a.mime_type, '') LIKE 'image/%'
          AND a.created_at >= ?
          AND a.created_at <= ?
        ORDER BY a.created_at DESC
        LIMIT 300
      `,
      [range.start, range.end]
    );

    return {
      items: rows.map((row) => ({
        id: row.id,
        ownerUserId: row.owner_user_id,
        ownerUsername: row.owner_username ?? "",
        bucket: row.bucket,
        objectKey: row.object_key,
        originalName: row.original_name ?? "",
        mimeType: row.mime_type ?? "",
        byteSize: this.serializeScalar(row.byte_size),
        assetType: row.asset_type,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        avatarRefCount: Number(row.avatar_ref_count ?? 0),
        projectRefCount: Number(row.project_ref_count ?? 0),
        isOrphaned:
          Number(row.avatar_ref_count ?? 0) === 0 && Number(row.project_ref_count ?? 0) === 0,
        url: this.uploadService.getImageUrl(row.object_key)
      }))
    };
  }

  async deleteAsset(assetId: string) {
    const rows = await this.database.query<AssetRow[]>(
      `
        SELECT id, object_key
        FROM assets
        WHERE id = ?
        LIMIT 1
      `,
      [assetId]
    );

    const asset = rows[0];

    if (!asset) {
      throw new NotFoundException("未找到该图片资源。");
    }

    await this.database.withTransaction(async (connection) => {
      await connection.execute(
        `
          UPDATE user_profiles
          SET avatar_asset_id = NULL, updated_at = NOW()
          WHERE avatar_asset_id = ?
        `,
        [assetId]
      );

      await connection.execute(
        `
          UPDATE projects
          SET cover_asset_id = NULL, updated_at = NOW()
          WHERE cover_asset_id = ?
        `,
        [assetId]
      );

      await connection.execute("DELETE FROM project_gallery_items WHERE asset_id = ?", [assetId]);
      await connection.execute("DELETE FROM assets WHERE id = ?", [assetId]);
    });

    const deleteResult = await this.uploadService.deleteObject(asset.object_key);

    return {
      deleted: true,
      assetId,
      objectDeleted: deleteResult.deleted,
      objectMissing: deleteResult.missing
    };
  }

  async clearAllAssets() {
    const assetRows = await this.database.query<AssetRow[]>(
      `
        SELECT id, object_key
        FROM assets
      `
    );

    await this.database.withTransaction(async (connection) => {
      await connection.execute(
        `
          UPDATE user_profiles
          SET avatar_asset_id = NULL, updated_at = NOW()
          WHERE avatar_asset_id IS NOT NULL
        `
      );

      await connection.execute(
        `
          UPDATE projects
          SET cover_asset_id = NULL, updated_at = NOW()
          WHERE cover_asset_id IS NOT NULL
        `
      );

      await connection.execute("DELETE FROM project_gallery_items");
      await connection.execute("DELETE FROM assets");
    });

    const bucketResult = await this.uploadService.clearBucket();

    return {
      cleared: true,
      assetRecordCount: assetRows.length,
      bucketDeletedCount: bucketResult.deletedCount,
      bucketMissingCount: bucketResult.missingCount
    };
  }

  async clearOrphanBucketObjects() {
    const bucketResult = await this.uploadService.clearOrphanBucketObjects();

    return {
      cleared: true,
      orphanObjectCount: bucketResult.objectKeys.length,
      bucketDeletedCount: bucketResult.deletedCount,
      bucketMissingCount: bucketResult.missingCount,
      objectKeys: bucketResult.objectKeys
    };
  }

  async deleteUserAccount(userId: string, actorUserId: string) {
    if (userId === actorUserId) {
      throw new BadRequestException("不能删除当前登录的管理员账号。");
    }

    return this.deleteUserDeep(userId, { forbidSuperAdmin: true });
  }

  async listGuestSessions(input: {
    startAt?: string;
    endAt?: string;
    status?: "ACTIVE" | "EXPIRED" | "REVOKED" | "ALL";
  }) {
    const status = input.status ?? "ALL";
    const values: unknown[] = [];
    const clauses: string[] = [];

    if (input.startAt && input.endAt) {
      const range = this.requireRange(input.startAt, input.endAt);
      clauses.push("gs.created_at >= ?", "gs.created_at <= ?");
      values.push(range.start, range.end);
    }

    if (status !== "ALL") {
      if (status === "REVOKED") {
        clauses.push("gs.revoked_at IS NOT NULL");
      } else if (status === "EXPIRED") {
        clauses.push("gs.revoked_at IS NULL", "gs.expires_at <= NOW()");
      } else {
        clauses.push("gs.revoked_at IS NULL", "gs.expires_at > NOW()");
      }
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

    const rows = await this.database.query<GuestSessionListRow[]>(
      `
        SELECT
          gs.id,
          gs.owner_user_id,
          owner_profile.display_name AS owner_username,
          gs.invite_id,
          pi.public_slug,
          gs.project_id,
          p.friend_name,
          gs.guest_name_hint,
          gs.token_hash,
          gs.expires_at,
          gs.revoked_at,
          gs.created_at,
          CASE
            WHEN gs.revoked_at IS NOT NULL THEN 'REVOKED'
            WHEN gs.expires_at <= NOW() THEN 'EXPIRED'
            ELSE 'ACTIVE'
          END AS session_status
        FROM guest_sessions gs
        INNER JOIN projects p ON p.id = gs.project_id
        LEFT JOIN project_invites pi ON pi.id = gs.invite_id
        LEFT JOIN user_profiles owner_profile ON owner_profile.user_id = gs.owner_user_id
        ${whereSql}
        ORDER BY gs.created_at DESC
        LIMIT 300
      `,
      values
    );

    return {
      items: rows.map((row) => ({
        id: row.id,
        ownerUserId: row.owner_user_id,
        ownerUsername: row.owner_username ?? "",
        inviteId: row.invite_id,
        publicSlug: row.public_slug ?? "",
        projectId: row.project_id,
        friendName: row.friend_name ?? "",
        guestNameHint: row.guest_name_hint ?? "",
        tokenHash: row.token_hash,
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
        createdAt: row.created_at,
        status: row.session_status
      }))
    };
  }

  async revokeGuestSession(sessionId: string) {
    await this.database.execute(
      `
        UPDATE guest_sessions
        SET revoked_at = NOW()
        WHERE id = ? AND revoked_at IS NULL
      `,
      [sessionId]
    );

    return {
      revoked: true,
      sessionId
    };
  }

  async revokeGuestSessionsByRange(startAt: string, endAt: string) {
    const range = this.requireRange(startAt, endAt);
    const count = await this.getCount(
      `
        SELECT COUNT(*) AS count
        FROM guest_sessions
        WHERE
          created_at >= ?
          AND created_at <= ?
          AND revoked_at IS NULL
          AND expires_at > NOW()
      `,
      [range.start, range.end]
    );

    await this.database.execute(
      `
        UPDATE guest_sessions
        SET revoked_at = NOW()
        WHERE
          created_at >= ?
          AND created_at <= ?
          AND revoked_at IS NULL
          AND expires_at > NOW()
      `,
      [range.start, range.end]
    );

    return {
      revoked: true,
      count
    };
  }

  async deleteInactiveGuestSessionsByRange(startAt: string, endAt: string) {
    const range = this.requireRange(startAt, endAt);
    const count = await this.getCount(
      `
        SELECT COUNT(*) AS count
        FROM guest_sessions
        WHERE
          created_at >= ?
          AND created_at <= ?
          AND (revoked_at IS NOT NULL OR expires_at <= NOW())
      `,
      [range.start, range.end]
    );

    await this.database.execute(
      `
        DELETE FROM guest_sessions
        WHERE
          created_at >= ?
          AND created_at <= ?
          AND (revoked_at IS NOT NULL OR expires_at <= NOW())
      `,
      [range.start, range.end]
    );

    return {
      deleted: true,
      count
    };
  }

  getTableMeta() {
    return {
      items: Object.values(ADMIN_TABLES)
    };
  }

  async listTableRows(tableName: string, startAt: string, endAt: string) {
    const table = this.getTableMetaOrThrow(tableName);

    if (!table.timeColumn) {
      throw new BadRequestException("该数据表暂不支持按时间范围查询。");
    }

    const range = this.requireRange(startAt, endAt);

    const rows = await this.database.query<RowDataPacket[]>(
      `
        SELECT *
        FROM \`${table.name}\`
        WHERE \`${table.timeColumn}\` >= ? AND \`${table.timeColumn}\` <= ?
        ORDER BY \`${table.timeColumn}\` DESC
        LIMIT 200
      `,
      [range.start, range.end]
    );

    return {
      table,
      items: rows.map((row) => this.serializeRow(row as Record<string, unknown>))
    };
  }

  async updateTableRow(tableName: string, rowId: string, values: Record<string, unknown>) {
    const table = this.getTableMetaOrThrow(tableName);
    const editableColumns = table.columns.filter((column) => column.editable);
    const nextEntries = editableColumns
      .filter((column) => Object.prototype.hasOwnProperty.call(values, column.name))
      .map((column) => [column.name, this.normalizeEditableValue(column, values[column.name])] as const);

    if (nextEntries.length === 0) {
      throw new BadRequestException("没有可更新的字段。");
    }

    const assignments = nextEntries.map(([columnName]) => `\`${columnName}\` = ?`);
    const params = nextEntries.map(([, value]) => value);

    if (table.updatedAtColumn) {
      assignments.push(`\`${table.updatedAtColumn}\` = NOW()`);
    }

    params.push(rowId);

    await this.database.execute(
      `
        UPDATE \`${table.name}\`
        SET ${assignments.join(", ")}
        WHERE \`${table.primaryKey}\` = ?
      `,
      params
    );

    const rows = await this.database.query<RowDataPacket[]>(
      `
        SELECT *
        FROM \`${table.name}\`
        WHERE \`${table.primaryKey}\` = ?
        LIMIT 1
      `,
      [rowId]
    );

    return {
      table,
      row: rows[0] ? this.serializeRow(rows[0] as Record<string, unknown>) : null
    };
  }

  async deleteTableRow(tableName: string, rowId: string) {
    const table = this.getTableMetaOrThrow(tableName);

    if (table.name === "assets") {
      return this.deleteAsset(rowId);
    }

    if (table.name === "project_gallery_items") {
      return this.galleryService.deleteGalleryItemByAdmin(rowId);
    }

    if (table.name === "users") {
      throw new BadRequestException("用户主表不支持直接删除，请进入用户详情页确认用户名和资料后再删除账号。");
    }

    await this.database.execute(
      `
        DELETE FROM \`${table.name}\`
        WHERE \`${table.primaryKey}\` = ?
      `,
      [rowId]
    );

    return {
      deleted: true,
      tableName: table.name,
      rowId
    };
  }

  async bulkDeleteTableRows(tableName: string, startAt: string, endAt: string) {
    const table = this.getTableMetaOrThrow(tableName);

    if (!table.supportsBulkDelete || !table.timeColumn) {
      throw new BadRequestException("该数据表暂不支持一键按时间段删除。");
    }

    const range = this.requireRange(startAt, endAt);
    const count = await this.getCount(
      `
        SELECT COUNT(*) AS count
        FROM \`${table.name}\`
        WHERE \`${table.timeColumn}\` >= ? AND \`${table.timeColumn}\` <= ?
      `,
      [range.start, range.end]
    );

    if (count > 200) {
      throw new BadRequestException("单次最多批量删除 200 条记录，请缩小时间范围后再操作。");
    }

    if (table.name === "assets") {
      const rows = await this.database.query<AssetRow[]>(
        `
          SELECT id, object_key
          FROM assets
          WHERE created_at >= ? AND created_at <= ?
        `,
        [range.start, range.end]
      );

      for (const row of rows) {
        await this.deleteAsset(row.id);
      }

      return {
        deleted: true,
        tableName: table.name,
        count: rows.length
      };
    }

    if (table.name === "project_gallery_items") {
      const rows = await this.database.query<RowDataPacket[]>(
        `
          SELECT id
          FROM project_gallery_items
          WHERE created_at >= ? AND created_at <= ?
        `,
        [range.start, range.end]
      );

      for (const row of rows) {
        await this.galleryService.deleteGalleryItemByAdmin(String(row.id));
      }

      return {
        deleted: true,
        tableName: table.name,
        count: rows.length
      };
    }

    await this.database.execute(
      `
        DELETE FROM \`${table.name}\`
        WHERE \`${table.timeColumn}\` >= ? AND \`${table.timeColumn}\` <= ?
      `,
      [range.start, range.end]
    );

    return {
      deleted: true,
      tableName: table.name,
      count
    };
  }

  private getTableMetaOrThrow(tableName: string) {
    const table = ADMIN_TABLES[tableName as AdminTableName];

    if (!table) {
      throw new NotFoundException("未找到该数据表配置。");
    }

    return table;
  }

  private async getCount(sql: string, values: unknown[] = []) {
    const rows = await this.database.query<CountRow[]>(sql, values);
    return Number(rows[0]?.count ?? 0);
  }

  private async safeBucketCount() {
    try {
      return await this.uploadService.getBucketObjectCount();
    } catch {
      return null;
    }
  }

  private async safeOrphanBucketCount() {
    try {
      return await this.uploadService.countOrphanBucketObjects();
    } catch {
      return null;
    }
  }

  private async deleteUserDeep(
    userId: string,
    options: { forbidSuperAdmin?: boolean } = {}
  ) {
    const userRows = await this.database.query<UserDeletionProfileRow[]>(
      `
        SELECT
          up.user_id,
          up.display_name AS username,
          au.is_super_admin
        FROM user_profiles up
        LEFT JOIN admin_users au ON au.username = up.display_name
        WHERE up.user_id = ?
        LIMIT 1
      `,
      [userId]
    );

    const userProfile = userRows[0];

    if (!userProfile) {
      throw new NotFoundException("未找到该用户。");
    }

    if (options.forbidSuperAdmin && Boolean(userProfile.is_super_admin)) {
      throw new BadRequestException("不能从这里删除超级管理员账号。");
    }

    const assetRows = await this.database.query<AssetRow[]>(
      `
        SELECT DISTINCT a.id, a.object_key
        FROM assets a
        WHERE
          a.owner_user_id = ?
          OR a.id IN (
            SELECT avatar_asset_id
            FROM user_profiles
            WHERE user_id = ? AND avatar_asset_id IS NOT NULL
          )
          OR a.id IN (
            SELECT cover_asset_id
            FROM projects
            WHERE owner_user_id = ? AND cover_asset_id IS NOT NULL
          )
          OR a.id IN (
            SELECT pgi.asset_id
            FROM project_gallery_items pgi
            INNER JOIN projects p ON p.id = pgi.project_id
            WHERE p.owner_user_id = ?
          )
      `,
      [userId, userId, userId, userId]
    );

    await this.database.withTransaction(async (connection) => {
      await connection.execute(
        `
          DELETE pm
          FROM project_messages pm
          INNER JOIN projects p ON p.id = pm.project_id
          WHERE p.owner_user_id = ?
        `,
        [userId]
      );

      await connection.execute(
        `
          DELETE pfd
          FROM project_friend_details pfd
          INNER JOIN projects p ON p.id = pfd.project_id
          WHERE p.owner_user_id = ?
        `,
        [userId]
      );

      await connection.execute(
        `
          DELETE pgi
          FROM project_gallery_items pgi
          INNER JOIN projects p ON p.id = pgi.project_id
          WHERE p.owner_user_id = ?
        `,
        [userId]
      );

      await connection.execute(
        `
          DELETE gs
          FROM guest_sessions gs
          WHERE gs.owner_user_id = ?
        `,
        [userId]
      );

      await connection.execute(
        `
          DELETE pi
          FROM project_invites pi
          INNER JOIN projects p ON p.id = pi.project_id
          WHERE p.owner_user_id = ?
        `,
        [userId]
      );

      await connection.execute("DELETE FROM refresh_tokens WHERE user_id = ?", [userId]);
      await connection.execute(
        "DELETE FROM admin_impersonation_logs WHERE admin_user_id = ? OR target_user_id = ?",
        [userId, userId]
      );
      await connection.execute("DELETE FROM projects WHERE owner_user_id = ?", [userId]);
      await connection.execute("DELETE FROM admin_users WHERE username = ?", [userProfile.username]);
      await connection.execute("DELETE FROM user_profiles WHERE user_id = ?", [userId]);
      await connection.execute("DELETE FROM assets WHERE owner_user_id = ?", [userId]);

      if (assetRows.length > 0) {
        await connection.execute(
          `
            DELETE FROM assets
            WHERE id IN (${assetRows.map(() => "?").join(", ")})
          `,
          assetRows.map((row) => row.id)
        );
      }

      await connection.execute("DELETE FROM users WHERE id = ?", [userId]);
    });

    let objectDeletedCount = 0;
    let objectMissingCount = 0;

    for (const asset of assetRows) {
      const deleteResult = await this.uploadService.deleteObject(asset.object_key);

      if (deleteResult.deleted) {
        objectDeletedCount += 1;
      } else if (deleteResult.missing) {
        objectMissingCount += 1;
      }
    }

    return {
      deleted: true,
      userId,
      deletedAssetCount: assetRows.length,
      objectDeletedCount,
      objectMissingCount
    };
  }

  private requireRange(startAt?: string, endAt?: string) {
    if (!startAt || !endAt) {
      throw new BadRequestException("请先选择开始时间和结束时间。");
    }

    const start = this.normalizeRangeBoundary(startAt, "start");
    const end = this.normalizeRangeBoundary(endAt, "end");

    if (start > end) {
      throw new BadRequestException("开始时间不能晚于结束时间。");
    }

    return { start, end };
  }

  private normalizeRangeBoundary(value: string, side: "start" | "end") {
    const normalized = value.trim().replace("T", " ");

    if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
      return `${normalized} ${side === "start" ? "00:00:00" : "23:59:59"}`;
    }

    if (/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}$/.test(normalized)) {
      return `${normalized}:00`;
    }

    if (/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}$/.test(normalized)) {
      return normalized;
    }

    throw new BadRequestException("时间格式不正确，请使用 YYYY-MM-DD 或 YYYY-MM-DD HH:mm。");
  }

  private normalizeEditableValue(
    column: AdminTableColumnMeta,
    value: unknown
  ): string | number | null {
    if (column.type === "boolean") {
      if (value === null || value === undefined || value === "") {
        return 0;
      }

      return value === true ||
        value === 1 ||
        value === "1" ||
        value === "true" ||
        value === "TRUE"
        ? 1
        : 0;
    }

    if (column.type === "number") {
      if (value === null || value === undefined || value === "") {
        return 0;
      }

      const parsed = Number(value);

      if (!Number.isFinite(parsed)) {
        throw new BadRequestException(`${column.label} 必须是有效数字。`);
      }

      return parsed;
    }

    if (column.type === "date") {
      if (value === null || value === undefined || value === "") {
        return null;
      }

      const normalized = String(value).trim();

      if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
        throw new BadRequestException(`${column.label} 请使用 YYYY-MM-DD 格式。`);
      }

      return normalized;
    }

    if (column.type === "datetime") {
      if (value === null || value === undefined || value === "") {
        return null;
      }

      return this.normalizeRangeBoundary(String(value), "start");
    }

    if (value === null || value === undefined || value === "") {
      return null;
    }

    return String(value).trim();
  }

  private serializeRow(row: Record<string, unknown>) {
    return Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key, this.serializeScalar(value)])
    );
  }

  private serializeScalar(value: unknown) {
    if (value instanceof Date) {
      return value.toISOString();
    }

    if (typeof value === "bigint") {
      return value.toString();
    }

    return value;
  }
}
