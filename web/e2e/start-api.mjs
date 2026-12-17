// 브라우저 테스트용 API 서버를 띄운다. 임시 폴더의 SQLite 파일을 쓰고, 끝나면 지운다.
// 고정된 개발용 사용자와 가짜 LLM으로 뜬다. 실제 LLM과 카카오를 부르지 않는다.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const apiDir = new URL("../../api/", import.meta.url).pathname;
const dataDir = mkdtempSync(join(tmpdir(), "aidlc-e2e-"));
const env = {
  ...process.env,
  NODE_ENV: "development",
  PORT: process.env.E2E_API_PORT ?? "3101",
  LOG_LEVEL: "warn",
  DATABASE_URL: `file:${join(dataDir, "e2e.db")}`,
  CONTENT_DIR: "../content",
  APP_ORIGIN: process.env.E2E_WEB_ORIGIN ?? "http://localhost:3100",
  // 웹 서버를 거쳐 받는다
  TRUST_PROXY_HOPS: "1",
  // 테스트마다 새로 만드는 값. 임시 데이터베이스와 함께 버려진다
  CREDENTIAL_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  KAKAO_CLIENT_ID: "",
  KAKAO_CLIENT_SECRET: "",
  DEV_FIXED_USER: "true",
  DEV_ENV_API_KEY: "false",
  ANTHROPIC_API_KEY: "",
  DEV_FAKE_LLM: "true",
  DEV_FAKE_LLM_DELAY_MS: process.env.DEV_FAKE_LLM_DELAY_MS ?? "250",
};

const cleanup = () => {
  rmSync(dataDir, { recursive: true, force: true });
};

const migrate = spawnSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
  cwd: apiDir,
  env,
  stdio: "inherit",
});
if (migrate.status !== 0) {
  cleanup();
  process.exit(migrate.status ?? 1);
}

const server = spawn("node", ["dist/main.js"], { cwd: apiDir, env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.kill(signal);
  });
}
server.on("exit", (code) => {
  cleanup();
  process.exit(code ?? 0);
});
