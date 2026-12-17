// 서버와 통합 테스트가 같은 방법으로 앱을 꾸민다.

import type { NestExpressApplication } from "@nestjs/platform-express";

import { ApiErrorFilter } from "./common/error.filter.js";
import type { AppConfig } from "./config/config.js";

/** 본문의 크기 (AP-18) */
export const BODY_LIMIT = "16kb";

export function configureApp(app: NestExpressApplication, config: AppConfig): void {
  app.setGlobalPrefix("api");
  app.useBodyParser("json", { limit: BODY_LIMIT });
  app.useGlobalFilters(new ApiErrorFilter());
  app.set("trust proxy", config.trustProxyHops);
  app.disable("x-powered-by");
  app.enableShutdownHooks();
}
