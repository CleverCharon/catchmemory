import { ServiceUnavailableException } from "@nestjs/common";

const DATABASE_TIMEOUT_CODES = new Set(["ETIMEDOUT", "ECONNREFUSED", "ENOTFOUND"]);

export function normalizeDatabaseError(error: unknown): never {
  const maybeError = error as NodeJS.ErrnoException | undefined;

  if (maybeError?.code && DATABASE_TIMEOUT_CODES.has(maybeError.code)) {
    throw new ServiceUnavailableException(
      "\u6570\u636e\u5e93\u8fde\u63a5\u5931\u8d25\uff1a\u8bf7\u786e\u8ba4 RDS \u516c\u7f51\u5730\u5740\u5df2\u5f00\u542f\uff0c\u5e76\u5c06\u672c\u673a\u516c\u7f51 IP \u52a0\u5165 RDS \u767d\u540d\u5355\u3002"
    );
  }

  if (maybeError?.code === "ER_BAD_FIELD_ERROR") {
    throw new ServiceUnavailableException(
      "\u6570\u636e\u5e93\u5b57\u6bb5\u7f3a\u5931\uff1a\u8bf7\u5148\u5728 DMS \u6267\u884c docs/dms-next-step-upgrade.sql\u3002"
    );
  }

  throw error;
}
