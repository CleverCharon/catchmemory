import { AppConfigService } from "../config/app-config.service";
import { DatabaseService } from "../database/database.service";
import { UploadService } from "../modules/uploads/upload.service";

async function main() {
  const config = new AppConfigService();
  const database = new DatabaseService(config);
  const uploadService = new UploadService(database, config);

  try {
    const result = await uploadService.clearOrphanBucketObjects();

    console.log(`Found ${result.objectKeys.length} orphan OSS objects.`);
    console.log(`Deleted ${result.deletedCount} objects.`);
    console.log(`Skipped ${result.missingCount} missing objects.`);

    if (result.objectKeys.length > 0) {
      console.log("Deleted object keys:");
      for (const objectKey of result.objectKeys) {
        console.log(objectKey);
      }
    }
  } finally {
    await database.onModuleDestroy();
  }
}

void main().catch((error) => {
  if (error instanceof Error) {
    console.error(error.stack ?? error.message);
  } else {
    console.error(error);
  }

  process.exitCode = 1;
});
