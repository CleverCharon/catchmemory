import { Body, Controller, Get, Headers, Inject, Param, Post } from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import { extractBearerToken } from "../auth/bearer-token";
import { InvitesService } from "./invites.service";

interface CreateInviteBody {
  customCode?: string;
  expiresAt: string;
}

@Controller("invites")
export class InvitesController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(InvitesService) private readonly invitesService: InvitesService
  ) {}

  @Post("projects/:projectId")
  async createInvite(
    @Headers("authorization") authorization: string | undefined,
    @Param("projectId") projectId: string,
    @Body() body: CreateInviteBody
  ) {
    const user = await this.getUser(authorization);
    return this.invitesService.createInvite(user, projectId, body);
  }

  @Get("projects/:projectId/current")
  async getCurrentInvite(
    @Headers("authorization") authorization: string | undefined,
    @Param("projectId") projectId: string
  ) {
    const user = await this.getUser(authorization);
    return this.invitesService.getCurrentInvite(user, projectId);
  }

  @Post(":inviteId/revoke")
  async revokeInvite(
    @Headers("authorization") authorization: string | undefined,
    @Param("inviteId") inviteId: string
  ) {
    const user = await this.getUser(authorization);
    return this.invitesService.revokeInvite(user, inviteId);
  }

  @Get(":publicSlug")
  getInvite(@Param("publicSlug") publicSlug: string) {
    return this.invitesService.getPublicInvite(publicSlug);
  }

  private async getUser(authorization: string | undefined) {
    const token = extractBearerToken(authorization);
    const { user } = await this.authService.getCurrentUser(token);
    return user;
  }
}
