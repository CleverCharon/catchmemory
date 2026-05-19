import { config as loadDotenv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

let loaded = false;

export function loadAppEnv() {
  if (loaded) {
    return;
  }

  loaded = true;

  const candidatePaths = [
    "/etc/catchmemory/api.env",
    resolve(process.cwd(), "../../.env"),
    resolve(process.cwd(), "../.env"),
    resolve(process.cwd(), ".env")
  ];

  for (const envPath of Array.from(new Set(candidatePaths))) {
    if (existsSync(envPath)) {
      loadDotenv({ path: envPath, override: false });
    }
  }
}
