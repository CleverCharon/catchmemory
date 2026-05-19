import { Injectable } from "@nestjs/common";
import { AppEnv, parseAppEnv } from "./app-env";
import { loadAppEnv } from "./load-env";

@Injectable()
export class AppConfigService {
  private readonly env: AppEnv;

  constructor() {
    loadAppEnv();
    this.env = parseAppEnv(process.env);
  }

  get port() {
    return this.env.PORT;
  }

  get isProduction() {
    return this.env.NODE_ENV === "production";
  }

  get corsOrigins() {
    return [this.env.APP_ORIGIN_USER, this.env.APP_ORIGIN_ADMIN];
  }

  get databaseUrl() {
    return this.env.DATABASE_URL;
  }

  get databaseMigrationUrl() {
    return this.env.DATABASE_MIGRATION_URL ?? this.env.DATABASE_URL;
  }

  get accessTokenSecret() {
    return this.env.JWT_ACCESS_SECRET;
  }

  get guestTokenSecret() {
    return this.env.JWT_GUEST_SECRET;
  }

  get appOriginUser() {
    return this.env.APP_ORIGIN_USER;
  }

  get oss() {
    return {
      region: this.env.ALIYUN_REGION,
      bucket: this.env.ALIYUN_OSS_BUCKET,
      endpoint: this.env.ALIYUN_OSS_ENDPOINT,
      publicEndpoint: this.toPublicOssEndpoint(this.env.ALIYUN_OSS_ENDPOINT),
      publicBaseUrl: this.env.ALIYUN_OSS_PUBLIC_BASE_URL || null
    };
  }

  get ossAccess() {
    return {
      accessKeyId: this.env.ALIYUN_ACCESS_KEY_ID,
      accessKeySecret: this.env.ALIYUN_ACCESS_KEY_SECRET
    };
  }

  get sms() {
    const enabled = this.env.ALIYUN_SMS_ENABLED === "true";
    const autoRetry = this.env.ALIYUN_SMS_AUTO_RETRY === "true";
    const fixedCodeAlwaysValid =
      this.env.SMS_FIXED_CODE_ALWAYS_VALID === undefined
        ? true
        : this.env.SMS_FIXED_CODE_ALWAYS_VALID === "true";

    return {
      enabled,
      endpoint: this.env.ALIYUN_SMS_ENDPOINT || "https://dypnsapi.aliyuncs.com",
      accessKeyId: this.env.ALIYUN_SMS_ACCESS_KEY_ID?.trim() || "",
      accessKeySecret: this.env.ALIYUN_SMS_ACCESS_KEY_SECRET?.trim() || "",
      signName: this.env.ALIYUN_SMS_SIGN_NAME?.trim() || "",
      templateCode: this.env.ALIYUN_SMS_TEMPLATE_CODE?.trim() || "",
      schemeName: this.env.ALIYUN_SMS_SCHEME_NAME?.trim() || "",
      codeLength: this.env.ALIYUN_SMS_CODE_LENGTH,
      validTimeSeconds: this.env.ALIYUN_SMS_VALID_TIME_SECONDS,
      intervalSeconds: this.env.ALIYUN_SMS_INTERVAL_SECONDS,
      autoRetry,
      fixedCode: this.env.SMS_FIXED_CODE?.trim() || "6666",
      fixedCodeAlwaysValid
    };
  }

  get assetUrlMode() {
    return this.env.APP_ASSET_URL_MODE ?? "signed";
  }

  buildAssetUrl(objectKey: string) {
    const publicBaseUrl = this.env.APP_PUBLIC_DOMAIN_IMG || this.env.ALIYUN_OSS_PUBLIC_BASE_URL;
    if (publicBaseUrl) {
      return `${publicBaseUrl.replace(/\/$/, "")}/${objectKey.replace(/^\/+/, "")}`;
    }

    const endpointHost = this.oss.publicEndpoint.replace(/^https?:\/\//, "");
    return `https://${this.env.ALIYUN_OSS_BUCKET}.${endpointHost}/${objectKey.replace(/^\/+/, "")}`;
  }

  get domains() {
    return {
      user: this.env.APP_PUBLIC_DOMAIN_USER ?? null,
      admin: this.env.APP_PUBLIC_DOMAIN_ADMIN ?? null,
      api: this.env.APP_PUBLIC_DOMAIN_API ?? null,
      img: this.env.APP_PUBLIC_DOMAIN_IMG ?? null
    };
  }

  private toPublicOssEndpoint(endpoint: string) {
    const url = new URL(endpoint);
    url.hostname = url.hostname.replace(/-internal(?=\.)/, "");
    return url.toString().replace(/\/$/, "");
  }
}
