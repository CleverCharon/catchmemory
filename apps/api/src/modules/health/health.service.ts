import { Inject, Injectable } from "@nestjs/common";
import { AppConfigService } from "../../config/app-config.service";

@Injectable()
export class HealthService {
  constructor(@Inject(AppConfigService) private readonly config: AppConfigService) {}

  getHealth() {
    return {
      service: "catchmemory-api",
      status: "ok",
      nodeEnv: this.config.isProduction ? "production" : "development",
      ossBucket: this.config.oss.bucket,
      publicDomainsConfigured: this.config.domains
    };
  }
}
