import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TestApp } from "../helpers/app.js";

let t: TestApp;

beforeEach(async () => {
  t = await TestApp.create();
});
afterEach(async () => {
  await t.close();
});

describe("요청 수 제한", () => {
  it("AP-18a: 주소 하나는 1분에 120번까지다. 상태 확인은 세지 않는다", async () => {
    for (let index = 0; index < 120; index += 1) {
      expect((await t.get("/scenarios")).status).toBe(200);
    }
    const blocked = await t.get("/scenarios");
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({
      code: "rate_limited",
      message: "요청이 너무 많습니다. 잠시 뒤 다시 시도해 주세요.",
    });
    expect((await t.get("/characters")).status).toBe(429);
    for (let index = 0; index < 5; index += 1) {
      expect((await t.get("/health")).status).toBe(200);
    }
  });

  it("AP-18a: 키 등록은 사용자 한 명이 한 시간에 10번까지다", async () => {
    t.llm.keyVerdict = "invalid";
    const register = () => t.send("put", "/credential", { apiKey: "sk-ant-0123456789abcdefghij" });
    for (let index = 0; index < 10; index += 1) expect((await register()).status).toBe(400);
    const blocked = await register();
    expect(blocked.status).toBe(429);
    expect(blocked.body).toMatchObject({ code: "rate_limited" });
    expect(t.llm.verified).toHaveLength(10);
    // 다른 경로는 막히지 않는다
    expect((await t.get("/credential")).status).toBe(200);

    t.clock.advance(60 * 60 * 1000);
    expect((await register()).status).toBe(400);
  });

  it("AP-18a: 세션 시작은 사용자 한 명이 한 시간에 20번까지다", async () => {
    const start = () => t.send("post", "/sessions", { characterId: "x", scenarioId: "y" });
    for (let index = 0; index < 20; index += 1) expect((await start()).status).toBe(404);
    expect((await start()).status).toBe(429);
  });

  it("AP-18a: 로그인 시작은 주소 하나가 1분에 10번까지다", async () => {
    for (let index = 0; index < 10; index += 1)
      expect((await t.get("/auth/kakao/start")).status).toBe(404);
    expect((await t.get("/auth/kakao/start")).status).toBe(429);
    expect((await t.get("/scenarios")).status).toBe(200);
  });
});
