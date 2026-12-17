import { Module, type DynamicModule } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";

import { AuthModule } from "./auth/auth.module.js";
import { OriginGuard } from "./auth/origin.guard.js";
import { AddressThrottlerGuard, UserRateLimitGuard } from "./auth/rate-limit.guard.js";
import { SessionGuard } from "./auth/session.guard.js";
import { CharacterModule } from "./character/character.module.js";
import { CommonModule } from "./common/common.module.js";
import { ConfigModule } from "./config/config.module.js";
import type { AppConfig } from "./config/config.js";
import { ContentModule } from "./content/content.module.js";
import { CredentialModule } from "./credential/credential.module.js";
import { HealthController } from "./health/health.controller.js";
import { LlmModule } from "./llm/llm.module.js";
import { PersistenceModule } from "./persistence/persistence.module.js";
import { SessionModule } from "./session/session.module.js";

/** 주소 하나가 1분에 보낼 수 있는 요청의 수. 상태 확인은 뺀다 */
export const ADDRESS_LIMIT = { ttl: 60_000, limit: 120 };

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(config),
        CommonModule,
        PersistenceModule,
        ContentModule,
        LlmModule,
        ThrottlerModule.forRoot({ throttlers: [{ name: "default", ...ADDRESS_LIMIT }] }),
        AuthModule,
        CredentialModule,
        CharacterModule,
        SessionModule,
      ],
      controllers: [HealthController],
      providers: [
        UserRateLimitGuard,
        // 차례대로 건다: 주소별 요청 수 → 출처 → 로그인
        { provide: APP_GUARD, useClass: AddressThrottlerGuard },
        { provide: APP_GUARD, useClass: OriginGuard },
        { provide: APP_GUARD, useClass: SessionGuard },
      ],
    };
  }
}
