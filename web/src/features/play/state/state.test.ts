import { describe, expect, it } from "vitest";
import type { PublicRoll } from "@aidlc-dungeon/shared";
import type {
  ApiErrorCode,
  PlayerVisibleState,
  SessionDetail,
  TurnEvent,
} from "@aidlc-dungeon/shared";
import type { UiError } from "@/lib/ui-error";
import { FAILURE_REASON_TEXT, STAGE_TEXT } from "@/lib/text";
import {
  damageRoll,
  npcRoll,
  opening,
  sessionDetail,
  sheet,
  summary,
  testRoll,
  visibleState,
} from "@/test/fixtures";
import { changeLines, spokenChanges } from "./changeLines";
import {
  canAct,
  canChooseSpells,
  canSubmit,
  inputBlockedReason,
  isTurnBusy,
  openSession,
  playEffects,
  playReducer,
  revealBusy,
  type PlayEnvironment,
  stageText,
  step,
  validAction,
} from "./playReducer";
import { entriesFromTranscript, latestRollsOf } from "./transcript";
import type { Command, PlayEvent, PlayState } from "./types";

const READY: PlayEnvironment = {
  dice: "ready",
  visible: true,
  narrow: false,
  allowAutoResume: true,
};
const PLAIN: PlayEnvironment = { ...READY, dice: "off" };

const err = (code: ApiErrorCode, message: string, network = false): UiError => ({
  code,
  message,
  fields: [],
  network,
});

interface Run {
  state: PlayState;
  commands: Command[];
}

function play(start: Run, events: PlayEvent[]): Run {
  let state = start.state;
  const commands = [...start.commands];
  for (const event of events) {
    const next = step(state, event);
    state = next.state;
    commands.push(...next.commands);
  }
  return { state, commands };
}

const open = (detail: SessionDetail = sessionDetail(), environment = PLAIN): Run => {
  const first = openSession(detail, environment);
  return { state: first.state, commands: first.commands };
};

/** 글을 쓰고 보낸다 */
const sent = (start: Run, text = "문을 연다"): Run =>
  play(start, [{ type: "draft_changed", text }, { type: "submit" }]);

const server = (state: PlayState, ...events: TurnEvent[]): PlayEvent[] =>
  events.map((event) => ({ type: "turn_event", runId: state.runId, event }));

const started = (start: Run): Run => {
  const run = sent(start);
  return play(
    run,
    server(
      run.state,
      { type: "turn_started", turnId: "t1" },
      { type: "stage", stage: "adjudicating" },
    ),
  );
};

const kinds = (state: PlayState): string[] => state.entries.map((entry) => entry.kind);
const of = <T extends Command["type"]>(
  commands: Command[],
  type: T,
): Extract<Command, { type: T }>[] =>
  commands.filter((command): command is Extract<Command, { type: T }> => command.type === type);
const spoken = (commands: Command[]): string[] =>
  of(commands, "announce").map((command) => command.text);

const hurt = (hp: number): PlayerVisibleState => visibleState({ character: sheet({ hp }) });

const playedDetail = (overrides: Partial<SessionDetail> = {}): SessionDetail =>
  sessionDetail({
    summary: summary({ turnCount: 1 }),
    transcript: [
      opening,
      { role: "player", turnId: "t0", text: "둘러본다" },
      { role: "gm", turnId: "t0", text: "마당은 조용하다.", rolls: [testRoll], complete: true },
    ],
    ...overrides,
  });

const interruptedDetail = (): SessionDetail =>
  sessionDetail({
    summary: summary({ turnCount: 1 }),
    transcript: [
      opening,
      { role: "player", turnId: "t0", text: "둘러본다" },
      { role: "gm", turnId: "t0", text: "마당은", rolls: [], complete: false },
    ],
    pendingTurnId: "t0",
  });

describe("대화 기록 만들기", () => {
  it("서버의 항목을 차례대로 바꾸고 지난 굴림은 결과만 보인다 (W-ROLL-2, W-CHANGE-1)", () => {
    const entries = entriesFromTranscript([
      ...playedDetail().transcript,
      { role: "note", text: "레벨이 올랐다" },
    ]);
    expect(entries.map((entry) => entry.kind)).toEqual([
      "opening",
      "player",
      "rolls",
      "gm",
      "note",
    ]);
    const rolls = entries[2];
    expect(rolls?.kind === "rolls" && rolls.rolls.every((card) => card.display === "shown")).toBe(
      true,
    );
    expect(entries.some((entry) => entry.kind === "changes")).toBe(false);
  });

  it("끊긴 서술은 끊긴 것으로 표시한다 (W-RESUME-1)", () => {
    const entries = entriesFromTranscript(interruptedDetail().transcript);
    expect(entries.at(-1)).toMatchObject({ kind: "gm", status: "interrupted" });
  });

  it("최근 굴림은 굴림이 있었던 마지막 턴의 것이다 (W-ROLL-1)", () => {
    expect(latestRollsOf(playedDetail().transcript)).toEqual([testRoll]);
    expect(latestRollsOf([opening])).toEqual([]);
  });
});

