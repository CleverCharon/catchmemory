export interface AuthUser {
  id: string;
  username: string;
  phone: string;
  role: "user" | "admin";
}

export interface AdminOverviewCard {
  key: string;
  label: string;
  value: number | null;
}

export interface AdminUserListItem {
  id: string;
  username: string;
  realName: string;
  phone: string;
  role: "user" | "admin";
  status: string;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  projectCount: number;
  assetCount: number;
}

export interface AdminUserDetail {
  id: string;
  username: string;
  realName: string;
  phone: string;
  role: "user" | "admin";
  status: string;
  passwordHash: string;
  gender: string;
  birthday: string | null;
  avatarAssetId: string | null;
  avatarUrl: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  profileCreatedAt: string | null;
  profileUpdatedAt: string | null;
  projectCount: number;
  assetCount: number;
  guestSessionCount: number;
  isSuperAdmin: boolean;
}

export interface AdminImpersonationLog {
  id: string;
  adminUserId: string;
  targetUserId: string;
  adminUsername: string;
  targetUsername: string;
  issuedAt: string;
  activatedAt: string | null;
  expiresAt: string;
  revokedAt: string | null;
  status: "PENDING" | "ACTIVATED" | "EXPIRED" | "REVOKED";
}

export interface AdminAssetSummary {
  indexedAssetCount: number;
  indexedImageCount: number;
  orphanAssetCount: number;
  bucketObjectCount: number | null;
  orphanBucketObjectCount: number | null;
}

export interface AdminAssetItem {
  id: string;
  ownerUserId: string | null;
  ownerUsername: string;
  bucket: string;
  objectKey: string;
  originalName: string;
  mimeType: string;
  byteSize: string | number | null;
  assetType: string;
  createdAt: string;
  updatedAt: string;
  avatarRefCount: number;
  projectRefCount: number;
  isOrphaned: boolean;
  url: string;
}

export interface AdminTableColumnMeta {
  name: string;
  label: string;
  description: string;
  type: "text" | "longtext" | "number" | "boolean" | "date" | "datetime";
  editable?: boolean;
}

export interface AdminTableMeta {
  name:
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
  label: string;
  description: string;
  primaryKey: string;
  timeColumn?: string;
  updatedAtColumn?: string;
  supportsBulkDelete: boolean;
  columns: AdminTableColumnMeta[];
}

export type AdminTableRow = Record<string, unknown>;

export interface GuestSessionItem {
  id: string;
  ownerUserId: string;
  ownerUsername: string;
  inviteId: string;
  publicSlug: string;
  projectId: string;
  friendName: string;
  guestNameHint: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  status: "ACTIVE" | "EXPIRED" | "REVOKED";
}

interface AuthResponse {
  message: string;
  accessToken: string;
  user: AuthUser;
}

interface SessionRecord {
  accessToken: string;
  user: AuthUser;
}

interface ApiErrorPayload {
  message?: string | string[];
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "/api";
const SESSION_STORAGE_KEY = "catchmemory.admin.session";
const NETWORK_ERROR_MESSAGE =
  "无法连接到后端服务，请确认 `pnpm dev:api` 已启动，并检查 `http://localhost:3000/api/health` 是否可访问。";
const DEFAULT_ERROR_MESSAGE = "请求失败，请稍后再试。";

async function requestJson<T>(path: string, init?: RequestInit) {
  const headers = new Headers(init?.headers ?? undefined);

  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers
    });
  } catch {
    throw new Error(NETWORK_ERROR_MESSAGE);
  }

  const payload = (await response.json().catch(() => null)) as ApiErrorPayload | T | null;

  if (!response.ok) {
    const errorPayload = payload as ApiErrorPayload | null;
    const message = Array.isArray(errorPayload?.message)
      ? errorPayload.message[0]
      : errorPayload?.message || DEFAULT_ERROR_MESSAGE;
    throw new Error(message);
  }

  return payload as T;
}

