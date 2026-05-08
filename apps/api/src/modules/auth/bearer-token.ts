import { UnauthorizedException } from "@nestjs/common";

export function extractBearerToken(authorization?: string) {
  const [scheme, token] = (authorization ?? "").split(" ");

  if (scheme !== "Bearer" || !token) {
    throw new UnauthorizedException(
      "\u8bf7\u5148\u767b\u5f55\u540e\u518d\u7ee7\u7eed\u64cd\u4f5c\u3002"
    );
  }

  return token;
}
