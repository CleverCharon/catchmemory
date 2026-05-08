import { Body, Controller, Get, Headers, Inject, Param, Post, UnauthorizedException } from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import { extractBearerToken } from "../auth/bearer-token";
import { GuestService } from "../guest/guest.service";
import { MessagesService } from "./messages.service";

interface SendMessageBody {
  content: string;
}

@Controller("messages")
export class MessagesController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(GuestService) private readonly guestService: GuestService,
    @Inject(MessagesService) private readonly messagesService: MessagesService
  ) {}

  @Get("projects/:projectId")
  async listMessages(
    @Headers("authorization") authorization: string | undefined,
    @Param("projectId") projectId: string
  ) {
    await this.resolveViewer(authorization, projectId);
    return this.messagesService.listMessages(projectId);
  }

  @Post("projects/:projectId")
  async sendMessage(
    @Headers("authorization") authorization: string | undefined,
    @Param("projectId") projectId: string,
    @Body() body: SendMessageBody
  ) {
    const viewer = await this.resolveViewer(authorization, projectId);

    if (viewer.type === "OWNER") {
      return this.messagesService.sendOwnerMessage(viewer.user, projectId, body.content);
    }

    return this.messagesService.sendGuestMessage(
      projectId,
      viewer.friendName || "\u670b\u53cb",
      body.content
    );
  }

  private async resolveViewer(authorization: string | undefined, projectId: string) {
    const token = extractBearerToken(authorization);
    let ownerResolved = false;

    try {
      const { user } = await this.authService.getCurrentUser(token);
      ownerResolved = true;
      await this.messagesService.ensureOwnedProject(projectId, user.id);
      return {
        type: "OWNER" as const,
        user
      };
    } catch (error) {
      if (ownerResolved) {
        throw error;
      }
    }

    try {
      const session = await this.guestService.getGuestSessionFromToken(token, projectId);
      return {
        type: "GUEST" as const,
        friendName: session.guest_name_hint ?? ""
      };
    } catch {}

    throw new UnauthorizedException("\u8bf7\u5148\u4ee5\u5408\u6cd5\u8eab\u4efd\u8bbf\u95ee\u8be5\u9879\u76ee\u3002");
  }
}