describe("변화 줄 (W-CHANGE-2)", () => {
  const before = visibleState();

  it("HP, 최대 HP, 레벨의 변화를 적는다", () => {
    const after = visibleState({ character: sheet({ hp: 7, maxHp: 14, level: 2 }) });
    const result = changeLines(
      visibleState({ character: sheet({ hp: 11, maxHp: 11, level: 1 }) }),
      after,
    );
    expect(result.lines).toEqual(["레벨 1 → 2", "최대 HP 11 → 14", "HP 11 → 7"]);
    expect(result.highlights).toEqual(["level", "hp"]);
  });

  it("자원이 줄거나 새로 생기면 적는다", () => {
    const base = sheet();
    const first = base.resources[0];
    if (first === undefined) throw new Error("고정 자료에 자원이 없다");
    const after = visibleState({
      character: sheet({
        resources: [
          { ...first, current: first.current - 1 },
          { id: "new", name: "기력", current: 2, max: 2, recoversOn: first.recoversOn },
        ],
      }),
    });
    const result = changeLines(visibleState({ character: sheet({ resources: [first] }) }), after);
    expect(result.lines).toEqual([
      `${first.name} ${first.current} → ${first.current - 1}`,
      "기력을 쓸 수 있게 됐다 (2)",
    ]);
  });

  it("소지품을 얻고 잃고 수량이 바뀌면 적는다", () => {
    const after = visibleState({
      inventory: [
        { id: "i2", name: "횃불", description: "", kind: "gear", quantity: 2 },
        { id: "i3", name: "열쇠", description: "", kind: "gear", quantity: 1 },
        { id: "i4", name: "화살", description: "", kind: "gear", quantity: 5 },
      ],
    });
    expect(changeLines(before, after).lines).toEqual([
      "횃불 3 → 2",
      "열쇠를 얻었다",
      "화살을 얻었다 ×5",
      "지팡이를 잃었다",
    ]);
  });

  it("장소, NPC, 진행을 적고 조사를 받침에 맞춘다", () => {
    const after = visibleState({
      location: { id: "cellar", name: "지하실" },
      npcs: [
        { id: "borin", name: "촌장 보린", attitude: "friendly" },
        { id: "wolf", name: "늑대", attitude: "hostile" },
      ],
      progress: [
        { key: "heard_rumor", label: "소문을 들었다", value: true },
        { key: "door", label: "문이 열렸다", value: true },
        { key: "clues", label: "찾은 단서", value: 2 },
      ],
    });
    expect(changeLines(before, after).lines).toEqual([
      "지하실로 이동했다",
      "촌장 보린의 태도: 중립 → 우호",
      "늑대를 만났다",
      "문이 열렸다",
      "찾은 단서: 2",
    ]);
  });

  it("표에 없는 차이와 같은 상태는 줄을 만들지 않는다 (W-CHANGE-3)", () => {
    expect(changeLines(before, visibleState()).lines).toEqual([]);
    const picks = visibleState({ character: sheet({ pendingSpellPicks: 1 }) });
    expect(changeLines(before, picks).lines).toEqual([]);
  });

  it("낭독기에는 화살표를 말로 바꿔 전한다 (WP-14)", () => {
    expect(spokenChanges(["HP 11 → 7", "횃불을 얻었다"])).toBe("HP 11에서 7. 횃불을 얻었다");
  });
});

describe("세션 열기", () => {
  it("턴이 0개면 제안 예시를 보이고 입력창이 열린다 (W-PLAY-11)", () => {
    const { state } = open();
    expect(state.phase.kind).toBe("idle");
    expect(state.showSuggestions).toBe(true);
    expect(inputBlockedReason(state)).toBeNull();
  });

  it("턴이 있으면 제안 예시가 없다 (W-PLAY-11)", () => {
    expect(open(playedDetail()).state.showSuggestions).toBe(false);
  });

  it("끝난 세션은 입력을 받지 않는다 (W-PLAY-8)", () => {
    const { state } = open(
      playedDetail({ summary: summary({ status: "completed", endingTitle: "방앗간의 비밀" }) }),
    );
    expect(state.phase.kind).toBe("ended");
    expect(canSubmit({ ...state, draft: "더 한다" })).toBe(false);
  });

  it("서술이 끊긴 턴이 있으면 자동으로 한 번 다시 받는다 (W-RESUME-2)", () => {
    const { state, commands } = open(interruptedDetail());
    expect(of(commands, "resumeNarration")).toEqual([
      { type: "resumeNarration", runId: state.runId, turnId: "t0" },
    ]);
    expect(state.autoResumed).toBe("t0");
    expect(stageText(state)).toBe(STAGE_TEXT.resuming);
    expect(inputBlockedReason(state)).not.toBeNull();
  });

  it("키 설정에서 돌아왔으면 자동으로 부르지 않는다 (W-RESUME-3, W-FAIL-5)", () => {
    const first = openSession(interruptedDetail(), { ...PLAIN, allowAutoResume: false });
    expect(of(first.commands, "resumeNarration")).toEqual([]);
    expect(first.state.phase).toMatchObject({ kind: "interrupted", resuming: false });
    expect(inputBlockedReason(first.state)).not.toBeNull();
  });

  it("끝난 세션의 마지막 턴이 끊겨 있어도 다시 받는다 (W-RESUME-6)", () => {
    const detail = {
      ...interruptedDetail(),
      summary: summary({ status: "completed", turnCount: 1 }),
    };
    expect(of(open(detail).commands, "resumeNarration")).toHaveLength(1);
  });
});

