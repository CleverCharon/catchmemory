import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Inject,
  Param,
  Patch,
  Post,
  Query
} from "@nestjs/common";
import { AuthService } from "../auth/auth.service";
import { extractBearerToken } from "../auth/bearer-token";
import { ImpersonationService } from "../impersonation/impersonation.service";
import { AdminService } from "./admin.service";

interface GuestSessionFilterQuery {
  startAt?: string;
  endAt?: string;
  status?: "ACTIVE" | "EXPIRED" | "REVOKED" | "ALL";
}

interface TableRowsQuery {
  startAt: string;
  endAt: string;
}

interface BulkDeleteBody {
  startAt: string;
  endAt: string;
}

interface RangeActionBody {
  startAt: string;
  endAt: string;
}

@Controller("admin")
export class AdminController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(AdminService) private readonly adminService: AdminService,
    @Inject(ImpersonationService)
    private readonly impersonationService: ImpersonationService
  ) {}

  @Get("overview")
  async getOverview(@Headers("authorization") authorization: string | undefined) {
    await this.requireAdmin(authorization);
    return this.adminService.getOverview();
  }

  @Get("users")
  async listUsers(
    @Headers("authorization") authorization: string | undefined,
    @Query("keyword") keyword?: string
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.listUsers(keyword);
  }

  @Get("users/:userId")
  async getUserDetail(
    @Headers("authorization") authorization: string | undefined,
    @Param("userId") userId: string
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.getUserDetail(userId);
  }

  @Delete("users/:userId")
  async deleteUser(
    @Headers("authorization") authorization: string | undefined,
    @Param("userId") userId: string
  ) {
    const adminUser = await this.requireAdmin(authorization);
    return this.adminService.deleteUserAccount(userId, adminUser.id);
  }

  @Post("impersonations/:userId")
  async createImpersonation(
    @Headers("authorization") authorization: string | undefined,
    @Param("userId") userId: string
  ) {
    const user = await this.requireAdmin(authorization);
    return this.impersonationService.createImpersonation(user, userId);
  }

  @Get("impersonations")
  async listImpersonations(
    @Headers("authorization") authorization: string | undefined,
    @Query("targetUserId") targetUserId?: string
  ) {
    await this.requireAdmin(authorization);
    return this.impersonationService.listLogs(targetUserId);
  }

  @Get("assets/summary")
  async getAssetSummary(@Headers("authorization") authorization: string | undefined) {
    await this.requireAdmin(authorization);
    return this.adminService.getAssetSummary();
  }

  @Get("assets")
  async listAssets(
    @Headers("authorization") authorization: string | undefined,
    @Query("startAt") startAt: string,
    @Query("endAt") endAt: string
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.listAssetsByRange(startAt, endAt);
  }

  @Delete("assets/:assetId")
  async deleteAsset(
    @Headers("authorization") authorization: string | undefined,
    @Param("assetId") assetId: string
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.deleteAsset(assetId);
  }

  @Post("assets/clear-bucket")
  async clearBucket(@Headers("authorization") authorization: string | undefined) {
    await this.requireAdmin(authorization);
    return this.adminService.clearAllAssets();
  }

  @Post("assets/clear-orphan-objects")
  async clearOrphanBucketObjects(
    @Headers("authorization") authorization: string | undefined
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.clearOrphanBucketObjects();
  }

  @Get("tables/meta")
  async getTableMeta(@Headers("authorization") authorization: string | undefined) {
    await this.requireAdmin(authorization);
    return this.adminService.getTableMeta();
  }

  @Get("tables/:tableName/rows")
  async listTableRows(
    @Headers("authorization") authorization: string | undefined,
    @Param("tableName") tableName: string,
    @Query() query: TableRowsQuery
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.listTableRows(tableName, query.startAt, query.endAt);
  }

  @Patch("tables/:tableName/rows/:rowId")
  async updateTableRow(
    @Headers("authorization") authorization: string | undefined,
    @Param("tableName") tableName: string,
    @Param("rowId") rowId: string,
    @Body() body: Record<string, unknown>
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.updateTableRow(tableName, rowId, body);
  }

  @Delete("tables/:tableName/rows/:rowId")
  async deleteTableRow(
    @Headers("authorization") authorization: string | undefined,
    @Param("tableName") tableName: string,
    @Param("rowId") rowId: string
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.deleteTableRow(tableName, rowId);
  }

  @Post("tables/:tableName/bulk-delete")
  async bulkDeleteTableRows(
    @Headers("authorization") authorization: string | undefined,
    @Param("tableName") tableName: string,
    @Body() body: BulkDeleteBody
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.bulkDeleteTableRows(tableName, body.startAt, body.endAt);
  }

  @Get("guest-sessions")
  async listGuestSessions(
    @Headers("authorization") authorization: string | undefined,
    @Query() query: GuestSessionFilterQuery
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.listGuestSessions(query);
  }

  @Post("guest-sessions/:sessionId/revoke")
  async revokeGuestSession(
    @Headers("authorization") authorization: string | undefined,
    @Param("sessionId") sessionId: string
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.revokeGuestSession(sessionId);
  }

  @Post("guest-sessions/revoke-all")
  async revokeGuestSessionsByRange(
    @Headers("authorization") authorization: string | undefined,
    @Body() body: RangeActionBody
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.revokeGuestSessionsByRange(body.startAt, body.endAt);
  }

  @Post("guest-sessions/delete-inactive")
  async deleteInactiveGuestSessionsByRange(
    @Headers("authorization") authorization: string | undefined,
    @Body() body: RangeActionBody
  ) {
    await this.requireAdmin(authorization);
    return this.adminService.deleteInactiveGuestSessionsByRange(body.startAt, body.endAt);
  }

  private async requireAdmin(authorization: string | undefined) {
    const token = extractBearerToken(authorization);
    const { user } = await this.authService.getCurrentUser(token);

    if (user.role !== "admin") {
      throw new ForbiddenException("当前账号不是管理员，无法访问后台。");
    }

    return user;
  }
}