async function authRequestJson<T>(path: string, init?: RequestInit) {
  const session = getAdminSession();

  if (!session) {
    throw new Error("请先登录管理员账号。");
  }

  return requestJson<T>(path, {
    ...init,
    headers: {
      Authorization: `Bearer ${session.accessToken}`,
      ...(init?.headers ?? {})
    }
  });
}

function assertAdmin(user: AuthUser) {
  if (user.role !== "admin") {
    throw new Error("当前账号不是管理员，无法进入后台。");
  }
}

export async function loginAdmin(input: { username: string; password: string }) {
  const payload = await requestJson<AuthResponse>("/auth/login/password", {
    method: "POST",
    body: JSON.stringify(input)
  });

  assertAdmin(payload.user);
  writeAdminSession({
    accessToken: payload.accessToken,
    user: payload.user
  });

  return payload.user;
}

export async function fetchCurrentAdmin() {
  const session = getAdminSession();

  if (!session) {
    return null;
  }

  const payload = await authRequestJson<{ user: AuthUser }>("/auth/me", {
    method: "GET"
  });

  assertAdmin(payload.user);
  const nextSession = {
    ...session,
    user: payload.user
  };
  writeAdminSession(nextSession);
  return nextSession;
}

export async function fetchAdminOverview() {
  const payload = await authRequestJson<{ cards: AdminOverviewCard[] }>("/admin/overview", {
    method: "GET"
  });
  return payload.cards;
}

export async function listAdminUsers(keyword?: string) {
  const query = new URLSearchParams();

  if (keyword?.trim()) {
    query.set("keyword", keyword.trim());
  }

  const suffix = query.toString() ? `?${query.toString()}` : "";
  const payload = await authRequestJson<{ items: AdminUserListItem[] }>(`/admin/users${suffix}`, {
    method: "GET"
  });
  return payload.items;
}

export async function getAdminUserDetail(userId: string) {
  const payload = await authRequestJson<{ user: AdminUserDetail }>(`/admin/users/${userId}`, {
    method: "GET"
  });
  return payload.user;
}

export async function deleteAdminUser(userId: string) {
  return authRequestJson<{
    deleted: boolean;
    userId: string;
    deletedAssetCount: number;
    objectDeletedCount: number;
    objectMissingCount: number;
  }>(`/admin/users/${userId}`, {
    method: "DELETE"
  });
}

export async function createAdminImpersonation(userId: string) {
  return authRequestJson<{
    log: AdminImpersonationLog;
    loginUrl: string;
  }>(`/admin/impersonations/${userId}`, {
    method: "POST"
  });
}

export async function listAdminImpersonationLogs(targetUserId?: string) {
  const query = new URLSearchParams();

  if (targetUserId) {
    query.set("targetUserId", targetUserId);
  }

  const suffix = query.toString() ? `?${query.toString()}` : "";
  const payload = await authRequestJson<{ items: AdminImpersonationLog[] }>(
    `/admin/impersonations${suffix}`,
    {
      method: "GET"
    }
  );
  return payload.items;
}

export async function fetchAdminAssetSummary() {
  const payload = await authRequestJson<{ summary: AdminAssetSummary }>("/admin/assets/summary", {
    method: "GET"
  });
  return payload.summary;
}

export async function listAdminAssets(startAt: string, endAt: string) {
  const query = new URLSearchParams({ startAt, endAt });
  const payload = await authRequestJson<{ items: AdminAssetItem[] }>(
    `/admin/assets?${query.toString()}`,
    {
      method: "GET"
    }
  );
  return payload.items;
}

export async function deleteAdminAsset(assetId: string) {
  return authRequestJson<{
    deleted: boolean;
    assetId: string;
    objectDeleted: boolean;
    objectMissing: boolean;
  }>(`/admin/assets/${assetId}`, {
    method: "DELETE"
  });
}