describe("행동 보내기", () => {
  it("다듬은 글이 1자 이상 500자 이하일 때만 보낼 수 있다 (W-PLAY-2)", () => {
    expect(validAction("   ")).toBe(false);
    expect(validAction(" 가 ")).toBe(true);
    expect(validAction("가".repeat(500))).toBe(true);
    expect(validAction("가".repeat(501))).toBe(false);
    const empty = sent(open(), "   ");
    expect(of(empty.commands, "submitAction")).toEqual([]);
  });

  it("보내면 글을 다듬어 싣고 입력창을 비우며 제안 예시가 사라진다 (W-PLAY-2, W-PLAY-11)", () => {
    const { state, commands } = sent(open(), "  문을 연다  ");
    expect(of(commands, "submitAction")).toEqual([
      { type: "submitAction", runId: state.runId, text: "문을 연다" },
    ]);
    expect(state.entries.at(-1)).toEqual({
      kind: "player",
      turnId: null,
      text: "문을 연다",
      delivery: "sending",
    });
    expect(state.draft).toBe("");
    expect(state.showSuggestions).toBe(false);
    expect(stageText(state)).toBe(STAGE_TEXT.submitting);
  });

  it("턴이 처리되는 동안에는 또 보낼 수 없다 (W-PLAY-1)", () => {
    const busy = started(open());
    const again = sent(busy, "또 보낸다");
    expect(of(again.commands, "submitAction")).toHaveLength(1);
    expect(canAct(busy.state.phase)).toBe(false);
    expect(isTurnBusy(busy.state)).toBe(true);
    expect(inputBlockedReason(busy.state)).not.toBeNull();
  });

  it("단계의 글이 대화 기록 끝에 보인다 (W-PLAY-4)", () => {
    const run = started(open());
    expect(stageText(run.state)).toBe(STAGE_TEXT.adjudicating);
    expect(spoken(run.commands)).toContain(STAGE_TEXT.adjudicating);
    const retrying = play(run, server(run.state, { type: "stage", stage: "retrying" }));
    expect(stageText(retrying.state)).toBe(STAGE_TEXT.retrying);
    const narrating = play(retrying, server(run.state, { type: "stage", stage: "narrating" }));
    expect(stageText(narrating.state)).toBe(STAGE_TEXT.narrating);
    const writing = play(narrating, server(run.state, { type: "narration_delta", text: "문이" }));
    expect(stageText(writing.state)).toBeNull();
  });

  it("서술은 글자 그대로 이어 붙인다 (W-PLAY-6, W-PLAY-7)", () => {
    const run = started(open());
    const done = play(
      run,
      server(
        run.state,
        { type: "stage", stage: "narrating" },
        { type: "narration_delta", text: "<b>문</b>이 " },
        { type: "narration_delta", text: " 열린다.\n안은 **어둡다**." },
      ),
    );
    expect(done.state.entries.at(-1)).toEqual({
      kind: "gm",
      turnId: "t1",
      text: "<b>문</b>이  열린다.\n안은 **어둡다**.",
      status: "streaming",
    });
  });

  it("턴이 끝나면 입력창이 열리고 서술 전체를 낭독기에 전한다 (W-PLAY-1, WP-14)", () => {
    const run = started(open());
    const done = play(
      run,
      server(
        run.state,
        { type: "stage", stage: "narrating" },
        { type: "narration_delta", text: "문이 열린다." },
        { type: "turn_completed", turnId: "t1", sessionStatus: "active" },
      ),
    );
    expect(done.state.phase.kind).toBe("idle");
    expect(done.state.summary.turnCount).toBe(1);
    expect(done.state.entries.at(-1)).toMatchObject({ kind: "gm", status: "complete" });
    expect(kinds(done.state)).toEqual(["opening", "player", "gm"]);
    expect(done.state.entries[1]).toMatchObject({ turnId: "t1", delivery: "sent" });
    expect(spoken(done.commands)).toContain("문이 열린다.");
    expect(of(done.commands, "focusInput")).toHaveLength(1);
  });

  it("판정 유형을 상태에 두지 않는다 (W-PLAY-12)", () => {
    const run = started(open());
    expect(JSON.stringify(run.state)).not.toMatch(/allowed|conditional|denied/);
  });

  it("지난 턴에서 늦게 온 사건은 버린다 (WP-1)", () => {
    const run = started(open());
    const stale: PlayEvent = {
      type: "turn_event",
      runId: run.state.runId - 1,
      event: { type: "narration_delta", text: "늦은 글" },
    };
    expect(playReducer(run.state, stale)).toBe(run.state);
    expect(playEffects(run.state, stale)).toEqual([]);
    expect(playReducer(run.state, { type: "stream_ended", runId: run.state.runId - 1 })).toBe(
      run.state,
    );
    expect(playReducer(run.state, { type: "roll_finished", runId: run.state.runId - 1 })).toBe(
      run.state,
    );
  });

  it("결말이면 세션을 다시 받아 결말의 이름을 얻는다 (W-PLAY-8)", () => {
    const run = started(open());
    const done = play(
      run,
      server(run.state, { type: "turn_completed", turnId: "t1", sessionStatus: "completed" }),
    );
    expect(done.state.phase.kind).toBe("ended");
    expect(of(done.commands, "reloadSession")).toEqual([
      { type: "reloadSession", delayMs: 0, reason: "refresh", attempt: 1 },
    ]);
    expect(of(done.commands, "sessionChanged")).toHaveLength(1);
    const loaded = play(done, [
      {
        type: "session_loaded",
        reason: "refresh",
        detail: playedDetail({
          summary: summary({ status: "completed", endingTitle: "방앗간의 비밀" }),
        }),
      },
    ]);
    expect(loaded.state.summary.endingTitle).toBe("방앗간의 비밀");
    expect(spoken(loaded.commands)).toContain("모험이 끝났습니다. 결말: 방앗간의 비밀");
  });
});

