import type { CredentialStatus } from "@aidlc-dungeon/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TestApp } from "../helpers/app.js";
import { output } from "../helpers/gm.js";

const KEY = "sk-ant-SENTINELKEY-0123456789abcdefghijab12";
let t: TestApp;

beforeEach(async () => {
  t = await TestApp.create({ env: { DEV_ENV_API_KEY: "false" } });
});
afterEach(async () => {
  await t.close();
});

const register = (apiKey: unknown) => t.send("put", "/credential", { apiKey });

describe("API 키", () => {
  it("A-CRED-3, A-CRED-4: 제공자에게 확인한 키만 저장하고, 가린 형태만 돌려준다", async () => {
    expect((await t.get("/credential")).body).toEqual({
      registered: false,
      masked: null,
      source: "none",
    });

    const response = await register(`  ${KEY}  `);
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ registered: true, masked: "…ab12", source: "user" });
    expect(t.llm.verified).toEqual([KEY]);
    expect((await t.get("/credential")).body).toEqual(response.body);

    // 저장된 것은 암호문과 끝 네 자리뿐이다
    const row = await t.prisma.credential.findFirstOrThrow();
    expect(row.last4).toBe("ab12");
    expect(JSON.stringify(row)).not.toContain("SENTINELKEY");
    expect(Buffer.from(row.ciphertext, "base64")[0]).toBe(1);
  });

  it("A-CRED-4: 거부된 키와 확인하지 못한 키는 저장하지 않는다", async () => {
    t.llm.keyVerdict = "invalid";
    const invalid = await register(KEY);
    expect(invalid.status).toBe(400);
    expect(invalid.body).toMatchObject({ code: "key_invalid" });
    t.llm.keyVerdict = "unavailable";
    const unavailable = await register(KEY);
    expect(unavailable.status).toBe(503);
    expect(unavailable.body).toMatchObject({ code: "gm_unavailable" });
    expect(await t.prisma.credential.count()).toBe(0);

    for (const bad of [
      "short",
      "",
      5,
      null,
      `sk-ant-${"a".repeat(400)}`,
      "sk-ant-with space-0123456789abcdef",
      "sk-ant-줄\n바꿈-0123456789abcdefgh",
    ]) {
      const response = await register(bad);
      expect(response.status, String(bad).slice(0, 20)).toBe(400);
      expect(response.body).toMatchObject({ code: "invalid_input" });
    }
    expect((await t.send("put", "/credential", { apiKey: KEY, extra: 1 })).status).toBe(400);
    expect(t.llm.verified).toHaveLength(2);
  });

  it("A-CRED-1: 턴과 세션 시작은 등록한 키를 쓰고, 없으면 key_missing이다", async () => {
    const character = await t.createCharacter();
    const missing = await t.send("post", "/sessions", {
      characterId: character.id,
      scenarioId: "abandoned_mill",
    });
    expect(missing.status).toBe(409);
    expect(missing.body).toMatchObject({ code: "key_missing" });
    expect(t.llm.calls).toHaveLength(0);

    await register(KEY);
    const session = await t.startSession(character.id);
    t.llm.rule(output()).say("문이 열린다.");
    await t.act(session.summary.id, "문을 연다");
    expect(t.llm.calls.map((call) => call.apiKey)).toEqual([KEY, KEY, KEY]);

    // A-CRED-5: 지우면 곧바로 쓰이지 않는다
    const removed = await t.send("delete", "/credential");
    expect(removed.body).toEqual({ registered: false, masked: null, source: "none" });
    const turn = await t.act(session.summary.id, "둘러본다");
    expect(turn.events.at(-1)).toEqual({
      type: "turn_failed",
      reason: "key_missing",
      retry: "fix_key",
    });
    expect(t.llm.calls).toHaveLength(3);
    expect(await t.prisma.turn.count()).toBe(1);
    expect((await t.prisma.session.findFirstOrThrow()).lockToken).toBeNull();
  });

  it("A-CRED-1: 서술을 다시 받을 때도 키가 없으면 key_missing이다", async () => {
    await register(KEY);
    const session = await t.startSession((await t.createCharacter()).id);
    t.llm.rule(output()).say({ failure: "key_invalid" });
    const turn = await t.act(session.summary.id, "문을 연다");
    expect(turn.events.at(-1)).toEqual({
      type: "turn_failed",
      reason: "key_invalid",
      retry: "fix_key",
    });
    const turnId = turn.events[0]?.type === "turn_started" ? turn.events[0].turnId : "";

    await t.send("delete", "/credential");
    const resumed = await t.turn(`/sessions/${session.summary.id}/turns/${turnId}/narration`);
    expect(resumed.events.at(-1)).toEqual({
      type: "turn_failed",
      reason: "key_missing",
      retry: "fix_key",
    });
  });

  it("A-CRED-6: 키는 응답, 턴 기록, 로그 어디에도 들어가지 않는다", async () => {
    const bodies: string[] = [];
    const keep = (response: { text: string }): void => void bodies.push(response.text);
    keep(await register(KEY));
    keep(await t.get("/credential"));
    const character = await t.createCharacter();
    const session = await t.startSession(character.id);
    t.llm.rule({ failure: "key_invalid" });
    await t.act(session.summary.id, "문을 연다");
    t.llm.rule(output()).say("문이 열린다.");
    await t.act(session.summary.id, "문을 연다");
    keep(await t.get(`/sessions/${session.summary.id}`));
    keep(await t.get("/me"));

    expect(bodies.join("")).not.toContain("SENTINELKEY");
    expect(t.logText).not.toContain("SENTINELKEY");
    expect(t.logs.length).toBeGreaterThan(0);
    const rows = JSON.stringify([
      await t.prisma.turn.findMany(),
      await t.prisma.session.findMany(),
      await t.prisma.credential.findMany(),
    ]);
    expect(rows).not.toContain("SENTINELKEY");
  });

  it("AP-15: 풀 수 없는 키는 없는 것으로 다루고, 값을 남기지 않고 알린다", async () => {
    await register(KEY);
    const row = await t.prisma.credential.findFirstOrThrow();
    // 다른 사용자의 행으로 옮겨진 암호문처럼, 인증 데이터가 맞지 않게 만든다
    const raw = Buffer.from(row.ciphertext, "base64");
    raw[raw.length - 1] = (raw[raw.length - 1] ?? 0) ^ 1;
    await t.prisma.credential.update({
      where: { userId: row.userId },
      data: { ciphertext: raw.toString("base64") },
    });

    const character = await t.createCharacter();
    const response = await t.send("post", "/sessions", {
      characterId: character.id,
      scenarioId: "abandoned_mill",
    });
    expect(response.body).toMatchObject({ code: "key_missing" });
    expect(t.logLines("credential_unreadable")).toHaveLength(1);
    // 등록 여부는 행이 있는지로 답한다. 다시 등록하면 된다
    expect(((await t.get("/credential")).body as CredentialStatus).registered).toBe(true);
    await register(KEY);
    expect((await t.startSession(character.id)).summary.status).toBe("active");
  });
});

describe("환경 변수의 키", () => {
  it("A-CRED-1, A-CRED-2: 허용했을 때만 쓰고, 등록한 키가 먼저다", async () => {
    const dev = await TestApp.create();
    try {
      expect((await dev.get("/credential")).body).toEqual({
        registered: false,
        masked: null,
        source: "environment",
      });
      const character = await dev.createCharacter();
      const first = await dev.startSession(character.id);
      expect(dev.llm.calls[0]?.apiKey).toBe("test-env-key-0000000000");
      await dev.send("delete", `/sessions/${first.summary.id}`);

      await dev.send("put", "/credential", { apiKey: KEY });
      await dev.startSession(character.id);
      expect(dev.llm.calls[1]?.apiKey).toBe(KEY);
      expect(JSON.stringify((await dev.get("/credential")).body)).not.toContain("test-env-key");
    } finally {
      await dev.close();
    }
  });
});
