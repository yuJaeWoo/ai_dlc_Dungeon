import { describe, expect, it } from "vitest";

import { ConfigError, loadConfig } from "../../src/config/config.js";
import { TEST_ENCRYPTION_KEY } from "../helpers/config.js";

const PRODUCTION = {
  NODE_ENV: "production",
  APP_ORIGIN: "https://dungeon.example.com",
  CREDENTIAL_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
  KAKAO_CLIENT_ID: "kakao-id",
  KAKAO_CLIENT_SECRET: "kakao-secret",
};

function problems(env: Record<string, string>): string {
  try {
    loadConfig(env);
    return "";
  } catch (error) {
    if (error instanceof ConfigError) return error.message;
    throw error;
  }
}

describe("설정", () => {
  it("AP-21: 값이 없으면 개발용 기본값으로 읽는다", () => {
    const config = loadConfig({});
    expect(config).toMatchObject({
      env: "development",
      port: 3000,
      appOrigin: "http://localhost:3000",
      encryptionKey: null,
      kakao: null,
      devFixedUser: false,
      envApiKey: null,
      llm: {
        adjudicatorModel: "claude-opus-5-5",
        narratorModel: "claude-sonnet-5-5",
        timeoutMs: 90_000,
      },
    });
    expect(config.cookie).toMatchObject({ name: "aidlc_session", secure: false });
  });

  it("AP-21: 읽은 설정은 얼어 있다", () => {
    const config = loadConfig({});
    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.llm)).toBe(true);
    expect(Object.isFrozen(config.cookie)).toBe(true);
  });

  it("AP-21: 운영 환경의 설정을 읽는다", () => {
    const config = loadConfig(PRODUCTION);
    expect(config.cookie.secure).toBe(true);
    expect(config.encryptionKey).toHaveLength(32);
    expect(config.kakao).toEqual({ clientId: "kakao-id", clientSecret: "kakao-secret" });
  });

  it("WP-21: 운영 환경에서는 가짜 LLM을 켤 수 없다", () => {
    expect(problems({ ...PRODUCTION, DEV_FAKE_LLM: "true" })).toContain("DEV_FAKE_LLM");
  });

  it("WP-21: 가짜 LLM은 켰을 때만 설정에 들어간다", () => {
    expect(loadConfig({}).fakeLlm).toBeNull();
    expect(loadConfig({ DEV_FAKE_LLM: "true" }).fakeLlm).toEqual({ chunkDelayMs: 150 });
    expect(loadConfig({ DEV_FAKE_LLM: "true", DEV_FAKE_LLM_DELAY_MS: "0" }).fakeLlm).toEqual({
      chunkDelayMs: 0,
    });
  });

  it("A-AUTH-5: 운영 환경에서는 개발용 고정 사용자를 켤 수 없다", () => {
    expect(problems({ ...PRODUCTION, DEV_FIXED_USER: "true" })).toContain("DEV_FIXED_USER");
  });

  it("A-CRED-2: 운영 환경에서는 환경 변수의 키를 켤 수 없다", () => {
    expect(problems({ ...PRODUCTION, DEV_ENV_API_KEY: "true", ANTHROPIC_API_KEY: "k" })).toContain(
      "DEV_ENV_API_KEY",
    );
  });

  it("A-CRED-2: 켜지 않았으면 환경에 키가 있어도 읽지 않는다", () => {
    expect(loadConfig({ ANTHROPIC_API_KEY: "sk-env" }).envApiKey).toBeNull();
    expect(loadConfig({ ANTHROPIC_API_KEY: "sk-env", DEV_ENV_API_KEY: "true" }).envApiKey).toBe(
      "sk-env",
    );
    expect(problems({ DEV_ENV_API_KEY: "true" })).toContain("ANTHROPIC_API_KEY");
  });

  it("AP-21: 운영 환경에서는 암호화 키, 카카오의 값, https 출처가 있어야 한다", () => {
    const message = problems({ NODE_ENV: "production", APP_ORIGIN: "http://dungeon.example.com" });
    expect(message).toContain("CREDENTIAL_ENCRYPTION_KEY");
    expect(message).toContain("KAKAO_CLIENT_ID");
    expect(message).toContain("APP_ORIGIN");
  });

  it("AP-15: 암호화 키는 32바이트여야 한다", () => {
    expect(problems({ CREDENTIAL_ENCRYPTION_KEY: Buffer.alloc(16).toString("base64") })).toContain(
      "32바이트",
    );
  });

  it("AP-21: 틀린 곳을 알릴 때 값을 찍지 않는다", () => {
    const message = problems({
      ...PRODUCTION,
      CREDENTIAL_ENCRYPTION_KEY: "SENTINEL-SECRET-VALUE",
      KAKAO_CLIENT_SECRET: "SENTINEL-KAKAO",
      PORT: "SENTINEL-PORT",
      DEV_FIXED_USER: "true",
    });
    expect(message).not.toBe("");
    expect(message).not.toContain("SENTINEL");
  });

  it("AP-21: 모양이 틀린 값은 이름으로 알린다", () => {
    expect(problems({ PORT: "abc" })).toContain("PORT");
    expect(problems({ APP_ORIGIN: "not a url" })).toContain("APP_ORIGIN");
    expect(problems({ KAKAO_CLIENT_ID: "only-id" })).toContain("둘 다");
  });

  it("AP-21: 테스트 환경에서는 로그를 끈다", () => {
    expect(loadConfig({ NODE_ENV: "test" }).logLevel).toBe("silent");
  });
});