describe("굴림의 연출", () => {
  const rolled = (environment = READY, ...rolls: TurnEvent[]): Run => {
    const run = started(open(sessionDetail(), environment));
    return play(run, server(run.state, ...rolls));
  };
  const cards = (state: PlayState): string[] => {
    const entry = state.entries.find((item) => item.kind === "rolls");
    return entry?.kind === "rolls" ? entry.rolls.map((card) => card.display) : [];
  };

  it("굴림은 하나씩 차례로 굴린다 (W-ROLL-3)", () => {
    const run = rolled(READY, { type: "roll", roll: testRoll }, { type: "roll", roll: damageRoll });
    expect(cards(run.state)).toEqual(["rolling", "waiting"]);
    expect(run.state.phase.kind).toBe("rolling");
    expect(of(run.commands, "startRoll")).toHaveLength(1);
    expect(of(run.commands, "startRoll")[0]?.plan.durationMs).toBe(1500);
    const next = play(run, [{ type: "roll_finished", runId: run.state.runId }]);
    expect(cards(next.state)).toEqual(["shown", "rolling"]);
    expect(of(next.commands, "startRoll")).toHaveLength(2);
    const done = play(next, [{ type: "roll_finished", runId: run.state.runId }]);
    expect(cards(done.state)).toEqual(["shown", "shown"]);
    expect(done.state.latestRolls).toEqual([testRoll, damageRoll]);
    expect(revealBusy(done.state)).toBe(false);
  });

  it("연출이 끝나기 전에는 상태와 서술을 보여 주지 않고, 끝나면 받은 차례대로 반영한다 (W-ROLL-3, W-PLAY-5, W-CHANGE-3)", () => {
    const run = rolled(READY, { type: "roll", roll: testRoll });
    const held = play(
      run,
      server(
        run.state,
        { type: "state_updated", state: hurt(7) },
        { type: "stage", stage: "narrating" },
        { type: "narration_delta", text: "늑대가 " },
        { type: "narration_delta", text: "물었다." },
      ),
    );
    expect(held.state.state.character.hp).toBe(visibleState().character.hp);
    expect(kinds(held.state)).toEqual(["opening", "player", "rolls"]);
    expect(held.state.reveal.held).toHaveLength(4);
    const done = play(held, [{ type: "roll_finished", runId: run.state.runId }]);
    expect(kinds(done.state)).toEqual(["opening", "player", "rolls", "changes", "gm"]);
    expect(done.state.state.character.hp).toBe(7);
    expect(done.state.entries.at(-1)).toMatchObject({ text: "늑대가 물었다." });
    expect(done.state.highlights).toEqual(["hp"]);
    expect(done.state.phase.kind).toBe("narrating");
  });

  it("연출이 끝나면 굴림의 글을 낭독기에 전한다 (W-ROLL-8, WP-14)", () => {
    const run = rolled(READY, { type: "roll", roll: testRoll });
    expect(spoken(run.commands).some((text) => text.includes("합계 19"))).toBe(false);
    const done = play(run, [{ type: "roll_finished", runId: run.state.runId }]);
    expect(spoken(done.commands).some((text) => text.includes("합계 19"))).toBe(true);
  });

  it("한 턴의 연출은 6초를 넘기지 않는다. 넘는 굴림은 곧바로 보인다 (W-ROLL-4)", () => {
    const many = Array.from({ length: 5 }, (): TurnEvent => ({ type: "roll", roll: testRoll }));
    let run = rolled(READY, ...many);
    for (let index = 0; index < 4; index += 1) {
      run = play(run, [{ type: "roll_finished", runId: run.state.runId }]);
    }
    expect(of(run.commands, "startRoll")).toHaveLength(4);
    expect(run.state.reveal.spentMs).toBe(6000);
    expect(cards(run.state)).toEqual(["shown", "shown", "shown", "shown", "shown"]);
  });

  it("움직임 줄이기, 가려진 화면, 받지 못한 주사위에서는 연출하지 않는다 (W-ROLL-5, WP-10)", () => {
    for (const environment of [
      { ...READY, dice: "off" },
      { ...READY, dice: "loading" },
      { ...READY, dice: "unavailable" },
      { ...READY, visible: false },
    ] satisfies PlayEnvironment[]) {
      const run = rolled(environment, { type: "roll", roll: testRoll });
      expect(cards(run.state)).toEqual(["shown"]);
      expect(of(run.commands, "startRoll")).toEqual([]);
      expect(run.state.latestRolls).toEqual([testRoll]);
      expect(spoken(run.commands).some((text) => text.includes("합계 19"))).toBe(true);
    }
  });

  it("면 수를 모르는 굴림은 연출하지 않는다 (WP-8)", () => {
    // 면 수가 없던 때에 저장된 굴림
    const legacy: PublicRoll = {
      kind: "amount",
      purpose: "damage",
      dice: [5, 3],
      modifier: 2,
      total: 10,
      critical: true,
    };
    const run = rolled(READY, { type: "roll", roll: legacy });
    expect(cards(run.state)).toEqual(["shown"]);
  });

  it("좁은 화면에서 캐릭터 탭을 보는 동안에는 연출하지 않고 대화 탭에 새 내용을 표시한다 (WP-13)", () => {
    const start = started(open(sessionDetail(), { ...READY, narrow: true }));
    const onSheet = play(start, [{ type: "tab_selected", tab: "sheet" }]);
    const run = play(onSheet, server(start.state, { type: "roll", roll: testRoll }));
    expect(cards(run.state)).toEqual(["shown"]);
    expect(run.state.chatUnread).toBe(true);
    expect(run.state.narrowTab).toBe("sheet");
    const back = play(run, [{ type: "tab_selected", tab: "chat" }]);
    expect(back.state.chatUnread).toBe(false);
  });

  it("넓은 화면에서는 새 내용을 표시하지 않는다 (WP-13)", () => {
    const run = rolled(READY, { type: "roll", roll: npcRoll });
    expect(run.state.chatUnread).toBe(false);
  });

  it("건너뛰면 남은 굴림이 모두 보이고 붙잡은 것이 반영된다 (W-ROLL-6)", () => {
    const run = rolled(READY, { type: "roll", roll: testRoll }, { type: "roll", roll: damageRoll });
    const held = play(run, server(run.state, { type: "state_updated", state: hurt(3) }));
    const skipped = play(held, [{ type: "skip_rolls" }]);
    expect(cards(skipped.state)).toEqual(["shown", "shown"]);
    expect(of(skipped.commands, "skipRolls")).toHaveLength(1);
    expect(skipped.state.state.character.hp).toBe(3);
    expect(kinds(skipped.state)).toEqual(["opening", "player", "rolls", "changes"]);
    expect(play(skipped, [{ type: "skip_rolls" }]).commands).toHaveLength(skipped.commands.length);
  });

  it("연출하는 동안 턴이 끝나도 연출이 끝난 뒤에 입력창이 열린다 (W-ROLL-3)", () => {
    const run = rolled(READY, { type: "roll", roll: testRoll });
    const held = play(
      run,
      server(
        run.state,
        { type: "narration_delta", text: "성공이다." },
        { type: "turn_completed", turnId: "t1", sessionStatus: "active" },
      ),
    );
    expect(canAct(held.state.phase)).toBe(false);
    // 스트림이 닫혀도 끊긴 것으로 보지 않는다
    const closed = play(held, [{ type: "stream_ended", runId: run.state.runId }]);
    expect(of(closed.commands, "reloadSession")).toEqual([]);
    const done = play(closed, [{ type: "roll_finished", runId: run.state.runId }]);
    expect(done.state.phase.kind).toBe("idle");
    expect(done.state.reveal).toEqual({ spentMs: 0, held: [] });
  });
});

