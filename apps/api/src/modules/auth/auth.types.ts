export type AuthRole = "user" | "admin";

export interface AuthUser {
  id: string;
  username: string;
  phone: string;
  role: AuthRole;
}

export interface AuthTokenPayload {
  sub: string;
  username: string;
  phone: string;
  role: AuthRole;
}

export interface GuestTokenPayload {
  sid: string;
  inviteId: string;
  projectId: string;
  ownerUserId: string;
  actorType: "GUEST";
}
