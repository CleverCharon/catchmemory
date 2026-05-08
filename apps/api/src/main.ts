import "reflect-metadata";
import { loadAppEnv } from "./config/load-env";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { AppConfigService } from "./config/app-config.service";
import { AppModule } from "./app.module";

async function bootstrap() {
  loadAppEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(AppConfigService);

  app.useBodyParser("json", { limit: "20mb" });
  app.useBodyParser("urlencoded", { extended: true, limit: "20mb" });
  app.setGlobalPrefix("api");
  app.enableCors({
    origin: config.corsOrigins,
    credentials: true
  });

  const port = config.port;
  await app.listen(port);
  console.log(`CatchMemory API listening on ${port}`);
}

bootstrap();