describe("상태의 변화", () => {
  it("변화가 있으면 변화 줄과 강조를 만들고 잠깐 뒤에 강조를 지운다 (W-CHANGE-1, W-STATE-4)", () => {
    const run = started(open());
    const changed = play(run, server(run.state, { type: "state_updated", state: hurt(7) }));
    expect(changed.state.entries.at(-1)).toEqual({
      kind: "changes",
      turnId: "t1",
      lines: ["HP 11 → 7"],
    });
    const clear = of(changed.commands, "clearHighlights")[0];
    expect(clear).toMatchObject({ delayMs: 2000, token: changed.state.highlightToken });
    expect(spoken(changed.commands)).toContain("HP 11에서 7");
    const stale = playReducer(changed.state, { type: "highlights_expired", token: -1 });
    expect(stale.highlights).toEqual(["hp"]);
    const cleared = playReducer(changed.state, {
      type: "highlights_expired",
      token: changed.state.highlightToken,
    });
    expect(cleared.highlights).toEqual([]);
  });

  it("변화가 없으면 아무것도 넣지 않는다 (W-CHANGE-3)", () => {
    const run = started(open());
    const same = play(run, server(run.state, { type: "state_updated", state: visibleState() }));
    expect(kinds(same.state)).toEqual(["opening", "player"]);
  });

  it("고를 주문이 생기면 띠가 남고, 턴이 처리되는 중에는 누를 수 없다 (W-PLAY-13)", () => {
    const run = started(open());
    const leveled = visibleState({ character: sheet({ pendingSpellPicks: 1 }) });
    const during = play(run, server(run.state, { type: "state_updated", state: leveled }));
    expect(canChooseSpells(during.state)).toBe(false);
    const done = play(
      during,
      server(run.state, { type: "turn_completed", turnId: "t1", sessionStatus: "active" }),
    );
    expect(done.state.spellChoiceAvailable).toBe(true);
    expect(canChooseSpells(done.state)).toBe(true);
    // 행동을 막지 않는다
    expect(canSubmit({ ...done.state, draft: "간다" })).toBe(true);
  });
});

describe("주문 고르기 (W-PLAY-13)", () => {
  const offer = { picks: 1, maxSpellLevel: 1, candidates: [] };
  const withChoice = (): Run =>
    open(playedDetail({ state: visibleState({ character: sheet({ pendingSpellPicks: 1 }) }) }));

  it("띠를 누르면 후보를 받으려고 세션을 다시 받고, 받으면 창이 열린다", () => {
    const asked = play(withChoice(), [{ type: "spell_choice_requested" }]);
    expect(of(asked.commands, "reloadSession")).toEqual([
      { type: "reloadSession", delayMs: 0, reason: "spell_offer", attempt: 1 },
    ]);
    const opened = play(asked, [
      {
        type: "session_loaded",
        reason: "spell_offer",
        detail: playedDetail({
          state: visibleState({ character: sheet({ pendingSpellPicks: 1 }) }),
          spellChoice: offer,
        }),
      },
    ]);
    expect(opened.state.spellDialog).toMatchObject({ status: "open", offer });
    const submitted = play(opened, [{ type: "spells_submitted", spellIds: ["shield"] }]);
    expect(of(submitted.commands, "chooseSpells")).toEqual([
      { type: "chooseSpells", spellIds: ["shield"] },
    ]);
    // 보내는 동안에는 닫히지 않는다
    expect(playReducer(submitted.state, { type: "spell_choice_closed" }).spellDialog.status).toBe(
      "submitting",
    );
    const failed = play(submitted, [
      { type: "spells_failed", error: err("invalid_input", "고를 수 없는 주문") },
    ]);
    expect(failed.state.spellDialog).toMatchObject({ status: "open" });
    expect(failed.state.spellDialog.error?.message).toBe("고를 수 없는 주문");
    const closed = playReducer(failed.state, { type: "spell_choice_closed" });
    expect(closed.spellDialog.status).toBe("closed");
  });

  it("고른 뒤 다시 받은 세션에 고를 것이 없으면 띠가 사라진다", () => {
    const done = play(withChoice(), [
      { type: "session_loaded", reason: "refresh", detail: playedDetail() },
    ]);
    expect(done.state.spellChoiceAvailable).toBe(false);
  });

  it("고를 것이 없다는 답이면 창을 닫고 세션을 다시 받는다", () => {
    const base = withChoice();
    const submitting: PlayState = {
      ...base.state,
      spellDialog: { status: "submitting", offer, error: null },
    };
    const next = step(submitting, {
      type: "spells_failed",
      error: err("no_spell_choice", "없음"),
    });
    expect(next.state.spellDialog.status).toBe("closed");
    expect(of(next.commands, "reloadSession")).toHaveLength(1);
    const busy = step(submitting, {
      type: "spells_failed",
      error: err("turn_in_progress", "처리 중"),
    });
    expect(busy.state.inputNotice).not.toBeNull();
  });

  it("후보를 받지 못하면 창을 열지 않고 알린다", () => {
    const asked = play(withChoice(), [{ type: "spell_choice_requested" }]);
    const failed = play(asked, [
      {
        type: "session_load_failed",
        reason: "spell_offer",
        attempt: 1,
        error: err("internal", "닿지 못함", true),
      },
    ]);
    expect(failed.state.spellDialog.status).toBe("closed");
    expect(failed.state.inputNotice).not.toBeNull();
    expect(failed.state.phase.kind).toBe("idle");
  });
});

