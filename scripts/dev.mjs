// 개발용으로 API 서버(3001)와 웹 서버(3000)를 함께 띄운다 (pnpm dev). 브라우저는 http://localhost:3000 만 본다.
// 뿌리의 .env가 있으면 읽는다. 없는 값은 로컬 개발에 맞는 기본값으로 채운다.
// Ctrl+C로 둘 다 내린다. shared, engine, api의 빌드가 먼저 되어 있어야 한다 (pnpm dev가 한다).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
if (existsSync(`${root}.env`)) process.loadEnvFile(`${root}.env`);

const apiPort = process.env.PORT ?? "3001";
const apiEnv = {
  ...process.env,
  NODE_ENV: process.env.NODE_ENV ?? "development",
  PORT: apiPort,
  DATABASE_URL: process.env.DATABASE_URL ?? "file:./data/dev.db",
  CONTENT_DIR: process.env.CONTENT_DIR ?? "../content",
  APP_ORIGIN: process.env.APP_ORIGIN ?? "http://localhost:3000",
  // 웹 서버를 거쳐 받는다
  TRUST_PROXY_HOPS: "1",
  DEV_FIXED_USER: process.env.DEV_FIXED_USER ?? "true",
};
const webEnv = {
  ...process.env,
  PORT: "3000",
  API_ORIGIN: process.env.API_ORIGIN ?? `http://localhost:${apiPort}`,
};

mkdirSync(`${root}api/data`, { recursive: true });
const migrate = spawnSync("pnpm", ["exec", "prisma", "migrate", "deploy"], {
  cwd: `${root}api`,
  env: apiEnv,
  stdio: "inherit",
});
if (migrate.status !== 0) process.exit(migrate.status ?? 1);

const children = [
  spawn("node", ["dist/main.js"], { cwd: `${root}api`, env: apiEnv, stdio: "inherit" }),
  spawn("pnpm", ["exec", "next", "dev", "--port", "3000"], {
    cwd: `${root}web`,
    env: webEnv,
    stdio: "inherit",
  }),
];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill("SIGTERM");
  process.exitCode = code;
}
for (const child of children) child.on("exit", (code) => stop(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0));
