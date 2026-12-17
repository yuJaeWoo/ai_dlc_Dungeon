import { QueryClient } from "@tanstack/react-query";
import type { TurnEvent } from "@aidlc-dungeon/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiError, hang, json, sseStream, stubFetch } from "@/test/fetch";
import type { UiError } from "@/lib/ui-error";
import { onUnauthenticated } from "./authEvents";
import * as api from "./endpoints";
import { request, toUiErrorFromBody } from "./http";
import { createQueryClient, KEYS, sessionChangeKeys } from "./queries";
import { parseTurnEvent } from "./turnEventGuard";
import { openTurnStream, type StreamEnd } from "./turnStream";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function failureOf(promise: Promise<unknown>): Promise<UiError> {
  try {
    await promise;
  } catch (error) {
    return error as UiError;
  }
  throw new Error("실패해야 하는데 성공했다");
}

describe("http", () => {
  it("W-BOUND-3: 요청은 같은 출처의 /api로 가고 쿠키는 브라우저에 맡긴다", async () => {
    const { calls, mock } = stubFetch({ "GET /me": { id: "u1", displayName: "모험가" } });
    await expect(api.getMe()).resolves.toEqual({ id: "u1", displayName: "모험가" });
    expect(calls[0]?.url).toBe("/api/me");
    expect(mock.mock.calls[0]?.[1]).toMatchObject({
      credentials: "same-origin",
      cache: "no-store",
    });
    expect(calls[0]?.headers["Content-Type"]).toBeUndefined();
  });

  it("W-ERR-1: 오류 응답은 코드, 글, 필드를 가진 UiError로 던진다", async () => {
    stubFetch({
      "POST /characters": apiError("invalid_input", "입력이 틀렸다", 400, [
        { field: "name", message: "이름이 비었다" },
        { nonsense: true },
      ]),
    });
    const error = await failureOf(api.createCharacter({} as never));
    expect(error).toMatchObject({
      code: "invalid_input",
      message: "입력이 틀렸다",
      network: false,
      fields: [{ field: "name", message: "이름이 비었다" }],
    });
  });

  it("W-ERR-3: 서버에 닿지 못했거나 응답이 오류의 모양이 아니면 통신의 실패다", async () => {
    stubFetch({
      "GET /me": () => Promise.reject(new TypeError("Failed to fetch")),
      "GET /characters": new Response("<html>502</html>", { status: 502 }),
      "GET /scenarios": json({ code: "made_up", message: "x" }, 500),
      "GET /sessions": new Response("not json", { status: 200 }),
    });
    for (const call of [
      api.getMe(),
      api.listCharacters(),
      api.listScenarios(),
      api.listSessions(),
    ]) {
      const error = await failureOf(call);
      expect(error).toMatchObject({ code: "internal", network: true });
    }
    expect(toUiErrorFromBody(null).network).toBe(true);
  });

  it("WP-4: 20초가 넘으면 끊고 통신의 실패로 만든다. 세션 시작은 120초를 기다린다", async () => {
    vi.useFakeTimers();
    stubFetch({ "GET /me": hang, "POST /sessions": hang });
    const me = failureOf(api.getMe());
    const start = failureOf(api.startSession("c1", "s1"));
    let startSettled = false;
    void start.then(() => (startSettled = true));
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await me).toMatchObject({ network: true });
    await vi.advanceTimersByTimeAsync(90_000);
    expect(startSettled).toBe(false);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await start).toMatchObject({ network: true });
  });

  it("WP-4: 화면을 떠나면 요청을 끊는다", async () => {
    stubFetch({ "GET /me": hang });
    const controller = new AbortController();
    const pending = failureOf(api.getMe(controller.signal));
    controller.abort();
    expect(await pending).toMatchObject({ network: true });
    const already = failureOf(request("GET", "/me", { signal: controller.signal }));
    expect(await already).toMatchObject({ network: true });
  });

  it("W-NAV-3: unauthenticated는 한곳에서 알린다", async () => {
    stubFetch({ "GET /characters": apiError("unauthenticated", "로그인이 필요하다", 401) });
    const listener = vi.fn();
    const off = onUnauthenticated(listener);
    await failureOf(api.listCharacters());
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    await failureOf(api.listCharacters());
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("W-KEY-7: 키 등록이 실패해도 오류에 입력한 키가 실리지 않는다", async () => {
    const { calls } = stubFetch({ "PUT /credential": apiError("key_invalid", "키가 거절됐다") });
    const error = await failureOf(api.registerCredential("sk-ant-secret-1234"));
    expect(JSON.stringify(error)).not.toContain("sk-ant-secret-1234");
    expect((error as unknown as Error).stack ?? "").not.toContain("sk-ant-secret-1234");
    expect(calls[0]?.body).toEqual({ apiKey: "sk-ant-secret-1234" });
  });

  it("W-BOUND-3: 함수마다 정해진 주소와 방법을 부른다", async () => {
    const { calls } = stubFetch({
      "POST /auth/logout": new Response(null, { status: 204 }),
      "GET /character-options": {},
      "GET /characters/a%2Fb": {},
      "POST /characters/c1/spells": {},
      "GET /sessions/s1": {},
      "DELETE /sessions/s1": new Response(null, { status: 204 }),
      "POST /sessions/s1/spells": {},
      "GET /credential": {},
      "DELETE /credential": {},
    });
    await expect(api.logout()).resolves.toBeUndefined();
    await api.getCharacterOptions();
    await api.getCharacter("a/b");
    await api.chooseCharacterSpells("c1", ["x"]);
    await api.getSession("s1");
    await expect(api.deleteSession("s1")).resolves.toBeUndefined();
    await api.chooseSessionSpells("s1", ["y"]);
    await api.getCredential();
    await api.deleteCredential();
    expect(calls).toHaveLength(9);
    expect(calls[3]?.body).toEqual({ spellIds: ["x"] });
    expect(api.turnPath("s 1")).toBe("/sessions/s%201/turns");
    expect(api.narrationPath("s1", "t1")).toBe("/sessions/s1/turns/t1/narration");
    expect(api.LOGIN_URL).toBe("/api/auth/kakao/start");
  });
});

