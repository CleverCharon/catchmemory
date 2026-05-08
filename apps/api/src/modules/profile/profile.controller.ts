import { Body, Controller, Get, Headers, Inject, Patch } from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import { extractBearerToken } from "../auth/bearer-token";
import { ProfileService } from "./profile.service";

@Controller("profile")
export class ProfileController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(ProfileService) private readonly profileService: ProfileService
  ) {}

  @Get("me")
  async getMyProfile(@Headers("authorization") authorization: string | undefined) {
    const token = extractBearerToken(authorization);
    const { user } = await this.authService.getCurrentUser(token);
    return this.profileService.getProfile(user);
  }

  @Patch("me")
  async updateMyProfile(
    @Headers("authorization") authorization: string | undefined,
    @Body() body: Parameters<ProfileService["updateProfile"]>[1]
  ) {
    const token = extractBearerToken(authorization);
    const { user } = await this.authService.getCurrentUser(token);
    return this.profileService.updateProfile(user, body);
  }
}
