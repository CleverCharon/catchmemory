export type Gender = "male" | "female" | "other" | "unknown";

export type InviteActor = "owner" | "guest";

export interface UserProfileDraft {
  displayName: string;
  phone?: string;
  avatarUrl?: string;
  bio?: string;
}

export interface ProjectCardSummary {
  id: string;
  friendName: string;
  coverAssetUrl?: string;
  sortOrder: number;
  updatedAt: string;
}

export interface InvitePolicy {
  customCode?: string;
  expiresAt: string;
}

