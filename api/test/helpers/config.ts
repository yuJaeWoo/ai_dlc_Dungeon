import { loadConfig, type AppConfig } from "../../src/config/config.js";
import { CONTENT_DIR } from "./content.js";

/** 테스트용 암호화 키. 고정된 값이다 */
export const TEST_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

export function testConfig(overrides: Record<string, string> = {}): AppConfig {
  return loadConfig({
    NODE_ENV: "test",
    DATABASE_URL: "file::memory:",
    CONTENT_DIR,
    APP_ORIGIN: "http://localhost:5173",
    CREDENTIAL_ENCRYPTION_KEY: TEST_ENCRYPTION_KEY,
    ...overrides,
  });
}
