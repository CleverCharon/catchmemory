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

interface ProjectRow extends RowDataPacket {
  id: string;
  owner_user_id: string;
  friend_name: string;
}

interface OwnerProfileRow extends RowDataPacket {
  display_name: string;
  real_name: string | null;
}

interface MessageRow extends RowDataPacket {
  id: string;
  project_id: string;
  actor_type: "OWNER" | "GUEST" | "ADMIN";
  actor_name_snapshot: string;
  content: string;
  created_at: Date;
}

const message = {
  contentRequired: "\u6084\u6084\u8bdd\u5185\u5bb9\u4e0d\u80fd\u4e3a\u7a7a\u3002",
  projectNotFound: "\u672a\u627e\u5230\u53ef\u7559\u8a00\u7684\u9879\u76ee\u3002"
} as const;

@Injectable()
export class MessagesService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async listMessages(projectId: string) {
    await this.getProject(projectId);

    const rows = await this.database.query<MessageRow[]>(
      `
        SELECT
          id,
          project_id,
          actor_type,
          actor_name_snapshot,
          content,
          created_at
        FROM project_messages
        WHERE project_id = ?
        ORDER BY created_at ASC
      `,
      [projectId]
    );

    return {
      items: rows.map((row) => ({
        id: row.id,
        projectId: row.project_id,
        senderType: row.actor_type,
        senderDisplayName: row.actor_name_snapshot,
        content: row.content,
        createdAt: row.created_at
      }))
    };
  }

  async sendOwnerMessage(user: AuthUser, projectId: string, content: string) {
    const project = await this.getOwnedProject(projectId, user.id);
    const senderName = await this.getOwnerDisplayName(user.id, user.username);
    await this.insertMessage(project.id, "OWNER", senderName, content);
    return this.listMessages(projectId);
  }

  async sendGuestMessage(projectId: string, senderDisplayName: string, content: string) {
    await this.getProject(projectId);
    await this.insertMessage(projectId, "GUEST", senderDisplayName, content);
    return this.listMessages(projectId);
  }

  async ensureOwnedProject(projectId: string, ownerUserId: string) {
    return this.getOwnedProject(projectId, ownerUserId);
  }

  private async insertMessage(
    projectId: string,
    actorType: "OWNER" | "GUEST",
    senderDisplayName: string,
    content: string
  ) {
    const normalizedContent = content.trim();

    if (!normalizedContent) {
      throw new BadRequestException(message.contentRequired);
    }

    await this.database.execute(
      `
        INSERT INTO project_messages (
          id,
          project_id,
          actor_type,
          actor_name_snapshot,
          content
        )
        VALUES (?, ?, ?, ?, ?)
      `,
      [randomUUID(), projectId, actorType, senderDisplayName.trim() || "\u533f\u540d", normalizedContent]
    );
  }

  private async getProject(projectId: string) {
    const rows = await this.database.query<ProjectRow[]>(
      `
        SELECT id, owner_user_id, friend_name
        FROM projects
        WHERE id = ?
        LIMIT 1
      `,
      [projectId]
    );

    if (!rows[0]) {
      throw new NotFoundException(message.projectNotFound);
    }

    return rows[0];
  }

  private async getOwnedProject(projectId: string, ownerUserId: string) {
    const rows = await this.database.query<ProjectRow[]>(
      `
        SELECT id, owner_user_id, friend_name
        FROM projects
        WHERE id = ? AND owner_user_id = ?
        LIMIT 1
      `,
      [projectId, ownerUserId]
    );

    if (!rows[0]) {
      throw new NotFoundException(message.projectNotFound);
    }

    return rows[0];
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
}
