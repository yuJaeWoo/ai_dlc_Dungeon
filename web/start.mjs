// 운영 빌드(standalone)의 웹 서버를 띄운다 (pnpm --filter @aidlc-dungeon/web start, 브라우저 테스트).
// Docker 이미지와 같은 방법이다: 정적 파일을 곁에 두고, 방문자가 보낸 X-Forwarded-For를 버리는
// 보호 장치와 함께 실행한다 (WP-18). 포트는 PORT(기본 3000), API 서버는 API_ORIGIN이다.
import { spawn } from "node:child_process";
import { cpSync, existsSync } from "node:fs";

const webDir = new URL("./", import.meta.url).pathname;
const standalone = `${webDir}.next/standalone/web`;
if (!existsSync(`${standalone}/server.js`)) {
  console.error("운영 빌드가 없다. 먼저 pnpm build:web 을 실행할 것.");
  process.exit(1);
}
// standalone에는 정적 파일이 들어 있지 않다. Dockerfile도 같은 일을 한다
cpSync(`${webDir}.next/static`, `${standalone}/.next/static`, { recursive: true });

const server = spawn("node", ["--import", `${webDir}forwarded-guard.mjs`, "server.js"], {
  cwd: standalone,
  env: { ...process.env, NODE_ENV: "production", HOSTNAME: "localhost" },
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.kill(signal);
  });
}
server.on("exit", (code) => {
  process.exit(code ?? 0);
});
