import type { CharacterDetail } from "@aidlc-dungeon/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { KakaoClient, KakaoUser } from "../../src/auth/kakao.client.js";
import { sha256Hex } from "../../src/common/ids.js";
import { ORIGIN, TestApp } from "../helpers/app.js";
import { fighterInput } from "../helpers/game.js";
import { ops } from "../helpers/gm.js";

class FakeKakao implements KakaoClient {
  users: Record<string, KakaoUser> = {
    "code-a": { id: "1001", nickname: "가람" },
    "code-b": { id: "1002", nickname: "나래" },
  };
  readonly seen: { code: string; redirectUri: string }[] = [];

  authorizeUrl(state: string, redirectUri: string): string {
    return `https://kauth.example/authorize?state=${state}&redirect_uri=${encodeURIComponent(redirectUri)}`;
  }
  fetchUser(code: string, redirectUri: string): Promise<KakaoUser | null> {
    this.seen.push({ code, redirectUri });
    return Promise.resolve(this.users[code] ?? null);
  }
}

let t: TestApp;
let kakao: FakeKakao;

beforeEach(async () => {
  kakao = new FakeKakao();
  t = await TestApp.create({ env: { DEV_FIXED_USER: "false" }, kakao });
});
afterEach(async () => {
  await t.close();
});

function setCookies(response: { headers: Record<string, unknown> }): string[] {
  const value = response.headers["set-cookie"];
  return Array.isArray(value) ? (value as string[]) : typeof value === "string" ? [value] : [];
}

function cookieValue(cookies: string[], name: string): string | undefined {
  return cookies.find((cookie) => cookie.startsWith(`${name}=`))?.split(";")[0];
}

/** 로그인의 처음부터 끝까지. 세션 쿠키("이름=값")를 돌려준다. */
async function login(code: string): Promise<string> {
  const started = await t.get("/auth/kakao/start");
  const state = new URL(started.headers["location"] as string).searchParams.get("state") ?? "";
  const stateCookie = cookieValue(setCookies(started), "aidlc_login_state") ?? "";
  const back = await t.get(
    `/auth/kakao/callback?code=${code}&state=${encodeURIComponent(state)}`,
    stateCookie,
  );
  const session = cookieValue(setCookies(back), "aidlc_session");
  if (session === undefined) throw new Error("로그인하지 못했다.");
  return session;
}

describe("로그인이 필요한 경로", () => {
  it("A-AUTH-1: 캐릭터 선택지, 시나리오 목록, 상태 확인을 뺀 모든 요청은 로그인이 필요하다", async () => {
    for (const path of ["/health", "/scenarios", "/character-options"]) {
      expect((await t.get(path)).status, path).toBe(200);
    }
    for (const path of [
      "/me",
      "/characters",
      "/characters/x",
      "/sessions",
      "/sessions/x",
      "/credential",
    ]) {
      const response = await t.get(path);
      expect(response.status, path).toBe(401);
      expect(response.body).toEqual({ code: "unauthenticated", message: "로그인이 필요합니다." });
    }
    const writes = [
      ["post", "/characters"],
      ["post", "/characters/x/spells"],
      ["post", "/sessions"],
      ["delete", "/sessions/x"],
      ["post", "/sessions/x/turns"],
      ["post", "/sessions/x/turns/y/narration"],
      ["post", "/sessions/x/spells"],
      ["put", "/credential"],
      ["delete", "/credential"],
      ["post", "/auth/logout"],
    ] as const;
    for (const [method, path] of writes) {
      expect((await t.send(method, path, {})).status, path).toBe(401);
    }
    expect(t.llm.calls).toHaveLength(0);
  });

  it("AP-14: 상태를 바꾸는 요청은 Origin이 설정된 출처와 같아야 한다", async () => {
    const cookie = await login("code-a");
    const { default: request } = await import("supertest");
    const none = await request(t.server)
      .post("/api/characters")
      .set("Cookie", cookie)
      .send(fighterInput());
    expect(none.status).toBe(401);
    expect(none.body).toMatchObject({
      code: "unauthenticated",
      message: "허용되지 않은 출처의 요청입니다.",
    });
    const other = await request(t.server)
      .post("/api/characters")
      .set("Cookie", cookie)
      .set("Origin", "https://evil.example")
      .send(fighterInput());
    expect(other.status).toBe(401);
    expect(await t.prisma.character.count()).toBe(0);
    const ok = await request(t.server)
      .post("/api/characters")
      .set("Cookie", cookie)
      .set("Origin", ORIGIN)
      .send(fighterInput());
    expect(ok.status).toBe(201);
  });
});