describe("실패", () => {
  it("스트림 전의 거절은 글을 대화 기록에서 빼고 입력창에 되돌린다 (W-FAIL-1)", () => {
    const run = sent(open());
    const rejected = play(run, [
      {
        type: "stream_rejected",
        runId: run.state.runId,
        error: err("key_missing", "API 키를 먼저 등록해 주세요."),
      },
    ]);
    expect(kinds(rejected.state)).toEqual(["opening"]);
    expect(rejected.state.draft).toBe("문을 연다");
    expect(rejected.state.inputNotice).toBe("API 키를 먼저 등록해 주세요.");
    expect(rejected.state.phase.kind).toBe("idle");
    expect(rejected.state.showSuggestions).toBe(true);
    expect(of(rejected.commands, "reloadSession")).toEqual([]);
  });

  it("서버의 상태와 어긋난 거절이면 세션을 다시 받는다 (W-BOUND-5)", () => {
    for (const code of ["turn_in_progress", "narration_pending", "session_completed"] as const) {
      const run = sent(open());
      const rejected = play(run, [
        { type: "stream_rejected", runId: run.state.runId, error: err(code, "어긋남") },
      ]);
      expect(of(rejected.commands, "reloadSession")).toEqual([
        { type: "reloadSession", delayMs: 0, reason: "refresh", attempt: 1 },
      ]);
      expect(rejected.state.draft).toBe("문을 연다");
    }
  });

  it("다시 보낼 수 있는 실패면 '보내지 못함'으로 표시하고 입력창이 열린다 (W-FAIL-2, W-FAIL-6)", () => {
    const run = started(open());
    const failed = play(
      run,
      server(run.state, { type: "turn_failed", reason: "ruling_rejected", retry: "resend_action" }),
    );
    expect(failed.state.phase).toEqual({ kind: "failed", reason: "ruling_rejected" });
    expect(failed.state.entries.at(-1)).toEqual({
      kind: "player",
      turnId: null,
      text: "문을 연다",
      delivery: "failed",
    });
    expect(canAct(failed.state.phase)).toBe(true);
    expect(of(failed.commands, "announce").at(-1)).toEqual({
      type: "announce",
      text: FAILURE_REASON_TEXT.ruling_rejected,
      urgency: "assertive",
    });
  });

  it("실패한 행동을 스스로 다시 보내지 않는다 (W-FAIL-3)", () => {
    const run = started(open());
    const failed = play(
      run,
      server(run.state, { type: "turn_failed", reason: "gm_unavailable", retry: "resend_action" }),
    );
    expect(of(failed.commands, "submitAction")).toHaveLength(1);
    const again = play(failed, [{ type: "resend" }]);
    expect(of(again.commands, "submitAction")).toHaveLength(2);
    expect(of(again.commands, "submitAction")[1]?.text).toBe("문을 연다");
    expect(again.state.entries.filter((entry) => entry.kind === "player")).toHaveLength(1);
  });

  it("'보내지 못함'은 하나뿐이고 새 글을 보내거나 고쳐 쓰면 사라진다 (W-FAIL-4)", () => {
    const run = started(open());
    const failed = play(
      run,
      server(run.state, { type: "turn_failed", reason: "gm_declined", retry: "resend_action" }),
    );
    const edited = play(failed, [{ type: "edit_failed" }]);
    expect(kinds(edited.state)).toEqual(["opening"]);
    expect(edited.state.draft).toBe("문을 연다");
    expect(edited.state.phase.kind).toBe("idle");
    const fresh = sent(failed, "창문으로 간다");
    const players = fresh.state.entries.filter((entry) => entry.kind === "player");
    expect(players).toEqual([
      { kind: "player", turnId: null, text: "창문으로 간다", delivery: "sending" },
    ]);
    expect(play(open(), [{ type: "resend" }, { type: "edit_failed" }]).commands).toEqual([]);
  });

  it("판정 단계의 키 문제면 키 설정을 안내하고 입력창이 열린다 (W-FAIL-5)", () => {
    const run = started(open());
    const failed = play(
      run,
      server(run.state, { type: "turn_failed", reason: "key_invalid", retry: "fix_key" }),
    );
    expect(failed.state.phase).toEqual({
      kind: "needs_key",
      reason: "key_invalid",
      then: "resend",
    });
    expect(failed.state.entries.at(-1)).toMatchObject({ delivery: "failed" });
    expect(inputBlockedReason(failed.state)).toBeNull();
  });

  it("서술 단계의 키 문제면 입력창이 막히고 자동으로 다시 받지 않는다 (W-FAIL-5, W-RESUME-3)", () => {
    const run = started(open());
    const failed = play(
      run,
      server(
        run.state,
        { type: "state_updated", state: hurt(7) },
        { type: "stage", stage: "narrating" },
        { type: "turn_failed", reason: "key_invalid", retry: "fix_key" },
      ),
    );
    expect(failed.state.phase).toEqual({
      kind: "needs_key",
      reason: "key_invalid",
      then: "resume",
    });
    expect(failed.state.pendingTurnId).toBe("t1");
    expect(of(failed.commands, "resumeNarration")).toEqual([]);
    expect(inputBlockedReason(failed.state)).not.toBeNull();
    expect(failed.state.entries.at(-1)).toMatchObject({ kind: "gm", status: "interrupted" });
  });
});