describe("turnEventGuard", () => {
  const state = {
    character: {},
    derived: {},
    inventory: [],
    location: {},
    npcs: [],
    progress: [],
    ended: false,
  };
  const good: unknown[] = [
    { type: "turn_started", turnId: "t1" },
    { type: "stage", stage: "narrating" },
    { type: "roll", roll: { kind: "test", label: "민첩", dice: [3], outcome: "failure" } },
    { type: "roll", roll: { kind: "amount", purpose: "damage", dice: [3], total: 3 } },
    { type: "narration_delta", text: "글" },
    { type: "state_updated", state },
    { type: "turn_completed", turnId: "t1", sessionStatus: "active" },
    { type: "turn_failed", reason: "gm_unavailable", retry: "resend_action" },
  ];
  const bad: unknown[] = [
    null,
    "x",
    [],
    { type: "unknown" },
    { type: "turn_started" },
    { type: "stage", stage: "thinking" },
    { type: "roll", roll: { kind: "test", dice: ["a"] } },
    { type: "roll", roll: { kind: "other", dice: [1] } },
    { type: "roll", roll: { kind: "amount", dice: [1] } },
    { type: "roll", roll: null },
    { type: "narration_delta", text: 3 },
    { type: "state_updated", state: { character: {} } },
    { type: "turn_completed", turnId: "t1", sessionStatus: "paused" },
    { type: "turn_failed", reason: "nope", retry: "resend_action" },
    { type: "turn_failed", reason: "internal", retry: "again" },
  ];

  it("WP-5: 아는 모양의 이벤트는 그대로 받는다", () => {
    for (const event of good) expect(parseTurnEvent(event)).toBe(event);
  });

  it("WP-5: 모르는 모양은 버린다", () => {
    for (const event of bad) expect(parseTurnEvent(event)).toBeNull();
  });
});

