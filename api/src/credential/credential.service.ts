import type { CredentialStatus } from "@aidlc-dungeon/shared";
import { Inject, Injectable } from "@nestjs/common";
import { z } from "zod";

import { ApiException } from "../common/api-exception.js";
import { CLOCK, type Clock } from "../common/clock.js";
import { APP_LOGGER, type AppLogger } from "../common/logger.js";
import { parseInput } from "../common/validate.js";
import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import { LLM_CLIENT, type LlmClient } from "../llm/llm-client.js";
import { CredentialRepository } from "../persistence/credential.repository.js";
import { KeyCipher, KeyCipherError } from "./key-cipher.js";

const registerSchema = z.strictObject({
  apiKey: z
    .string()
    .trim()
    .min(20)
    .max(300)
    .regex(/^[\x21-\x7e]+$/),
});

/** API 키 (A6, A-CRED). 풀린 키는 withKey의 콜백 안에서만 쓴다 (AP-17). */
@Injectable()
export class CredentialService {
  private readonly cipher: KeyCipher;

  constructor(
    @Inject(CredentialRepository) private readonly credentials: CredentialRepository,
    @Inject(LLM_CLIENT) private readonly llm: LlmClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_LOGGER) private readonly logger: AppLogger,
  ) {
    this.cipher = new KeyCipher(config.encryptionKey);
  }

  /** 쓸 키를 정한다 (A-CRED-1). 등록한 키가 먼저고, 없으면 허용된 환경 변수의 키다. */
  private async resolve(userId: string): Promise<string | null> {
    const stored = await this.credentials.find(userId);
    if (stored !== null) {
      try {
        return this.cipher.decrypt(stored.ciphertext, userId);
      } catch (error) {
        if (!(error instanceof KeyCipherError)) throw error;
        // 암호화 키가 바뀌었거나 행이 망가졌다. 값은 찍지 않는다
        this.logger.warn({ event: "credential_unreadable", userId }, error.message);
      }
    }
    return this.config.envApiKey;
  }

  /**
   * 키를 풀어 콜백에 넘긴다. 쓸 수 있는 키가 없으면 key_missing으로 거절한다.
   * 키는 돌려주지 않는다. 콜백이 끝나면 이 서비스에는 남지 않는다.
   */
  async withKey<T>(userId: string, use: (apiKey: string) => Promise<T>): Promise<T> {
    const apiKey = await this.resolve(userId);
    if (apiKey === null) throw new ApiException("key_missing");
    return use(apiKey);
  }

  async status(userId: string): Promise<CredentialStatus> {
    const stored = await this.credentials.find(userId);
    if (stored !== null) {
      return { registered: true, masked: `…${stored.last4}`, source: "user" };
    }
    return {
      registered: false,
      masked: null,
      source: this.config.envApiKey === null ? "none" : "environment",
    };
  }

  /** 키를 등록한다. 제공자가 거부한 키는 저장하지 않는다 (A-CRED-4). */
  async register(userId: string, body: unknown): Promise<CredentialStatus> {
    const { apiKey } = parseInput(registerSchema, body);
    if (!this.cipher.available) throw new ApiException("internal");
    const verdict = await this.llm.verifyKey(apiKey);
    if (verdict === "invalid") throw new ApiException("key_invalid");
    if (verdict === "unavailable") {
      throw new ApiException(
        "gm_unavailable",
        "키를 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
      );
    }
    await this.credentials.save(
      userId,
      { ciphertext: this.cipher.encrypt(apiKey, userId), last4: apiKey.slice(-4) },
      this.clock.now(),
    );
    return this.status(userId);
  }

  async remove(userId: string): Promise<CredentialStatus> {
    await this.credentials.delete(userId);
    return this.status(userId);
  }
}