describe("서술 다시 받기", () => {
  const interrupted = (): Run => {
    const run = started(open());
    return play(
      run,
      server(
        run.state,
        { type: "state_updated", state: hurt(7) },
        { type: "stage", stage: "narrating" },
        { type: "narration_delta", text: "늑대가" },
        { type: "turn_failed", reason: "gm_unavailable", retry: "resume_narration" },
      ),
    );
  };

  it("서술이 끊기면 자동으로 한 번 다시 받고 입력창은 막혀 있다 (W-RESUME-1, W-RESUME-2)", () => {
    const run = interrupted();
    expect(of(run.commands, "resumeNarration")).toEqual([
      { type: "resumeNarration", runId: run.state.runId, turnId: "t1" },
    ]);
    expect(run.state.phase).toMatchObject({ kind: "interrupted", resuming: true });
    expect(inputBlockedReason(run.state)).not.toBeNull();
    expect(isTurnBusy(run.state)).toBe(true);
  });

  it("다시 받기가 시작되면 끊겼던 글을 지우고 새 글로 채운다. 굴림과 상태는 다시 하지 않는다 (W-RESUME-4)", () => {
    const run = interrupted();
    const resumed = play(
      run,
      server(
        run.state,
        { type: "turn_started", turnId: "t1" },
        { type: "roll", roll: testRoll },
        { type: "state_updated", state: hurt(7) },
        { type: "stage", stage: "narrating" },
        { type: "narration_delta", text: "늑대가 물러난다." },
        { type: "turn_completed", turnId: "t1", sessionStatus: "active" },
      ),
    );
    expect(kinds(resumed.state)).toEqual(["opening", "player", "changes", "gm"]);
    expect(resumed.state.entries.at(-1)).toEqual({
      kind: "gm",
      turnId: "t1",
      text: "늑대가 물러난다.",
      status: "complete",
    });
    expect(of(resumed.commands, "startRoll")).toEqual([]);
    expect(resumed.state.phase.kind).toBe("idle");
    expect(resumed.state.pendingTurnId).toBeNull();
    expect(resumed.state.summary.turnCount).toBe(1);
  });

  it("자동으로 받은 것도 끊기면 그 뒤로는 플레이어가 누를 때만 부른다 (W-RESUME-2)", () => {
    const run = interrupted();
    const again = play(
      run,
      server(run.state, {
        type: "turn_failed",
        reason: "gm_unavailable",
        retry: "resume_narration",
      }),
    );
    expect(of(again.commands, "resumeNarration")).toHaveLength(1);
    expect(again.state.phase).toMatchObject({ kind: "interrupted", resuming: false });
    expect(stageText(again.state)).toBeNull();
    const pressed = play(again, [{ type: "resume_requested" }]);
    expect(of(pressed.commands, "resumeNarration")).toHaveLength(2);
    // 받는 중에 또 누르면 부르지 않는다
    expect(play(pressed, [{ type: "resume_requested" }]).commands).toHaveLength(
      pressed.commands.length,
    );
  });

  it("다시 받을 것이 없다는 답이면 세션을 다시 받아 그린다 (W-RESUME-5)", () => {
    const run = interrupted();
    const rejected = play(run, [
      {
        type: "stream_rejected",
        runId: run.state.runId,
        error: err("nothing_to_resume", "없음"),
      },
    ]);
    expect(of(rejected.commands, "reloadSession")).toEqual([
      { type: "reloadSession", delayMs: 0, reason: "refresh", attempt: 1 },
    ]);
    const loaded = play(rejected, [
      { type: "session_loaded", reason: "refresh", detail: playedDetail() },
    ]);
    expect(loaded.state.phase.kind).toBe("idle");
    expect(loaded.state.pendingTurnId).toBeNull();
  });

  it("다시 받기가 다른 까닭으로 거절되면 까닭을 보이고 누를 수 있게 둔다 (W-RESUME-1)", () => {
    const run = interrupted();
    const rejected = play(run, [
      {
        type: "stream_rejected",
        runId: run.state.runId,
        error: err("key_missing", "API 키를 먼저 등록해 주세요."),
      },
    ]);
    expect(rejected.state.phase).toEqual({
      kind: "interrupted",
      reason: null,
      resuming: false,
      note: "API 키를 먼저 등록해 주세요.",
    });
  });

  it("세션을 다시 받아도 같은 턴을 자동으로 또 부르지 않는다 (W-RESUME-2)", () => {
    const first = open(interruptedDetail());
    const failed = play(
      first,
      server(first.state, {
        type: "turn_failed",
        reason: "gm_unavailable",
        retry: "resume_narration",
      }),
    );
    const reloaded = play(failed, [
      { type: "session_loaded", reason: "refresh", detail: interruptedDetail() },
    ]);
    expect(of(reloaded.commands, "resumeNarration")).toHaveLength(1);
    expect(reloaded.state.phase).toMatchObject({ kind: "interrupted", resuming: false });
  });
});