describe("openTurnStream", () => {
  function collect() {
    const events: TurnEvent[] = [];
    const ends: StreamEnd[] = [];
    const rejected: UiError[] = [];
    return {
      events,
      ends,
      rejected,
      handlers: {
        event: (event: TurnEvent) => events.push(event),
        ended: (how: StreamEnd) => ends.push(how),
        rejected: (error: UiError) => rejected.push(error),
      },
    };
  }

  it("WP-5: 이벤트를 온 차례대로 알리고, 본문이 끝나면 끝을 알린다", async () => {
    const stream = sseStream();
    const { calls } = stubFetch({ "POST /sessions/s1/turns": stream.response });
    const seen = collect();
    const done = openTurnStream(
      { path: api.turnPath("s1"), body: { text: "문을 연다" } },
      seen.handlers,
      new AbortController().signal,
    );
    stream.send({ type: "turn_started", turnId: "t1" });
    stream.raw(": ping\n\n");
    stream.raw('event: narration_delta\ndata: {"type":"narr');
    stream.raw('ation_delta","text":"문이 "}\n\n');
    stream.send({ type: "narration_delta", text: "열린다." });
    stream.raw("event: x\ndata: not json\n\n");
    stream.send({ type: "mystery" });
    stream.send({ type: "turn_completed", turnId: "t1", sessionStatus: "active" });
    stream.close();
    await done;
    expect(seen.events.map((event) => event.type)).toEqual([
      "turn_started",
      "narration_delta",
      "narration_delta",
      "turn_completed",
    ]);
    expect(seen.ends).toEqual(["closed"]);
    expect(seen.rejected).toEqual([]);
    expect(calls[0]?.headers["Accept"]).toBe("text/event-stream");
    expect(calls[0]?.body).toEqual({ text: "문을 연다" });
  });

  it("W-FAIL-1: 스트림이 시작되기 전의 거절은 UiError로 알리고 끝은 알리지 않는다", async () => {
    stubFetch({ "POST /sessions/s1/turns": apiError("turn_in_progress", "처리 중", 409) });
    const seen = collect();
    await openTurnStream(
      { path: api.turnPath("s1"), body: { text: "x" } },
      seen.handlers,
      new AbortController().signal,
    );
    expect(seen.rejected).toMatchObject([{ code: "turn_in_progress", network: false }]);
    expect(seen.ends).toEqual([]);
  });

  it("W-FAIL-7: 서버에 닿지 못했거나 읽다가 끊기면 끊긴 스트림으로 알린다", async () => {
    const broken = sseStream();
    stubFetch({
      "POST /sessions/s1/turns": () => Promise.reject(new TypeError("offline")),
      "POST /sessions/s1/turns/t1/narration": broken.response,
      "POST /sessions/s2/turns": new Response(null, { status: 200 }),
    });
    const first = collect();
    await openTurnStream(
      { path: api.turnPath("s1"), body: { text: "x" } },
      first.handlers,
      new AbortController().signal,
    );
    expect(first.ends).toEqual(["error"]);
    expect(first.rejected).toEqual([]);

    const second = collect();
    const done = openTurnStream(
      { path: api.narrationPath("s1", "t1") },
      second.handlers,
      new AbortController().signal,
    );
    broken.send({ type: "stage", stage: "narrating" });
    await new Promise((done) => setTimeout(done, 0));
    broken.fail();
    await done;
    expect(second.events).toHaveLength(1);
    expect(second.ends).toEqual(["error"]);

    const third = collect();
    await openTurnStream(
      { path: api.turnPath("s2"), body: { text: "x" } },
      third.handlers,
      new AbortController().signal,
    );
    expect(third.ends).toEqual(["error"]);
  });

  it("WP-5: 30초 동안 아무것도 오지 않으면 끊는다. ping이 오면 이어 간다", async () => {
    vi.useFakeTimers();
    const stream = sseStream();
    stubFetch({
      "POST /sessions/s1/turns": (call) => {
        call.signal?.addEventListener("abort", () => {
          stream.fail();
        });
        return stream.response;
      },
    });
    const seen = collect();
    const done = openTurnStream(
      { path: api.turnPath("s1"), body: { text: "x" } },
      seen.handlers,
      new AbortController().signal,
    );
    await vi.advanceTimersByTimeAsync(25_000);
    stream.raw(": ping\n\n");
    await vi.advanceTimersByTimeAsync(25_000);
    expect(seen.ends).toEqual([]);
    await vi.advanceTimersByTimeAsync(6_000);
    await done;
    expect(seen.ends).toEqual(["stalled"]);
  });

  it("WP-5: 화면을 떠나며 끊으면 아무것도 알리지 않는다", async () => {
    const stream = sseStream();
    stubFetch({
      "POST /sessions/s1/turns": (call) => {
        call.signal?.addEventListener("abort", () => {
          stream.fail();
        });
        return stream.response;
      },
      "POST /sessions/s9/turns": hang,
    });
    const seen = collect();
    const controller = new AbortController();
    const done = openTurnStream(
      { path: api.turnPath("s1"), body: { text: "x" } },
      seen.handlers,
      controller.signal,
    );
    stream.send({ type: "turn_started", turnId: "t1" });
    await new Promise((resolve) => setTimeout(resolve, 0));
    controller.abort();
    await done;
    expect(seen.ends).toEqual([]);

    const early = collect();
    await openTurnStream(
      { path: api.turnPath("s9"), body: { text: "x" } },
      early.handlers,
      controller.signal,
    );
    expect(early.ends).toEqual([]);
    expect(early.rejected).toEqual([]);
  });
});

describe("queries", () => {
  it("WP-7: 읽기는 통신의 실패일 때만 한 번 다시 하고, 바꾸는 요청은 다시 하지 않는다", () => {
    const client = createQueryClient();
    const options = client.getDefaultOptions();
    const retry = options.queries?.retry as (count: number, error: unknown) => boolean;
    const network = { code: "internal", message: "", fields: [], network: true };
    const notFound = { code: "not_found", message: "", fields: [], network: false };
    expect(retry(0, network)).toBe(true);
    expect(retry(1, network)).toBe(false);
    expect(retry(0, notFound)).toBe(false);
    expect(options.mutations?.retry).toBe(false);
    expect(options.queries?.refetchOnWindowFocus).toBe(false);
    expect(client).toBeInstanceOf(QueryClient);
  });

  it("WP-7: 세션이 바뀌면 세션 목록, 캐릭터 목록, 캐릭터 상세가 낡는다", () => {
    expect(sessionChangeKeys()).toEqual([["sessions"], ["characters"], ["character"]]);
    expect(KEYS.character("c1")).toEqual(["character", "c1"]);
  });
});
