export type AuthRole = "user" | "admin";
export type ViewerType = "OWNER" | "GUEST";
export type InviteStatus = "ACTIVE" | "EXPIRED" | "REVOKED";
export type SenderType = "OWNER" | "GUEST" | "ADMIN";

export interface AuthUser {
  id: string;
  username: string;
  phone: string;
  role: AuthRole;
}

export interface UserProfile {
  id: string;
  userId: string;
  username: string;
  realName: string;
  phone: string;
  gender: string;
  birthday: string;
  avatarAssetId: string | null;
  avatarUrl: string | null;
  isComplete: boolean;
}

export interface UploadedAsset {
  id: string;
  objectKey: string;
  originalName: string | null;
  mimeType: string;
  byteSize: number;
  assetType: "AVATAR" | "PROJECT_COVER" | "PROJECT_ATTACHMENT";
  url: string;
}

export interface FriendProject {
  id: string;
  ownerUserId: string;
  coverAssetId: string | null;
  coverUrl: string | null;
  friendName: string;
  friendGender: string;
  ownerMessage: string;
  sortOrder: number;
  isCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectFriendDetails {
  birthday: string;
  qq: string;
  phone: string;
  wechat: string;
  friendMessage: string;
  updatedAt: string | null;
  hasResponse: boolean;
}

export interface ProjectInvite {
  id: string;
  projectId: string;
  publicSlug: string;
  codeValue: string | null;
  expiresAt: string;
  status: InviteStatus;
  accessCount: number;
  lastAccessAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetail extends FriendProject {
  friendDetails: ProjectFriendDetails;
  invite: ProjectInvite | null;
}

export interface OwnerProjectResponse {
  project: ProjectDetail;
  viewer: {
    type: "OWNER";
  };
}

export interface GuestProjectResponse {
  project: ProjectDetail;
  viewer: {
    type: "GUEST";
    projectId: string;
    inviteId: string;
    friendName: string;
    expiresAt: string;
  };
}

export interface InviteProjectPreview {
  projectId: string;
  friendName: string;
  friendGender: string;
  ownerMessage: string;
  coverUrl: string | null;
}

export interface InvitePreviewResponse {
  invite: {
    publicSlug: string;
    expiresAt: string;
    status: InviteStatus;
    accessCount: number;
    lastAccessAt: string | null;
  };
  project: InviteProjectPreview;
}

export interface InviteGenerationResponse {
  invite: ProjectInvite;
  project: InviteProjectPreview;
  shareUrl: string;
}

export interface CurrentInviteResponse {
  invite: ProjectInvite | null;
  shareUrl: string | null;
}

export interface ProjectMessage {
  id: string;
  projectId: string;
  senderType: SenderType;
  senderDisplayName: string;
  content: string;
  createdAt: string;
}

export interface ProjectGalleryItem {
  id: string;
  projectId: string;
  assetId: string;
  uploadedByType: ViewerType;
  uploadedByName: string;
  createdAt: string;
  originalName: string | null;
  mimeType: string;
  byteSize: number;
  assetType: "PROJECT_ATTACHMENT";
  objectKey: string;
  url: string;
}

interface AuthResponse {
  message: string;
  accessToken: string;
  user: AuthUser;
}

interface RegisterResponse {
  message: string;
  user: AuthUser;
}

interface SendVerificationCodeResponse {
  message: string;
  provider: "ALIYUN" | "MOCK" | "FIXED";
  retryAfterSeconds: number;
  expiresInSeconds: number;
}

interface SessionRecord {
  accessToken: string;
  user: AuthUser;
}

type SessionScope = "persistent" | "ephemeral";

export interface GuestSessionRecord {
  publicSlug: string;
  accessToken: string;
  projectId: string;
  inviteId: string;
  friendName: string;
  expiresAt: string;
}

interface ApiErrorPayload {
  message?: string | string[];
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, "") ?? "/api";
const SESSION_STORAGE_KEY = "catchmemory.session";
const EPHEMERAL_SESSION_STORAGE_KEY = "catchmemory.session.ephemeral";
const GUEST_SESSION_STORAGE_KEY = "catchmemory.guestSessions";
const NETWORK_ERROR_MESSAGE =
  "\u65e0\u6cd5\u8fde\u63a5\u5230\u540e\u7aef\u670d\u52a1\uff0c\u8bf7\u786e\u8ba4 `pnpm dev:api` \u5df2\u542f\u52a8\uff0c\u5e76\u68c0\u67e5 `http://localhost:3000/api/health` \u662f\u5426\u53ef\u8bbf\u95ee\u3002";
const DEFAULT_ERROR_MESSAGE =
  "\u8bf7\u6c42\u5931\u8d25\uff0c\u8bf7\u7a0d\u540e\u518d\u8bd5\u3002";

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

async function bearerRequestJson<T>(token: string, path: string, init?: RequestInit) {
  return requestJson<T>(path, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {})
    }
  });
}