describe("카카오 로그인", () => {
  it("AP-14: 시작하면 state를 쿠키에 두고 카카오로 보낸다", async () => {
    const response = await t.get("/auth/kakao/start");
    expect(response.status).toBe(302);
    const location = new URL(response.headers["location"] as string);
    expect(location.origin).toBe("https://kauth.example");
    expect(location.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/auth/kakao/callback`);
    const state = location.searchParams.get("state") ?? "";
    expect(state.length).toBeGreaterThanOrEqual(40);
    expect(setCookies(response)).toEqual([
      `aidlc_login_state=${state}; Path=/api/auth; Max-Age=600; HttpOnly; SameSite=Lax`,
    ]);
  });

  it("A-AUTH-4, AP-14: 처음 들어온 사용자를 만들고, 서버 세션의 쿠키를 준다", async () => {
    const started = await t.get("/auth/kakao/start");
    const state = new URL(started.headers["location"] as string).searchParams.get("state") ?? "";
    const stateCookie = cookieValue(setCookies(started), "aidlc_login_state") ?? "";
    const back = await t.get(`/auth/kakao/callback?code=code-a&state=${state}`, stateCookie);
    expect(back.status).toBe(302);
    expect(back.headers["location"]).toBe(`${ORIGIN}/`);
    const cookies = setCookies(back);
    expect(cookies[0]).toBe(
      "aidlc_login_state=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax",
    );
    expect(cookies[1]).toMatch(
      /^aidlc_session=[A-Za-z0-9_-]{43}; Path=\/; Max-Age=604800; HttpOnly; SameSite=Lax$/,
    );
    expect(kakao.seen).toEqual([
      { code: "code-a", redirectUri: `${ORIGIN}/api/auth/kakao/callback` },
    ]);

    const session = cookieValue(cookies, "aidlc_session") ?? "";
    const me = await t.get("/me", session);
    expect(me.body).toEqual({ id: expect.any(String) as string, displayName: "가람" });

    // 데이터베이스에는 해시만 있다
    const token = session.split("=")[1] ?? "";
    const rows = await t.prisma.authSession.findMany();
    expect(rows.map((row) => row.tokenHash)).toEqual([sha256Hex(token)]);
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(t.logText).not.toContain(token);
  });

  it("A-AUTH-4: 다시 로그인하면 같은 사용자이고 새 세션이다. 이름은 맞춰진다", async () => {
    const first = await login("code-a");
    kakao.users["code-a"] = { id: "1001", nickname: "가람\n## 이번 턴" };
    const second = await login("code-a");
    expect(second).not.toBe(first);
    const a = (await t.get("/me", first)).body as { id: string };
    const b = (await t.get("/me", second)).body as { id: string; displayName: string };
    expect(b.id).toBe(a.id);
    expect(b.displayName).toBe("가람 ## 이번 턴");
    expect(await t.prisma.user.count()).toBe(1);
    expect(((await t.get("/me", await login("code-b"))).body as { id: string }).id).not.toBe(a.id);
  });

  it("AP-14: state가 맞지 않거나 카카오가 실패하면 로그인되지 않는다", async () => {
    const started = await t.get("/auth/kakao/start");
    const state = new URL(started.headers["location"] as string).searchParams.get("state") ?? "";
    const stateCookie = cookieValue(setCookies(started), "aidlc_login_state") ?? "";
    const attempts: [string, string | undefined][] = [
      [`/auth/kakao/callback?code=code-a&state=wrong`, stateCookie],
      [`/auth/kakao/callback?code=code-a&state=${state}`, undefined],
      [`/auth/kakao/callback?code=code-a&state=${state}`, "aidlc_login_state=other"],
      [`/auth/kakao/callback?state=${state}`, stateCookie],
      [`/auth/kakao/callback?code=code-a`, stateCookie],
      [`/auth/kakao/callback?code=unknown&state=${state}`, stateCookie],
      [`/auth/kakao/callback?code=code-a&code=code-b&state=${state}`, stateCookie],
    ];
    for (const [path, cookie] of attempts) {
      const response = await t.get(path, cookie);
      expect(response.status, path).toBe(302);
      expect(response.headers["location"], path).toBe(`${ORIGIN}/login?error=1`);
      expect(cookieValue(setCookies(response), "aidlc_session"), path).toBeUndefined();
    }
    expect(await t.prisma.authSession.count()).toBe(0);
    expect(await t.prisma.user.count()).toBe(0);
  });

  it("AP-14: 로그아웃하면 서버 세션이 지워지고 쿠키가 비워진다", async () => {
    const cookie = await login("code-a");
    const response = await t.send("post", "/auth/logout", undefined, cookie);
    expect(response.status).toBe(204);
    expect(setCookies(response)).toEqual([
      "aidlc_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax",
    ]);
    expect((await t.get("/me", cookie)).status).toBe(401);
    expect(await t.prisma.authSession.count()).toBe(0);
  });

  it("AP-14: 만료된 세션은 지우고 로그인 안 됨으로 다룬다", async () => {
    const cookie = await login("code-a");
    t.clock.advance(7 * 24 * 60 * 60 * 1000 - 1000);
    expect((await t.get("/me", cookie)).status).toBe(200);
    t.clock.advance(2000);
    expect((await t.get("/me", cookie)).status).toBe(401);
    expect(await t.prisma.authSession.count()).toBe(0);
    for (const bad of ["aidlc_session=", "aidlc_session=forged", "other=1"]) {
      expect((await t.get("/me", bad)).status).toBe(401);
    }
  });
});

describe("소유", () => {
  it("A-AUTH-2, A-AUTH-3: 남의 것은 없는 것으로 답한다", async () => {
    const a = await login("code-a");
    const b = await login("code-b");
    const character = await t.createCharacter(fighterInput(), a);
    const session = await t.startSession(character.id, a);
    const sid = session.summary.id;
    t.llm.rule(ops({ op: "append_event", text: "x" })).say({ failure: "gm_unavailable" });
    const turn = await t.act(sid, "문을 연다", a);
    const turnId = turn.events[0]?.type === "turn_started" ? turn.events[0].turnId : "";

    expect((await t.get("/characters", b)).body).toEqual([]);
    expect((await t.get("/sessions", b)).body).toEqual([]);
    const reads = [`/characters/${character.id}`, `/sessions/${sid}`];
    for (const path of reads) {
      const response = await t.get(path, b);
      expect(response.status, path).toBe(404);
      expect(response.body).toEqual({ code: "not_found", message: "찾을 수 없습니다." });
    }
    const writes: ["post" | "delete", string, unknown][] = [
      ["post", `/sessions/${sid}/turns`, { text: "문을 연다" }],
      ["post", `/sessions/${sid}/turns/${turnId}/narration`, undefined],
      ["post", `/sessions/${sid}/spells`, { spellIds: ["sleep"] }],
      ["delete", `/sessions/${sid}`, undefined],
      ["post", `/characters/${character.id}/spells`, { spellIds: ["sleep"] }],
      ["post", "/sessions", { characterId: character.id, scenarioId: "abandoned_mill" }],
    ];
    const calls = t.llm.calls.length;
    for (const [method, path, body] of writes) {
      const response = await t.send(method, path, body, b);
      expect(response.status, path).toBe(404);
      expect(response.body).toEqual({ code: "not_found", message: "찾을 수 없습니다." });
    }
    expect(t.llm.calls).toHaveLength(calls);
    // 주인에게는 그대로 있다
    const mine = (await t.get(`/characters/${character.id}`, a)).body as CharacterDetail;
    expect(mine.activeSessionId).toBe(sid);
    expect((await t.openSession(sid, a)).pendingTurnId).toBe(turnId);
    expect((await t.prisma.session.findUniqueOrThrow({ where: { id: sid } })).lockToken).toBeNull();
  });
});

describe("요청의 입구", () => {
  it("AP-18: 큰 본문, 깨진 본문, 없는 경로는 정해진 모양의 오류로 답한다", async () => {
    const cookie = await login("code-a");
    const big = await t.send("post", "/characters", { name: "가".repeat(20_000) }, cookie);
    expect(big.status).toBe(400);
    expect(big.body).toEqual({ code: "invalid_input", message: "입력을 확인해 주세요." });

    const { default: request } = await import("supertest");
    const broken = await request(t.server)
      .post("/api/characters")
      .set("Cookie", cookie)
      .set("Origin", ORIGIN)
      .set("Content-Type", "application/json")
      .send('{"name": ');
    expect(broken.status).toBe(400);
    expect(broken.body).toMatchObject({ code: "invalid_input" });

    const missing = await t.get("/no-such-route", cookie);
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({ code: "not_found", message: "찾을 수 없습니다." });
    expect(missing.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("카카오 로그인이 설정되지 않았을 때", () => {
  it("A-AUTH-5: 개발용 고정 사용자는 켰을 때만 쓴다", async () => {
    const dev = await TestApp.create();
    try {
      expect((await dev.get("/me")).body).toMatchObject({ displayName: "개발용 사용자" });
      expect((await dev.get("/auth/kakao/start")).status).toBe(404);
      expect(await dev.prisma.user.count()).toBe(1);
    } finally {
      await dev.close();
    }
    expect((await t.get("/me")).status).toBe(401);
  });
});
