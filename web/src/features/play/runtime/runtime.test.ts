import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionDetail, TurnEvent } from "@aidlc-dungeon/shared";
import { holdAutoResume, putSessionHandoff } from "@/lib/sessionHandoff";
import { apiError, json, sseStream, stubFetch, type FakeCall } from "@/test/fetch";
import { damageRoll, opening, sessionDetail, summary } from "@/test/fixtures";
import { NARROW_QUERY, REDUCED_MOTION_QUERY, setMedia } from "@/test/media";
import { PlayRuntime, type PlaySnapshot } from "./PlayRuntime";

type Stream = ReturnType<typeof sseStream>;

const interrupted = (): SessionDetail =>
  sessionDetail({
    summary: summary({ turnCount: 1 }),
    transcript: [
      opening,
      { role: "player", turnId: "t0", text: "둘러본다" },
      { role: "gm", turnId: "t0", text: "마당은", rolls: [], complete: false },
    ],
    pendingTurnId: "t0",
  });

function setup(options: { detail?: SessionDetail; get?: (call: FakeCall) => Response } = {}) {
  const streams: Stream[] = [];
  const open = (): Response => {
    const stream = sseStream();
    streams.push(stream);
    return stream.response;
  };
  const fake = stubFetch({
    "GET /sessions/s1": options.get ?? (() => json(options.detail ?? sessionDetail())),
    "POST /sessions/s1/turns": open,
    "POST /sessions/s1/turns/t0/narration": open,
  });
  const snapshots: PlaySnapshot[] = [];
  const changed = vi.fn();
  const runtime = new PlayRuntime("s1", {
    onChange: (snapshot) => snapshots.push(snapshot),
    onSessionChanged: changed,
  });
  const now = (): PlaySnapshot => snapshots.at(-1) as PlaySnapshot;
  const gets = (): number => fake.calls.filter((call) => call.method === "GET").length;
  return { ...fake, streams, runtime, now, gets, changed };
}

/** 밀린 약속과 스트림의 조각을 흘려보낸다 */
const settle = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(0);
};

async function sendAction(world: ReturnType<typeof setup>, text = "문을 연다"): Promise<void> {
  world.runtime.dispatch({ type: "draft_changed", text });
  world.runtime.dispatch({ type: "submit" });
  await settle();
}

async function push(stream: Stream | undefined, ...events: TurnEvent[]): Promise<void> {
  for (const event of events) stream?.send(event);
  await settle();
  await settle();
}