async function authRequestJson<T>(path: string, init?: RequestInit) {
  const session = getSession();

  if (!session) {
    throw new Error("\u8bf7\u5148\u767b\u5f55\u3002");
  }

  return bearerRequestJson<T>(session.accessToken, path, init);
}

export async function registerUser(input: {
  username: string;
  password: string;
  confirmPassword: string;
  phone: string;
  verificationCode: string;
  inviteCode?: string;
}) {
  return requestJson<RegisterResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export async function sendVerificationCode(input: {
  phone: string;
  scene: "REGISTER" | "LOGIN";
}) {
  return requestJson<SendVerificationCodeResponse>("/auth/verification-code", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export async function loginWithPassword(input: {
  username: string;
  password: string;
}) {
  const payload = await requestJson<AuthResponse>("/auth/login/password", {
    method: "POST",
    body: JSON.stringify(input)
  });

    writeSession({
      accessToken: payload.accessToken,
      user: payload.user
    }, "persistent");

  return payload;
}

export async function loginWithPhone(input: {
  phone: string;
  verificationCode: string;
}) {
  const payload = await requestJson<AuthResponse>("/auth/login/phone", {
    method: "POST",
    body: JSON.stringify(input)
  });

    writeSession({
      accessToken: payload.accessToken,
      user: payload.user
    }, "persistent");

  return payload;
}

export async function loginWithImpersonationToken(token: string) {
  const payload = await requestJson<AuthResponse>("/auth/impersonate/exchange", {
    method: "POST",
    body: JSON.stringify({ token })
  });

  writeSession(
    {
      accessToken: payload.accessToken,
      user: payload.user
    },
    "ephemeral"
  );

  return payload;
}

export async function fetchCurrentUser() {
  const sessionState = readSessionState();

  if (!sessionState) {
    return null;
  }

  const payload = await authRequestJson<{ user: AuthUser }>("/auth/me", {
    method: "GET"
  });

  const nextSession = {
    ...sessionState.session,
    user: payload.user
  };

  writeSession(nextSession, sessionState.scope);
  return nextSession;
}

export async function fetchMyProfile() {
  const payload = await authRequestJson<{ profile: UserProfile }>("/profile/me", {
    method: "GET"
  });

  return payload.profile;
}

export async function saveMyProfile(input: {
  realName: string;
  phone: string;
  gender: string;
  birthday: string;
  avatarAssetId: string | null;
}) {
  const payload = await authRequestJson<{ profile: UserProfile }>("/profile/me", {
    method: "PATCH",
    body: JSON.stringify(input)
  });

  return payload.profile;
}

export async function uploadImage(input: {
  dataUrl: string;
  fileName: string;
  mimeType: string;
  usage: "AVATAR" | "PROJECT_COVER" | "PROJECT_ATTACHMENT";
}) {
  const payload = await authRequestJson<{ asset: UploadedAsset }>("/uploads/image", {
    method: "POST",
    body: JSON.stringify(input)
  });

  return payload.asset;
}

export async function listProjects(input: { keyword?: string; sort?: string } = {}) {
  const query = new URLSearchParams();

  if (input.keyword) {
    query.set("keyword", input.keyword);
  }

  if (input.sort) {
    query.set("sort", input.sort);
  }

  const suffix = query.toString() ? `?${query.toString()}` : "";
  const payload = await authRequestJson<{ items: FriendProject[] }>(`/projects${suffix}`, {
    method: "GET"
  });

  return payload.items;
}

export async function getProject(projectId: string) {
  return authRequestJson<OwnerProjectResponse>(`/projects/${projectId}`, {
    method: "GET"
  });
}

export async function createProject(input: {
  friendName: string;
  friendGender: string;
  ownerMessage: string;
  coverAssetId: string | null;
}) {
  return authRequestJson<OwnerProjectResponse>("/projects", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export async function updateProject(
  projectId: string,
  input: {
    friendName: string;
    friendGender: string;
    ownerMessage: string;
    coverAssetId: string | null;
  }
) {
  return authRequestJson<OwnerProjectResponse>(`/projects/${projectId}`, {
    method: "PATCH",
    body: JSON.stringify(input)
  });
}

export async function deleteProject(projectId: string) {
  return authRequestJson<{ deleted: boolean; projectId: string }>(`/projects/${projectId}`, {
    method: "DELETE"
  });
}

export async function getCurrentInvite(projectId: string) {
  return authRequestJson<CurrentInviteResponse>(`/invites/projects/${projectId}/current`, {
    method: "GET"
  });
}

export async function createProjectInvite(
  projectId: string,
  input: {
    customCode?: string;
    expiresAt: string;
  }
) {
  return authRequestJson<InviteGenerationResponse>(`/invites/projects/${projectId}`, {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export async function revokeProjectInvite(inviteId: string) {
  return authRequestJson<{ revoked: boolean; inviteId: string }>(`/invites/${inviteId}/revoke`, {
    method: "POST"
  });
}

export async function getInvitePreview(publicSlug: string) {
  return requestJson<InvitePreviewResponse>(`/invites/${publicSlug}`, {
    method: "GET"
  });
}

export async function redeemGuestInvite(publicSlug: string, code: string) {
  const payload = await requestJson<{
    accessToken: string;
    project: ProjectDetail;
    viewer: GuestProjectResponse["viewer"];
  }>(`/guest/redeem/${publicSlug}`, {
    method: "POST",
    body: JSON.stringify({ code })
  });

  writeGuestSession({
    publicSlug,
    accessToken: payload.accessToken,
    projectId: payload.viewer.projectId,
    inviteId: payload.viewer.inviteId,
    friendName: payload.viewer.friendName,
    expiresAt: payload.viewer.expiresAt
  });

  return payload;
}

export async function fetchGuestProject(projectId: string, accessToken: string) {
  return bearerRequestJson<GuestProjectResponse>(accessToken, `/guest/projects/${projectId}`, {
    method: "GET"
  });
}

export async function saveGuestProject(
  projectId: string,
  accessToken: string,
  input: {
    birthday?: string | null;
    qq?: string;
    phone?: string;
    wechat?: string;
    friendMessage?: string;
    markCompleted?: boolean;
  }
) {
  return bearerRequestJson<GuestProjectResponse>(accessToken, `/guest/projects/${projectId}`, {
    method: "PATCH",
    body: JSON.stringify(input)
  });
}

export async function listProjectMessages(projectId: string, accessToken?: string) {
  const payload = accessToken
    ? await bearerRequestJson<{ items: ProjectMessage[] }>(accessToken, `/messages/projects/${projectId}`, {
        method: "GET"
      })
    : await authRequestJson<{ items: ProjectMessage[] }>(`/messages/projects/${projectId}`, {
        method: "GET"
      });

  return payload.items;
}

export async function sendProjectMessage(
  projectId: string,
  content: string,
  accessToken?: string
) {
  const payload = accessToken
    ? await bearerRequestJson<{ items: ProjectMessage[] }>(
        accessToken,
        `/messages/projects/${projectId}`,
        {
          method: "POST",
          body: JSON.stringify({ content })
        }
      )
    : await authRequestJson<{ items: ProjectMessage[] }>(`/messages/projects/${projectId}`, {
        method: "POST",
        body: JSON.stringify({ content })
      });

  return payload.items;
}

export async function listProjectGallery(projectId: string, accessToken?: string) {
  const payload = accessToken
    ? await bearerRequestJson<{ items: ProjectGalleryItem[] }>(
        accessToken,
        `/gallery/projects/${projectId}`,
        {
          method: "GET"
        }
      )
    : await authRequestJson<{ items: ProjectGalleryItem[] }>(`/gallery/projects/${projectId}`, {
        method: "GET"
      });

  return payload.items;
}

export async function uploadProjectGalleryImage(
  projectId: string,
  input: {
    dataUrl: string;
    fileName: string;
    mimeType: string;
  },
  accessToken?: string
) {
  const payload = accessToken
    ? await bearerRequestJson<{ item: ProjectGalleryItem }>(
        accessToken,
        `/gallery/projects/${projectId}/upload`,
        {
          method: "POST",
          body: JSON.stringify(input)
        }
      )
    : await authRequestJson<{ item: ProjectGalleryItem }>(`/gallery/projects/${projectId}/upload`, {
        method: "POST",
        body: JSON.stringify(input)
      });

  return payload.item;
}

export async function deleteProjectGalleryItem(itemId: string, accessToken?: string) {
  const payload = accessToken
    ? await bearerRequestJson<{
        deleted: boolean;
        itemId: string;
        objectDeleted: boolean;
        objectMissing: boolean;
      }>(accessToken, `/gallery/items/${itemId}`, {
        method: "DELETE"
      })
    : await authRequestJson<{
        deleted: boolean;
        itemId: string;
        objectDeleted: boolean;
        objectMissing: boolean;
      }>(`/gallery/items/${itemId}`, {
        method: "DELETE"
      });

  return payload;
}

export function getSession() {
  return readSessionState()?.session ?? null;
}

export function clearSession() {
  const sessionState = readSessionState();

  if (!sessionState) {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.sessionStorage.removeItem(EPHEMERAL_SESSION_STORAGE_KEY);
    return;
  }

  if (sessionState.scope === "ephemeral") {
    window.sessionStorage.removeItem(EPHEMERAL_SESSION_STORAGE_KEY);
    return;
  }

  window.localStorage.removeItem(SESSION_STORAGE_KEY);
}

function writeSession(session: SessionRecord, scope: SessionScope) {
  if (scope === "ephemeral") {
    window.sessionStorage.setItem(EPHEMERAL_SESSION_STORAGE_KEY, JSON.stringify(session));
    return;
  }

  window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  window.sessionStorage.removeItem(EPHEMERAL_SESSION_STORAGE_KEY);
}

function readSessionState() {
  const ephemeral = parseSession(window.sessionStorage.getItem(EPHEMERAL_SESSION_STORAGE_KEY));

  if (ephemeral) {
    return {
      session: ephemeral,
      scope: "ephemeral" as const
    };
  }

  const persistent = parseSession(window.localStorage.getItem(SESSION_STORAGE_KEY));

  if (persistent) {
    return {
      session: persistent,
      scope: "persistent" as const
    };
  }

  return null;
}

function parseSession(raw: string | null) {
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as SessionRecord;
  } catch {
    return null;
  }
}

export function getGuestSession(publicSlug: string) {
  const raw = window.localStorage.getItem(GUEST_SESSION_STORAGE_KEY);

  if (!raw) {
    return null;
  }

  try {
    const sessions = JSON.parse(raw) as Record<string, GuestSessionRecord>;
    return sessions[publicSlug] ?? null;
  } catch {
    return null;
  }
}

export function clearGuestSession(publicSlug: string) {
  const raw = window.localStorage.getItem(GUEST_SESSION_STORAGE_KEY);

  if (!raw) {
    return;
  }

  try {
    const sessions = JSON.parse(raw) as Record<string, GuestSessionRecord>;
    delete sessions[publicSlug];
    window.localStorage.setItem(GUEST_SESSION_STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    window.localStorage.removeItem(GUEST_SESSION_STORAGE_KEY);
  }
}

function writeGuestSession(session: GuestSessionRecord) {
  const raw = window.localStorage.getItem(GUEST_SESSION_STORAGE_KEY);
  let sessions: Record<string, GuestSessionRecord> = {};

  if (raw) {
    try {
      sessions = JSON.parse(raw) as Record<string, GuestSessionRecord>;
    } catch {
      sessions = {};
    }
  }

  sessions[session.publicSlug] = session;
  window.localStorage.setItem(GUEST_SESSION_STORAGE_KEY, JSON.stringify(sessions));
}
