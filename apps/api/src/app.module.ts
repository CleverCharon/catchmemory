import { Module } from "@nestjs/common";
import { AppConfigModule } from "./config/app-config.module";
import { DatabaseService } from "./database/database.service";
import { AdminController } from "./modules/admin/admin.controller";
import { AdminService } from "./modules/admin/admin.service";
import { AuthController } from "./modules/auth/auth.controller";
import { AuthService } from "./modules/auth/auth.service";
import { SmsVerificationService } from "./modules/auth/sms-verification.service";
import { GalleryController } from "./modules/gallery/gallery.controller";
import { GalleryService } from "./modules/gallery/gallery.service";
import { GuestController } from "./modules/guest/guest.controller";
import { GuestService } from "./modules/guest/guest.service";
import { HealthController } from "./modules/health/health.controller";
import { HealthService } from "./modules/health/health.service";
import { InvitesController } from "./modules/invites/invites.controller";
import { InvitesService } from "./modules/invites/invites.service";
import { ImpersonationService } from "./modules/impersonation/impersonation.service";
import { MessagesController } from "./modules/messages/messages.controller";
import { MessagesService } from "./modules/messages/messages.service";
import { ProfileController } from "./modules/profile/profile.controller";
import { ProfileService } from "./modules/profile/profile.service";
import { ProjectsController } from "./modules/projects/projects.controller";
import { ProjectsService } from "./modules/projects/projects.service";
import { UploadsController } from "./modules/uploads/uploads.controller";
import { UploadService } from "./modules/uploads/upload.service";

@Module({
  imports: [AppConfigModule],
  controllers: [
    HealthController,
    AuthController,
    AdminController,
    ProfileController,
    ProjectsController,
    UploadsController,
    GalleryController,
    InvitesController,
    GuestController,
    MessagesController
  ],
  providers: [
    DatabaseService,
    HealthService,
    AuthService,
    SmsVerificationService,
    AdminService,
    ProfileService,
    ProjectsService,
    UploadService,
    GalleryService,
    InvitesService,
    ImpersonationService,
    GuestService,
    MessagesService
  ]
})
export class AppModule {}
