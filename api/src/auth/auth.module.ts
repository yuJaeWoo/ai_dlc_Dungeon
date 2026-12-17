import { Module } from "@nestjs/common";

import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { HttpKakaoClient, KAKAO_CLIENT } from "./kakao.client.js";

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    {
      provide: KAKAO_CLIENT,
      useFactory: (config: AppConfig) =>
        config.kakao === null ? null : new HttpKakaoClient(config.kakao),
      inject: [APP_CONFIG],
    },
  ],
})
export class AuthModule {}
