import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_ORIGIN_USER: z.string().url(),
  APP_ORIGIN_ADMIN: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(16),
  JWT_REFRESH_SECRET: z.string().min(16),
  JWT_GUEST_SECRET: z.string().min(16),
  DATABASE_URL: z.string().min(1),
  DATABASE_MIGRATION_URL: z.string().min(1).optional(),
  ALIYUN_REGION: z.string().min(1),
  ALIYUN_OSS_BUCKET: z.string().min(1),
  ALIYUN_OSS_ENDPOINT: z.string().url(),
  ALIYUN_OSS_PUBLIC_BASE_URL: z.string().url().optional().or(z.literal("")),
  ALIYUN_ACCESS_KEY_ID: z.string().min(1),
  ALIYUN_ACCESS_KEY_SECRET: z.string().min(1),
  ALIYUN_RAM_ROLE_ARN: z.string().optional(),
  ALIYUN_SMS_ENABLED: z.string().optional(),
  ALIYUN_SMS_ENDPOINT: z.string().url().optional(),
  ALIYUN_SMS_ACCESS_KEY_ID: z.string().optional(),
  ALIYUN_SMS_ACCESS_KEY_SECRET: z.string().optional(),
  ALIYUN_SMS_SIGN_NAME: z.string().optional(),
  ALIYUN_SMS_TEMPLATE_CODE: z.string().optional(),
  ALIYUN_SMS_SCHEME_NAME: z.string().optional(),
  ALIYUN_SMS_CODE_LENGTH: z.coerce.number().int().min(4).max(8).default(6),
  ALIYUN_SMS_VALID_TIME_SECONDS: z.coerce.number().int().positive().default(300),
  ALIYUN_SMS_INTERVAL_SECONDS: z.coerce.number().int().positive().default(60),
  ALIYUN_SMS_AUTO_RETRY: z.string().optional(),
  SMS_FIXED_CODE: z.string().optional(),
  SMS_FIXED_CODE_ALWAYS_VALID: z.string().optional(),
  APP_PUBLIC_DOMAIN_USER: z.string().url().optional(),
  APP_PUBLIC_DOMAIN_ADMIN: z.string().url().optional(),
  APP_PUBLIC_DOMAIN_API: z.string().url().optional(),
  APP_PUBLIC_DOMAIN_IMG: z.string().url().optional(),
  APP_ASSET_URL_MODE: z.enum(["signed", "public"]).optional(),
  ECS_PUBLIC_IP: z.string().optional()
});

export type AppEnv = z.infer<typeof envSchema>;

export function parseAppEnv(rawEnv: NodeJS.ProcessEnv): AppEnv {
  return envSchema.parse(rawEnv);
}
