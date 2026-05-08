import {
  Body,
  Controller,
  Delete,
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
import { ProjectsService } from "./projects.service";

interface CreateProjectBody {
  friendName: string;
  friendGender?: string;
  ownerMessage?: string;
  coverAssetId?: string | null;
  sortOrder?: number;
}

interface UpdateProjectBody {
  friendName?: string;
  friendGender?: string;
  ownerMessage?: string;
  coverAssetId?: string | null;
  sortOrder?: number;
}

@Controller("projects")
export class ProjectsController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(ProjectsService) private readonly projectsService: ProjectsService
  ) {}

  @Get()
  async listProjects(
    @Headers("authorization") authorization: string | undefined,
    @Query("keyword") keyword?: string,
    @Query("sort") sort?: "updated" | "created" | "name" | "manual"
  ) {
    const user = await this.getUser(authorization);
    return this.projectsService.listProjects(user, keyword, sort);
  }

  @Post()
  async createProject(
    @Headers("authorization") authorization: string | undefined,
    @Body() body: CreateProjectBody
  ) {
    const user = await this.getUser(authorization);
    return this.projectsService.createProject(user, body);
  }

  @Get(":projectId")
  async getProject(
    @Headers("authorization") authorization: string | undefined,
    @Param("projectId") projectId: string
  ) {
    const user = await this.getUser(authorization);
    return this.projectsService.getProject(user, projectId);
  }

  @Patch(":projectId")
  async updateProject(
    @Headers("authorization") authorization: string | undefined,
    @Param("projectId") projectId: string,
    @Body() body: UpdateProjectBody
  ) {
    const user = await this.getUser(authorization);
    return this.projectsService.updateProject(user, projectId, body);
  }

  @Delete(":projectId")
  async deleteProject(
    @Headers("authorization") authorization: string | undefined,
    @Param("projectId") projectId: string
  ) {
    const user = await this.getUser(authorization);
    return this.projectsService.deleteProject(user, projectId);
  }

  private async getUser(authorization: string | undefined) {
    const token = extractBearerToken(authorization);
    const { user } = await this.authService.getCurrentUser(token);
    return user;
  }
}
