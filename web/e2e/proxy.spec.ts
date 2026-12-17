// 방문자의 주소가 API 서버에 바르게 닿는가 (WP-18, WEB-NFR-54).
// API 서버 대신 받은 헤더를 되돌려 주는 작은 서버를 세우고, 웹 서버를 하나 더 띄워 거기로 넘기게 한다.
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, type Server } from "node:http";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const ECHO_PORT = 3102;
const WEB_PORT = 3103;

let echo: Server;
let web: ChildProcess;

test.beforeAll(async () => {
  echo = createServer((request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end(
      JSON.stringify({
        url: request.url,
        forwardedFor: request.headers["x-forwarded-for"] ?? null,
      }),
    );
  });
  await new Promise<void>((resolve) => echo.listen(ECHO_PORT, "localhost", resolve));
  web = spawn("node", [fileURLToPath(new URL("../start.mjs", import.meta.url))], {
    env: { ...process.env, PORT: String(WEB_PORT), API_ORIGIN: `http://localhost:${ECHO_PORT}` },
    stdio: "ignore",
  });
  await expect(async () => {
    const response = await fetch(`http://localhost:${WEB_PORT}/healthz`);
    expect(response.ok).toBe(true);
  }).toPass({ timeout: 30_000 });
});

test.afterAll(async () => {
  web.kill("SIGTERM");
  await new Promise<void>((resolve) => {
    echo.close(() => {
      resolve();
    });
  });
});

test("WP-18: /api 요청은 경로와 물음표 뒤를 그대로 넘기고, 방문자가 꾸며 보낸 주소는 버린다", async ({
  request,
}) => {
  const response = await request.get(`http://localhost:${WEB_PORT}/api/echo?x=1`, {
    headers: { "X-Forwarded-For": "203.0.113.9" },
  });
  const body = (await response.json()) as { url: string; forwardedFor: string | null };
  expect(body.url).toBe("/api/echo?x=1");
  expect(body.forwardedFor).not.toBeNull();
  expect(body.forwardedFor).not.toContain("203.0.113.9");
  expect(body.forwardedFor).toMatch(/127\.0\.0\.1|::1/);
});
