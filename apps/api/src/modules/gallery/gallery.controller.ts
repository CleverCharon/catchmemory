import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  UnauthorizedException
} from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import { extractBearerToken } from "../auth/bearer-token";
import { GuestService } from "../guest/guest.service";
import { GalleryService } from "./gallery.service";

interface UploadGalleryImageBody {
  dataUrl: string;
  fileName?: string;
  mimeType?: string;
}

@Controller("gallery")
export class GalleryController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(GuestService) private readonly guestService: GuestService,
    @Inject(GalleryService) private readonly galleryService: GalleryService
  ) {}

  @Get("projects/:projectId")
  async listGallery(
    @Headers("authorization") authorization: string | undefined,
    @Param("projectId") projectId: string
  ) {
    const viewer = await this.resolveViewer(authorization, projectId);

    if (viewer.type === "OWNER") {
      return this.galleryService.listOwnerGallery(viewer.user.id, projectId);
    }

    return this.galleryService.listGuestGallery(projectId, viewer.token);
  }

  @Post("projects/:projectId/upload")
  async uploadGalleryImage(
    @Headers("authorization") authorization: string | undefined,
    @Param("projectId") projectId: string,
    @Body() body: UploadGalleryImageBody
  ) {
    const viewer = await this.resolveViewer(authorization, projectId);

    if (viewer.type === "OWNER") {
      return this.galleryService.uploadOwnerGalleryImage(viewer.user, projectId, body);
    }

    return this.galleryService.uploadGuestGalleryImage(viewer.token, projectId, body);
  }

  @Delete("items/:itemId")
  async deleteGalleryItem(
    @Headers("authorization") authorization: string | undefined,
    @Param("itemId") itemId: string
  ) {
    const token = extractBearerToken(authorization);
    let ownerResolved = false;

    try {
      const { user } = await this.authService.getCurrentUser(token);
      ownerResolved = true;
      return this.galleryService.deleteOwnerGalleryItem(user.id, itemId);
    } catch (error) {
      if (ownerResolved) {
        throw error;
      }
    }

    try {
      return this.galleryService.deleteGuestGalleryItem(token, itemId);
    } catch {}

    throw new UnauthorizedException("\u8bf7\u5148\u4ee5\u5408\u6cd5\u8eab\u4efd\u8bbf\u95ee\u8fd9\u4e2a\u7ea2\u8c46\u56fe\u96c6\u3002");
  }

  private async resolveViewer(authorization: string | undefined, projectId: string) {
    const token = extractBearerToken(authorization);
    let ownerResolved = false;

    try {
      const { user } = await this.authService.getCurrentUser(token);
      ownerResolved = true;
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
      await this.guestService.getGuestSessionFromToken(token, projectId);
      return {
        type: "GUEST" as const,
        token
      };
    } catch {}

    throw new UnauthorizedException("\u8bf7\u5148\u4ee5\u5408\u6cd5\u8eab\u4efd\u8bbf\u95ee\u8fd9\u4e2a\u7ea2\u8c46\u56fe\u96c6\u3002");
  }
}