export async function clearAdminBucket() {
  return authRequestJson<{
    cleared: boolean;
    assetRecordCount: number;
    bucketDeletedCount: number;
    bucketMissingCount: number;
  }>("/admin/assets/clear-bucket", {
    method: "POST"
  });
}

export async function clearAdminOrphanObjects() {
  return authRequestJson<{
    cleared: boolean;
    orphanObjectCount: number;
    bucketDeletedCount: number;
    bucketMissingCount: number;
    objectKeys: string[];
  }>("/admin/assets/clear-orphan-objects", {
    method: "POST"
  });
}

export async function fetchAdminTableMeta() {
  const payload = await authRequestJson<{ items: AdminTableMeta[] }>("/admin/tables/meta", {
    method: "GET"
  });
  return payload.items;
}

export async function listAdminTableRows(tableName: string, startAt: string, endAt: string) {
  const query = new URLSearchParams({ startAt, endAt });
  const payload = await authRequestJson<{
    table: AdminTableMeta;
    items: AdminTableRow[];
  }>(`/admin/tables/${tableName}/rows?${query.toString()}`, {
    method: "GET"
  });
  return payload;
}

export async function updateAdminTableRow(
  tableName: string,
  rowId: string,
  values: Record<string, unknown>
) {
  const payload = await authRequestJson<{
    table: AdminTableMeta;
    row: AdminTableRow | null;
  }>(`/admin/tables/${tableName}/rows/${rowId}`, {
    method: "PATCH",
    body: JSON.stringify(values)
  });
  return payload.row;
}

export async function deleteAdminTableRow(tableName: string, rowId: string) {
  return authRequestJson<{ deleted: boolean; tableName?: string; rowId?: string }>(
    `/admin/tables/${tableName}/rows/${rowId}`,
    {
      method: "DELETE"
    }
  );
}

export async function bulkDeleteAdminTableRows(tableName: string, startAt: string, endAt: string) {
  return authRequestJson<{ deleted: boolean; tableName: string; count: number }>(
    `/admin/tables/${tableName}/bulk-delete`,
    {
      method: "POST",
      body: JSON.stringify({ startAt, endAt })
    }
  );
}

export async function listAdminGuestSessions(input: {
  startAt?: string;
  endAt?: string;
  status?: "ACTIVE" | "EXPIRED" | "REVOKED" | "ALL";
}) {
  const query = new URLSearchParams();

  if (input.startAt) {
    query.set("startAt", input.startAt);
  }

  if (input.endAt) {
    query.set("endAt", input.endAt);
  }

  if (input.status) {
    query.set("status", input.status);
  }

  const suffix = query.toString() ? `?${query.toString()}` : "";
  const payload = await authRequestJson<{ items: GuestSessionItem[] }>(
    `/admin/guest-sessions${suffix}`,
    {
      method: "GET"
    }
  );
  return payload.items;
}

export async function revokeAdminGuestSession(sessionId: string) {
  return authRequestJson<{ revoked: boolean; sessionId: string }>(
    `/admin/guest-sessions/${sessionId}/revoke`,
    {
      method: "POST"
    }
  );
}

export async function revokeAdminGuestSessionsByRange(startAt: string, endAt: string) {
  return authRequestJson<{ revoked: boolean; count: number }>("/admin/guest-sessions/revoke-all", {
    method: "POST",
    body: JSON.stringify({ startAt, endAt })
  });
}

export async function deleteInactiveAdminGuestSessionsByRange(startAt: string, endAt: string) {
  return authRequestJson<{ deleted: boolean; count: number }>(
    "/admin/guest-sessions/delete-inactive",
    {
      method: "POST",
      body: JSON.stringify({ startAt, endAt })
    }
  );
}

export function getAdminSession() {
  const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);

  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as SessionRecord;
  } catch {
    return null;
  }
}

export function clearAdminSession() {
  window.localStorage.removeItem(SESSION_STORAGE_KEY);
}

function writeAdminSession(session: SessionRecord) {
  window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
}
