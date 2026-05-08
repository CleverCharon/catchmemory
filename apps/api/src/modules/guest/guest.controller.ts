import { Body, Controller, Get, Headers, Inject, Param, Patch, Post } from "@nestjs/common";
import { GuestService } from "./guest.service";

interface RedeemInviteBody {
  code: string;
}

interface UpdateGuestProjectBody {
  birthday?: string | null;
  qq?: string;
  phone?: string;
  wechat?: string;
  friendMessage?: string;
  markCompleted?: boolean;
}

@Controller("guest")
export class GuestController {
  constructor(@Inject(GuestService) private readonly guestService: GuestService) {}

  @Post("redeem/:publicSlug")
  redeemInvite(@Param("publicSlug") publicSlug: string, @Body() body: RedeemInviteBody) {
    return this.guestService.redeemInvite(publicSlug, body);
  }

  @Get("projects/:projectId")
  getGuestProject(
    @Headers("authorization") authorization: string | undefined,
    @Param("projectId") projectId: string
  ) {
    return this.guestService.getGuestProject(authorization, projectId);
  }

  @Patch("projects/:projectId")
  updateGuestProject(
    @Headers("authorization") authorization: string | undefined,
    @Param("projectId") projectId: string,
    @Body() body: UpdateGuestProjectBody
  ) {
    return this.guestService.updateGuestProject(authorization, projectId, body);
  }
}
