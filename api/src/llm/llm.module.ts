import { Global, Module } from "@nestjs/common";

import { APP_LOGGER, type AppLogger } from "../common/logger.js";
import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import { AnthropicLlmClient } from "./anthropic-llm-client.js";
import { LLM_CLIENT, type LlmClient } from "./llm-client.js";
import { ScriptedLlmClient } from "./scripted-llm-client.js";

/** 설정에 따라 LLM의 구현을 고른다. 가짜를 쓰면 시작할 때 경고를 남긴다 (WP-21). */
export function createLlmClient(config: AppConfig, logger: AppLogger): LlmClient {
  if (config.fakeLlm !== null) {
    logger.warn(
      { event: "fake_llm_enabled" },
      "DEV_FAKE_LLM이 켜져 있다. 실제 LLM을 부르지 않고 정해 둔 대본으로 답한다.",
    );
    return new ScriptedLlmClient(config.fakeLlm.chunkDelayMs);
  }
  return new AnthropicLlmClient(config);
}

@Global()
@Module({
  providers: [
    {
      provide: LLM_CLIENT,
      useFactory: createLlmClient,
      inject: [APP_CONFIG, APP_LOGGER],
    },
  ],
  exports: [LLM_CLIENT],
})
export class LlmModule {}
