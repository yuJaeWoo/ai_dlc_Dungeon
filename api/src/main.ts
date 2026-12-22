// 서버의 시작 (AP-21).
//
// 순서: 설정을 읽어 검사한다 → 데이터베이스를 연다 → 콘텐츠를 읽어 검사한다 → 요청을 받는다.
// 마이그레이션은 이 프로세스가 뜨기 전에 시작 명령이 적용한다 (package.json의 start).
// 어느 단계든 실패하면 이유를 알리고 시작하지 않는다. 비밀 값은 알림에 찍지 않는다.

import "reflect-metadata";

import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";

import { AppModule } from "./app.module.js";
import { configureApp } from "./app.setup.js";
import { APP_LOGGER, type AppLogger } from "./common/logger.js";
import { ConfigError, loadConfigFromProcess } from "./config/config.js";
import { ContentError } from "./content/content.store.js";

async function main(): Promise<void> {
  const config = loadConfigFromProcess();
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRoot(config),
    // NestJS가 옵션의 타입을 클래스로 선언해 두었다. 쓰는 방법은 객체 그대로다
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment
    { bodyParser: false, logger: ["error", "warn"] },
  );
  configureApp(app, config);
  await app.listen(config.port);
  app.get<AppLogger>(APP_LOGGER).info({ event: "started", port: config.port, env: config.env });
}

main().catch((error: unknown) => {
  // 설정과 콘텐츠의 오류는 무엇을 고쳐야 하는지가 메시지에 있다. 값은 들어 있지 않다
  const known = error instanceof ConfigError || error instanceof ContentError;
  const message = error instanceof Error ? error.message : "알 수 없는 오류";
  process.stderr.write(
    `서버를 시작하지 못했다${known ? "" : " (예상하지 못한 오류)"}: ${message}\n`,
  );
  process.exit(1);
});