function setHidden(hidden: boolean): void {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

function setOnline(online: boolean): void {
  Object.defineProperty(navigator, "onLine", { configurable: true, value: online });
  if (online) window.dispatchEvent(new Event("online"));
}

beforeEach(() => {
  vi.useFakeTimers();
  setMedia(REDUCED_MOTION_QUERY, false);
  setMedia(NARROW_QUERY, false);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  setHidden(false);
  setOnline(true);
});

describe("PlayRuntime", () => {
  it("W-ADV-4: 모험 시작이 넘겨준 것이 있으면 다시 받지 않고 연다", () => {
    putSessionHandoff(sessionDetail());
    const world = setup();
    world.runtime.start();
    expect(world.now().status).toBe("ready");
    expect(world.gets()).toBe(0);
    world.runtime.dispose();
  });

  it("W-ERR-1: 처음 받기에 실패하면 알리고, 다시 하면 받는다", async () => {
    let fail = true;
    const world = setup({
      get: () => (fail ? apiError("internal", "문제", 500) : json(sessionDetail())),
    });
    world.runtime.start();
    await settle();
    expect(world.now()).toMatchObject({ status: "failed", error: { code: "internal" } });
    // 열리기 전의 사건은 버린다
    world.runtime.dispatch({ type: "submit" });
    fail = false;
    world.runtime.load();
    await settle();
    expect(world.now().status).toBe("ready");
    expect(world.now().state?.dice).toBe("loading");
    world.runtime.dispose();
  });

  it("WP-10, WP-13: 여는 때의 움직임 줄이기와 폭을 담고, 폭이 바뀌면 따라간다", async () => {
    setMedia(REDUCED_MOTION_QUERY, true);
    setMedia(NARROW_QUERY, true);
    const world = setup();
    world.runtime.start();
    await settle();
    expect(world.now().state).toMatchObject({ dice: "off", narrow: true, visible: true });
    setHidden(true);
    expect(world.now().state?.visible).toBe(false);
    world.runtime.dispose();
  });

  it("WP-1: 명령을 실행한다 - 보내기, 알림, 초점, 강조 지우기", async () => {
    const world = setup();
    world.runtime.start();
    await settle();
    await sendAction(world);
    expect(world.calls.at(-1)).toMatchObject({
      url: "/api/sessions/s1/turns",
      body: { text: "문을 연다" },
    });
    await push(world.streams[0], { type: "turn_started", turnId: "t1" });
    expect(world.now().polite?.text).toBe("GM이 판정하고 있습니다");
    const hurt = {
      ...sessionDetail().state,
      character: { ...sessionDetail().state.character, hp: 7 },
    };
    await push(world.streams[0], { type: "state_updated", state: hurt });
    expect(world.now().state?.highlights).toEqual(["hp"]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(world.now().state?.highlights).toEqual([]);
    const focus = world.now().focusToken;
    await push(world.streams[0], { type: "turn_completed", turnId: "t1", sessionStatus: "active" });
    expect(world.now().focusToken).toBe(focus + 1);
    world.runtime.dispose();
  });

  it("WP-9: 굴림의 끝은 시계가 정한다. 그리기가 없어도 제때 결과가 나온다", async () => {
    const world = setup();
    world.runtime.start();
    await settle();
    world.runtime.dispatch({ type: "dice_status", status: "ready" });
    await sendAction(world);
    await push(
      world.streams[0],
      { type: "turn_started", turnId: "t1" },
      { type: "roll", roll: damageRoll },
    );
    const first = world.now().roll;
    expect(first?.plan.durationMs).toBe(1000);
    expect(world.now().state?.phase.kind).toBe("rolling");
    await vi.advanceTimersByTimeAsync(999);
    expect(world.now().roll).toBe(first);
    await vi.advanceTimersByTimeAsync(1);
    expect(world.now().roll).toBeNull();
    expect(world.now().state?.latestRolls).toEqual([damageRoll]);
    world.runtime.dispose();
  });

  it("W-ROLL-6: 건너뛰면 굴림판을 내리고 시계를 멈춘다", async () => {
    const world = setup();
    world.runtime.start();
    await settle();
    world.runtime.dispatch({ type: "dice_status", status: "ready" });
    await sendAction(world);
    await push(
      world.streams[0],
      { type: "turn_started", turnId: "t1" },
      { type: "roll", roll: damageRoll },
    );
    world.runtime.dispatch({ type: "skip_rolls" });
    expect(world.now().roll).toBeNull();
    const before = world.now();
    await vi.advanceTimersByTimeAsync(2000);
    expect(world.now()).toBe(before);
    world.runtime.dispose();
  });

  it("WP-6: 끊긴 스트림 뒤에 1초를 기다려 다시 받고, 실패하면 1초, 2초, 4초 뒤에 다시 한다. 네 번이 끝이다", async () => {
    let fail = false;
    const world = setup({
      get: () => (fail ? apiError("internal", "문제", 500) : json(sessionDetail())),
    });
    world.runtime.start();
    await settle();
    await sendAction(world);
    await push(world.streams[0], { type: "turn_started", turnId: "t1" });
    fail = true;
    world.streams[0]?.close();
    await settle();
    await settle();
    expect(world.now().state?.phase).toEqual({ kind: "reconnecting", attempt: 1 });
    expect(world.now().assertive?.text).toContain("연결이 끊겼습니다");
    const before = world.gets();
    for (const [wait, total] of [
      [999, 0],
      [1, 1],
      [999, 1],
      [1, 2],
      [1999, 2],
      [1, 3],
      [3999, 3],
      [1, 4],
    ] as const) {
      await vi.advanceTimersByTimeAsync(wait);
      expect(world.gets() - before).toBe(total);
    }
    expect(world.now().state?.phase.kind).toBe("disconnected");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(world.gets() - before).toBe(4);
    // "다시 연결"은 기다리지 않고 받는다
    fail = false;
    world.runtime.dispatch({ type: "reconnect_requested" });
    await settle();
    expect(world.gets() - before).toBe(5);
    expect(world.now().state?.phase).toEqual({ kind: "failed", reason: "gm_unavailable" });
    world.runtime.dispose();
  });

  it("WP-6: 화면이 가려져 있거나 망이 없으면 다시 받기를 미룬다. 횟수로 세지 않는다", async () => {
    const world = setup();
    world.runtime.start();
    await settle();
    await sendAction(world);
    await push(world.streams[0], { type: "turn_started", turnId: "t1" });
    setHidden(true);
    setOnline(false);
    world.streams[0]?.close();
    await settle();
    await settle();
    const before = world.gets();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(world.gets()).toBe(before);
    expect(world.now().state?.phase).toEqual({ kind: "reconnecting", attempt: 1 });
    setHidden(false);
    expect(world.gets()).toBe(before);
    setOnline(true);
    await settle();
    expect(world.gets()).toBe(before + 1);
    world.runtime.dispose();
  });

  it("WP-1: 지난 스트림에서 늦게 온 사건은 버린다", async () => {
    const world = setup();
    world.runtime.start();
    await settle();
    await sendAction(world);
    await push(
      world.streams[0],
      { type: "turn_started", turnId: "t1" },
      { type: "turn_failed", reason: "gm_unavailable", retry: "resend_action" },
    );
    world.runtime.dispatch({ type: "resend" });
    await settle();
    expect(world.streams).toHaveLength(2);
    // 앞의 스트림은 끊겼다
    expect(world.calls.filter((call) => call.method === "POST")[0]?.signal?.aborted).toBe(true);
    const before = world.now();
    world.runtime.dispatch({
      type: "turn_event",
      runId: (before.state?.runId ?? 0) - 1,
      event: { type: "narration_delta", text: "늦은 글" },
    });
    expect(world.now()).toBe(before);
    world.runtime.dispose();
  });

  it("W-RESUME-2, W-RESUME-3: 끊긴 서술은 열 때 한 번 다시 받고, 키 설정에 다녀왔으면 받지 않는다", async () => {
    const first = setup({ detail: interrupted() });
    first.runtime.start();
    await settle();
    expect(first.calls.at(-1)?.url).toBe("/api/sessions/s1/turns/t0/narration");
    first.runtime.dispose();
    vi.unstubAllGlobals();

    holdAutoResume("s1");
    const second = setup({ detail: interrupted() });
    second.runtime.start();
    await settle();
    expect(second.calls.filter((call) => call.method === "POST")).toEqual([]);
    expect(second.now().state?.phase).toMatchObject({ kind: "interrupted", resuming: false });
    second.runtime.dispose();
  });

  it("WP-7: 모험이 끝나면 받아 둔 목록이 낡았다고 알린다", async () => {
    const world = setup();
    world.runtime.start();
    await settle();
    await sendAction(world);
    await push(
      world.streams[0],
      { type: "turn_started", turnId: "t1" },
      { type: "turn_completed", turnId: "t1", sessionStatus: "completed" },
    );
    expect(world.changed).toHaveBeenCalledTimes(1);
    expect(world.gets()).toBe(2);
    world.runtime.dispose();
  });

  it("화면을 떠나면 스트림을 끊고 시계를 멈춘다. 그 뒤의 사건은 아무것도 바꾸지 않는다", async () => {
    const world = setup();
    world.runtime.start();
    await settle();
    world.runtime.dispatch({ type: "dice_status", status: "ready" });
    await sendAction(world);
    await push(
      world.streams[0],
      { type: "turn_started", turnId: "t1" },
      { type: "roll", roll: damageRoll },
    );
    const before = world.now();
    world.runtime.dispose();
    expect(world.calls.at(-1)?.signal?.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(10_000);
    world.runtime.dispatch({ type: "skip_rolls" });
    setHidden(true);
    expect(world.now()).toBe(before);
  });
});
