// 브라우저 테스트 (WP-20 ~ 22). 실제 LLM을 부르지 않고 카카오 로그인을 하지 않는다:
// API 서버는 고정된 개발용 사용자와 대본을 따르는 가짜 LLM으로 뜬다.
// 웹 서버는 운영 빌드다. 먼저 pnpm build와 web의 next build가 되어 있어야 한다 (루트의 pnpm e2e).
import { defineConfig, devices } from "@playwright/test";

export const WEB_PORT = 3100;
export const API_PORT = 3101;
export const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  // 사용자 하나와 데이터베이스 하나를 함께 쓴다. 차례대로 돈다
  workers: 1,
  fullyParallel: false,
  forbidOnly: process.env.CI !== undefined,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/e2e-results.json" }]],
  outputDir: "test-results/artifacts",
  use: {
    baseURL: WEB_ORIGIN,
    trace: "retain-on-failure",
    locale: "ko-KR",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node e2e/start-api.mjs",
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { E2E_API_PORT: String(API_PORT), E2E_WEB_ORIGIN: WEB_ORIGIN },
    },
    {
      command: "node start.mjs",
      url: `${WEB_ORIGIN}/healthz`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { PORT: String(WEB_PORT), API_ORIGIN: `http://localhost:${API_PORT}` },
    },
  ],
});