describe("끊긴 스트림의 복구 (WP-6)", () => {
  const lost = (): Run => {
    const run = started(open(sessionDetail(), READY));
    const rolling = play(run, server(run.state, { type: "roll", roll: testRoll }));
    return play(rolling, [{ type: "stream_ended", runId: run.state.runId }]);
  };
  const failLoad = (attempt: number): PlayEvent => ({
    type: "session_load_failed",
    reason: "reconcile",
    attempt,
    error: err("internal", "닿지 못함", true),
  });

  it("완료도 실패도 없이 끝나면 1초 뒤에 세션을 다시 받는다 (W-FAIL-7)", () => {
    const run = lost();
    expect(run.state.phase).toEqual({ kind: "reconnecting", attempt: 1 });
    expect(of(run.commands, "reloadSession")).toEqual([
      { type: "reloadSession", delayMs: 1000, reason: "reconcile", attempt: 1 },
    ]);
    expect(of(run.commands, "skipRolls")).toHaveLength(1);
    expect(stageText(run.state)).toBe(STAGE_TEXT.reconnecting);
    expect(inputBlockedReason(run.state)).not.toBeNull();
  });

  it("다시 받기가 실패하면 1초, 2초, 4초 뒤에 다시 하고, 네 번 모두 실패하면 '다시 연결'을 보인다", () => {
    let run = lost();
    for (const attempt of [1, 2, 3]) run = play(run, [failLoad(attempt)]);
    expect(of(run.commands, "reloadSession").map((command) => command.delayMs)).toEqual([
      1000, 1000, 2000, 4000,
    ]);
    expect(run.state.phase).toEqual({ kind: "reconnecting", attempt: 4 });
    const done = play(run, [failLoad(4)]);
    expect(done.state.phase.kind).toBe("disconnected");
    expect(of(done.commands, "reloadSession")).toHaveLength(4);
    const retried = play(done, [{ type: "reconnect_requested" }]);
    expect(of(retried.commands, "reloadSession").at(-1)).toEqual({
      type: "reloadSession",
      delayMs: 0,
      reason: "reconcile",
      attempt: 1,
    });
    expect(play(open(), [{ type: "reconnect_requested" }]).commands).toEqual([]);
  });

  it("다시 받은 세션에 그 턴이 없으면 글을 '보내지 못함'으로 되돌린다", () => {
    const loaded = play(lost(), [
      { type: "session_loaded", reason: "reconcile", detail: sessionDetail() },
    ]);
    expect(loaded.state.phase).toEqual({ kind: "failed", reason: "gm_unavailable" });
    expect(loaded.state.entries.at(-1)).toEqual({
      kind: "player",
      turnId: null,
      text: "문을 연다",
      delivery: "failed",
    });
    expect(of(loaded.commands, "submitAction")).toHaveLength(1);
  });

  it("턴 번호를 받기 전에 끊겼어도 서버의 턴 수로 닿았는지 안다", () => {
    const run = sent(open());
    const ended = play(run, [{ type: "stream_ended", runId: run.state.runId }]);
    const arrived = play(ended, [
      { type: "session_loaded", reason: "reconcile", detail: playedDetail() },
    ]);
    expect(arrived.state.phase.kind).toBe("idle");
    expect(
      arrived.state.entries.some((entry) => entry.kind === "player" && entry.delivery === "failed"),
    ).toBe(false);
    const missing = play(ended, [
      { type: "session_loaded", reason: "reconcile", detail: sessionDetail() },
    ]);
    expect(missing.state.phase.kind).toBe("failed");
  });

  it("그 턴이 있고 서술이 끊겨 있으면 자동으로 한 번 다시 받는다. 덮을 때는 연출도 변화 줄도 없다 (W-CHANGE-4, W-BOUND-5)", () => {
    const detail = sessionDetail({
      summary: summary({ turnCount: 1 }),
      transcript: [
        opening,
        { role: "player", turnId: "t1", text: "문을 연다" },
        { role: "gm", turnId: "t1", text: "", rolls: [testRoll], complete: false },
      ],
      state: hurt(7),
      pendingTurnId: "t1",
    });
    const loaded = play(lost(), [{ type: "session_loaded", reason: "reconcile", detail }]);
    expect(of(loaded.commands, "resumeNarration")).toHaveLength(1);
    expect(kinds(loaded.state)).toEqual(["opening", "player", "rolls", "gm"]);
    expect(loaded.state.state.character.hp).toBe(7);
    expect(loaded.state.highlights).toEqual([]);
    expect(of(loaded.commands, "startRoll")).toHaveLength(1);
    expect(loaded.state.latestRolls).toEqual([testRoll]);
  });

  it("그 턴이 다 끝나 있으면 받은 그대로 그린다", () => {
    const detail = sessionDetail({
      summary: summary({ turnCount: 1 }),
      transcript: [
        opening,
        { role: "player", turnId: "t1", text: "문을 연다" },
        { role: "gm", turnId: "t1", text: "문이 열린다.", rolls: [], complete: true },
      ],
    });
    const loaded = play(lost(), [{ type: "session_loaded", reason: "reconcile", detail }]);
    expect(loaded.state.phase.kind).toBe("idle");
    expect(loaded.state.entries.at(-1)).toMatchObject({ kind: "gm", status: "complete" });
    expect(loaded.state.draft).toBe("");
  });
});

describe("화면의 조건과 입력", () => {
  it("제안 예시를 고르면 입력창에 채우고 보내지는 않는다 (W-PLAY-11)", () => {
    const picked = play(open(), [{ type: "suggestion_picked", text: "주변을 자세히 살펴본다." }]);
    expect(picked.state.draft).toBe("주변을 자세히 살펴본다.");
    expect(of(picked.commands, "submitAction")).toEqual([]);
    expect(of(picked.commands, "focusInput")).toHaveLength(1);
  });

  it("주사위의 상태, 보임, 폭이 바뀌면 그대로 담는다 (WP-10)", () => {
    const { state } = open();
    expect(playReducer(state, { type: "dice_status", status: "unavailable" }).dice).toBe(
      "unavailable",
    );
    expect(playReducer(state, { type: "visibility", visible: false }).visible).toBe(false);
    expect(playReducer(state, { type: "layout", narrow: true }).narrow).toBe(true);
  });

  it("입력창이 막힌 까닭을 단계마다 적는다 (W-RESUME-1)", () => {
    const { state } = open();
    const reasons = (
      [
        { kind: "needs_key", reason: "key_invalid", then: "resume" },
        { kind: "disconnected" },
        { kind: "ended" },
        { kind: "narrating" },
      ] as const
    ).map((phase) => inputBlockedReason({ ...state, phase }));
    expect(new Set(reasons).size).toBe(4);
    expect(reasons.every((reason) => reason !== null)).toBe(true);
  });
});
