import { Body, Controller, Headers, Inject, Post } from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import { extractBearerToken } from "../auth/bearer-token";
import { UploadService } from "./upload.service";

interface UploadImageBody {
  dataUrl: string;
  fileName?: string;
  mimeType?: string;
  usage?: "AVATAR" | "PROJECT_COVER" | "PROJECT_ATTACHMENT";
}

@Controller("uploads")
export class UploadsController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(UploadService) private readonly uploadService: UploadService
  ) {}

  @Post("image")
  async uploadImage(
    @Headers("authorization") authorization: string | undefined,
    @Body() body: UploadImageBody
  ) {
    const token = extractBearerToken(authorization);
    const { user } = await this.authService.getCurrentUser(token);
    return this.uploadService.uploadImage(body, user.id);
  }
}
