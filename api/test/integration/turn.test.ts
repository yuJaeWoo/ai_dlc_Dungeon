import type { SessionDetail, TurnEvent } from "@aidlc-dungeon/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { eventTypes, gate, TestApp, until } from "../helpers/app.js";
import { checks, INVALID, ops, output } from "../helpers/gm.js";
import { requestText } from "../fakes/fake-llm-client.js";

let t: TestApp;
let session: SessionDetail;
let id: string;

beforeEach(async () => {
  t = await TestApp.create();
  const character = await t.createCharacter();
  session = await t.startSession(character.id);
  id = session.summary.id;
});
afterEach(async () => {
  await t.close();
});

function last<T extends TurnEvent["type"]>(
  events: TurnEvent[],
  type: T,
): Extract<TurnEvent, { type: T }> {
  const found = events.filter((event) => event.type === type).at(-1);
  if (found === undefined)
    throw new Error(`${type} 이벤트가 없다: ${eventTypes(events).join(", ")}`);
  return found as Extract<TurnEvent, { type: T }>;
}

async function stored(): Promise<{
  turns: number;
  turnCount: number;
  locked: boolean;
  state: string;
  status: string;
}> {
  const row = await t.prisma.session.findUniqueOrThrow({ where: { id } });
  return {
    turns: await t.prisma.turn.count({ where: { sessionId: id } }),
    turnCount: row.turnCount,
    locked: row.lockToken !== null,
    state: JSON.stringify(row.state),
    status: row.status,
  };
}

describe("행동을 받는 조건", () => {
  it("A-TURN-3: 글은 다듬은 뒤 1자 이상 500자 이하여야 한다", async () => {
    for (const body of [
      { text: "" },
      { text: "   \n " },
      { text: "가".repeat(501) },
      {},
      { text: 5 },
      { text: "문", extra: 1 },
    ]) {
      const response = await t.turn(`/sessions/${id}/turns`, body);
      expect(response.status, JSON.stringify(body).slice(0, 30)).toBe(400);
      expect(response.body).toMatchObject({ code: "invalid_input" });
    }
    expect(t.llm.callsOf("adjudicate")).toHaveLength(0);
    expect((await stored()).locked).toBe(false);

    t.llm.rule(output()).say("그렇게 된다.");
    const ok = await t.act(id, `  ${"가".repeat(500)}  `);
    expect(last(ok.events, "turn_completed").sessionStatus).toBe("active");
    const turn = await t.prisma.turn.findFirstOrThrow({ where: { sessionId: id } });
    expect(turn.playerText).toBe("가".repeat(500));
  });

  it("A-TURN-1: 없는 세션은 찾을 수 없다고 답한다", async () => {
    const response = await t.act("no-such-session", "문을 연다");
    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ code: "not_found" });
  });

  it("A-TURN-2: 한 세션에서 동시에 처리되는 턴은 하나다", async () => {
    const door = gate();
    t.llm.rule(output()).say({ text: "문이 열린다.", gate: door.promise });
    const first = t.act(id, "문을 연다");
    void first.catch(() => undefined);
    await until(() => t.llm.callsOf("narrate").length === 2);

    const second = await t.act(id, "창문을 연다");
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({ code: "turn_in_progress" });

    door.open();
    expect(last((await first).events, "turn_completed").sessionStatus).toBe("active");
    expect(await stored()).toMatchObject({ turns: 1, locked: false });
    expect(t.llm.callsOf("adjudicate")).toHaveLength(1);
  });
});

describe("판정의 통과와 재요청", () => {
  it("A-TURN-4: 통과하지 못하면 위반을 붙여 한 번 다시 요청한다", async () => {
    t.llm
      .rule(INVALID, ops({ op: "set_location", locationId: "mill_ground" }))
      .say("안으로 들어선다.");
    const turn = await t.act(id, "안으로 들어간다");
    expect(eventTypes(turn.events)).toEqual([
      "turn_started",
      "stage:adjudicating",
      "stage:retrying",
      "state_updated",
      "stage:narrating",
      "narration_delta",
      "narration_delta",
      "turn_completed",
    ]);
    const [first, second] = t.llm.callsOf("adjudicate");
    expect(requestText(first!.request)).not.toContain("## 위반");
    const retry = requestText(second!.request);
    expect(retry).toContain("## 앞서 낸 판정 (규칙에 맞지 않아 돌려보냄)");
    expect(retry).toContain("dragon");
    expect(retry).toContain("operations[0]");
    const row = await t.prisma.turn.findFirstOrThrow({ where: { sessionId: id } });
    expect(row.attempts).toBe(2);
    expect(last(turn.events, "state_updated").state.location.id).toBe("mill_ground");
  });

  it("A-TURN-4, A-TURN-6: 두 번째도 통과하지 못하면 실패하고 아무것도 남지 않는다", async () => {
    const before = await stored();
    t.llm.rule(INVALID, INVALID);
    const turn = await t.act(id, "용을 부른다");
    expect(eventTypes(turn.events)).toEqual([
      "turn_started",
      "stage:adjudicating",
      "stage:retrying",
      "turn_failed",
    ]);
    expect(last(turn.events, "turn_failed")).toMatchObject({
      reason: "ruling_rejected",
      retry: "resend_action",
    });
    expect(await stored()).toEqual(before);
    expect(t.llm.callsOf("narrate")).toHaveLength(1); // 첫 장면뿐

    // 통과하지 못한 판정은 로그에 따로 남는다 (AP-22)
    const rejected = t.logLines("ruling_rejected");
    expect(rejected).toHaveLength(2);
    expect(rejected[0]).toMatchObject({ attempt: 1, sessionId: id });
    expect(JSON.stringify(rejected[0]?.["violations"])).toContain("dragon");

    // 같은 행동을 다시 보낼 수 있다
    t.llm.rule(output()).say("아무 일도 일어나지 않는다.");
    expect(last((await t.act(id, "용을 부른다")).events, "turn_completed").sessionStatus).toBe(
      "active",
    );
  });

  it("A-TURN-5: 모양이 틀린 출력, 잘린 출력, 닫힌 장면의 이름은 모두 통과하지 못한 판정이다", async () => {
    const cases = [
      { value: { ruling: { kind: "maybe" }, narrationHint: "x" } },
      { failure: "malformed" as const },
      ops({ op: "meet_npc", npcId: "herbalist" }),
      ops({ op: "set_flag", key: "herbalist_found", value: true }),
    ];
    for (const [index, bad] of cases.entries()) {
      t.llm.rule(bad, output()).say("그렇게 된다.");
      const turn = await t.act(id, `시도 ${index}`);
      expect(eventTypes(turn.events), `경우 ${index}`).toContain("stage:retrying");
      expect(last(turn.events, "turn_completed").sessionStatus).toBe("active");
    }
    const retry = requestText(t.llm.callsOf("adjudicate").at(-3)!.request);
    expect(retry).toContain("아직 열리지 않은");
  });

  it("A-TURN-16: 다시 보는 턴은 같은 세션의 턴이어야 한다", async () => {
    t.llm.rule(output({ kind: "denied" })).say("안 된다.");
    const first = await t.act(id, "날아오른다");
    const firstId = last(first.events, "turn_started").turnId;

    t.llm
      .rule(
        output({ revisesTurnId: "turn-of-another-session" }),
        output({ revisesTurnId: firstId }),
      )
      .say("다시 보니 그럴 만하다.");
    const second = await t.act(id, "밧줄이 있으니 오를 수 있지 않나?");
    expect(eventTypes(second.events)).toContain("stage:retrying");
    expect(requestText(t.llm.callsOf("adjudicate").at(-1)!.request)).toContain(
      "이 모험에 없는 턴이다",
    );
    // 지난 턴의 id가 판정자의 입력에 있어, 가리킬 수 있다
    expect(requestText(t.llm.callsOf("adjudicate").at(-1)!.request)).toContain(
      `"turn_id":"${firstId}"`,
    );
    // 서술자는 재검토한 턴임을 안다
    expect(requestText(t.llm.callsOf("narrate").at(-1)!.request)).toContain('"revised":true');
    expect(await stored()).toMatchObject({ turns: 2 });
  });
});

describe("실패한 턴", () => {
  it("A-TURN-6, A-TURN-15: 판정 단계의 실패는 아무것도 남기지 않고, 이유와 할 일을 알린다", async () => {
    const before = await stored();
    const cases = [
      ["key_invalid", "key_invalid", "fix_key"],
      ["key_limit", "key_limit", "resend_action"],
      ["gm_unavailable", "gm_unavailable", "resend_action"],
      ["gm_declined", "gm_declined", "resend_action"],
      ["internal", "internal", "resend_action"],
    ] as const;
    for (const [failure, reason, retry] of cases) {
      t.llm.rule({ failure });
      const turn = await t.act(id, "문을 연다");
      expect(eventTypes(turn.events)).toEqual([
        "turn_started",
        "stage:adjudicating",
        "turn_failed",
      ]);
      expect(last(turn.events, "turn_failed")).toEqual({ type: "turn_failed", reason, retry });
      expect(await stored()).toEqual(before);
    }
    expect(t.logLines("turn").map((line) => line["failure"])).toEqual(
      cases.map(([, reason]) => reason),
    );
  });

  it("A-TURN-10: 서술이 실패해도 확정된 결과는 그대로다", async () => {
    t.llm
      .rule(ops({ op: "set_location", locationId: "mill_ground" }))
      .say({ failure: "gm_unavailable", after: "안으로" });
    const turn = await t.act(id, "안으로 들어간다");
    expect(eventTypes(turn.events)).toEqual([
      "turn_started",
      "stage:adjudicating",
      "state_updated",
      "stage:narrating",
      "narration_delta",
      "turn_failed",
    ]);
    expect(last(turn.events, "turn_failed")).toMatchObject({
      reason: "gm_unavailable",
      retry: "resume_narration",
    });
    const turnId = last(turn.events, "turn_started").turnId;

    const detail = await t.openSession(id);
    expect(detail.pendingTurnId).toBe(turnId);
    expect(detail.state.location.id).toBe("mill_ground");
    // 먼저 보낸 조각은 저장하지 않는다
    expect(detail.transcript.at(-1)).toMatchObject({ role: "gm", text: "", complete: false });
    expect(await stored()).toMatchObject({ turns: 1, turnCount: 1, locked: false });

    // 서술이 끊긴 턴이 있으면 새 행동을 받지 않는다 (A-TURN-1)
    const blocked = await t.act(id, "둘러본다");
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({ code: "narration_pending" });
  });

  it("A-TURN-11, A-TURN-12: 서술 다시 받기는 서술자만 다시 부르고, 처음부터 다시 쓴다", async () => {
    t.setDice([17]);
    t.llm
      .rule(
        checks({
          type: "check",
          label: "문 살피기",
          ability: "wis",
          proficiency: { kind: "skill", skill: "perception" },
          difficulty: 10,
          mode: "normal",
          onSuccess: [{ op: "set_location", locationId: "mill_ground" }],
          onFailure: [],
        }),
      )
      .say({ failure: "key_limit", after: "문이" });
    const failed = await t.act(id, "문을 살피고 들어간다");
    expect(last(failed.events, "turn_failed")).toMatchObject({
      reason: "key_limit",
      retry: "resume_narration",
    });
    const turnId = last(failed.events, "turn_started").turnId;
    const before = await stored();

    t.llm.say("문이 삐걱이며 열린다.");
    const resumed = await t.turn(`/sessions/${id}/turns/${turnId}/narration`);
    expect(eventTypes(resumed.events)).toEqual([
      "turn_started",
      "stage:narrating",
      "narration_delta",
      "narration_delta",
      "turn_completed",
    ]);
    expect(last(resumed.events, "turn_started").turnId).toBe(turnId);
    // 판정자도 주사위도 다시 부르지 않았다
    expect(t.llm.callsOf("adjudicate")).toHaveLength(1);
    expect((await stored()).state).toBe(before.state);

    const detail = await t.openSession(id);
    expect(detail.pendingTurnId).toBeNull();
    const gm = detail.transcript.at(-1);
    expect(gm).toMatchObject({ role: "gm", text: "문이 삐걱이며 열린다.", complete: true });
    expect(gm?.role === "gm" && gm.rolls[0]).toMatchObject({ dice: [17] });
    // 다시 받은 서술자의 입력은 같은 "일어난 일"이다
    const [, firstTry, secondTry] = t.llm.callsOf("narrate");
    expect(requestText(secondTry!.request)).toBe(requestText(firstTry!.request));

    // 다시 받을 것이 없으면 거절한다
    const again = await t.turn(`/sessions/${id}/turns/${turnId}/narration`);
    expect(again.body).toMatchObject({ code: "nothing_to_resume" });
    const unknown = await t.turn(`/sessions/${id}/turns/no-such-turn/narration`);
    expect(unknown.status).toBe(404);
  });

  it("A-TURN-10: 서술이 한 글자도 오지 않으면 실패로 다룬다", async () => {
    t.llm.rule(output()).say("");
    const turn = await t.act(id, "문을 연다");
    expect(last(turn.events, "turn_failed")).toMatchObject({
      reason: "gm_unavailable",
      retry: "resume_narration",
    });
  });

  it("AP-5: 서술이 길이 제한에 걸리면 받은 데까지를 서술로 저장한다", async () => {
    t.llm.rule(output()).say({ text: "문이 열리고 그 너머에는", truncated: true });
    const turn = await t.act(id, "문을 연다");
    expect(last(turn.events, "turn_completed").sessionStatus).toBe("active");
    expect((await t.openSession(id)).transcript.at(-1)).toMatchObject({
      text: "문이 열리고 그 너머에는",
      complete: true,
    });
  });

  it("A-TURN-15: 처리 중에 예상하지 못한 오류가 나도 턴은 실패로 끝나고 잠금이 풀린다", async () => {
    // 준비한 판정이 없어 가짜 LLM이 예외를 던진다
    const turn = await t.act(id, "문을 연다");
    expect(last(turn.events, "turn_failed")).toMatchObject({
      reason: "internal",
      retry: "resend_action",
    });
    expect(await stored()).toMatchObject({ turns: 0, locked: false });
    expect(t.logLines("turn_error")).toHaveLength(1);
  });
});

describe("확정과 그 뒤", () => {
  it("A-TURN-8, A-TURN-9: 굴림과 상태는 확정된 뒤에만, 화면용으로 바꾼 것만 보낸다", async () => {
    t.setDice([4]);
    t.llm
      .rule(
        checks({
          type: "check",
          label: "지하실 문 부수기",
          ability: "str",
          proficiency: { kind: "skill", skill: "athletics" },
          difficulty: 25,
          mode: "normal",
          onSuccess: [{ op: "set_flag", key: "cellar_door", value: "broken" }],
          onFailure: [{ op: "damage", target: { kind: "character" }, amount: 2 }],
        }),
      )
      .say("문은 꿈쩍도 하지 않는다.");
    const turn = await t.act(id, "지하실 문을 어깨로 들이받는다");
    expect(eventTypes(turn.events)).toEqual([
      "turn_started",
      "stage:adjudicating",
      "roll",
      "state_updated",
      "stage:narrating",
      "narration_delta",
      "narration_delta",
      "turn_completed",
    ]);
    const roll = last(turn.events, "roll").roll;
    expect(roll).toMatchObject({
      kind: "test",
      label: "지하실 문 부수기",
      dice: [4],
      outcome: "failure",
    });
    // 난이도는 어디에도 없다
    expect(JSON.stringify(turn.events)).not.toContain("25");
    expect(JSON.stringify(turn.events)).not.toContain("difficulty");

    // 화면의 상태는 저장된 상태와 같다 (US-11)
    const state = last(turn.events, "state_updated").state;
    expect(state.character.hp).toBe(state.character.maxHp - 2);
    expect((await t.openSession(id)).state).toEqual(state);
  });

  it("A-TURN-7: 확정이 턴 기록, 상태, 열린 장면을 한 번에 저장한다", async () => {
    t.llm.rule(ops({ op: "set_location", locationId: "mill_loft" })).say("다락에 오른다.");
    await t.act(id, "사다리를 오른다");
    const row = await t.prisma.session.findUniqueOrThrow({ where: { id } });
    expect(row.revealedSceneIds).toEqual(["mill", "loft"]);
    expect(row.turnCount).toBe(1);
    const turn = await t.prisma.turn.findFirstOrThrow({ where: { sessionId: id } });
    expect(turn).toMatchObject({
      seq: 1,
      status: "narrated",
      attempts: 1,
      narration: "다락에 오른다.",
    });
    expect(turn.revealedSceneIds).toEqual(["mill", "loft"]);

    // 새로 열린 장면은 이 턴의 서술자와 다음 턴의 판정자가 받는다 (A-SCENE-4)
    expect(requestText(t.llm.callsOf("narrate").at(-1)!.request)).toContain("# 장면: 다락");
    t.llm.rule(output()).say("먼지가 인다.");
    await t.act(id, "둘러본다");
    const next = requestText(t.llm.callsOf("adjudicate").at(-1)!.request);
    expect(next).toContain("(loft)");
    expect(next).toContain("cellar_key");
  });

  it("A-TURN-13, A-TURN-14: 결말의 턴이 세션을 완료하고, 그 뒤로는 행동을 받지 않는다", async () => {
    t.llm.rule(ops({ op: "end_session", endingId: "failed" })).say("당신은 돌아선다.");
    const turn = await t.act(id, "포기하고 마을로 돌아간다");
    expect(last(turn.events, "turn_completed").sessionStatus).toBe("completed");
    expect(last(turn.events, "state_updated").state.ended).toBe(true);
    expect(requestText(t.llm.callsOf("narrate").at(-1)!.request)).toContain(
      '"ending":{"id":"failed","title":"실패"}',
    );

    const detail = await t.openSession(id);
    expect(detail.summary).toMatchObject({
      status: "completed",
      endingTitle: "실패",
      turnCount: 1,
    });
    const after = await t.act(id, "다시 들어간다");
    expect(after.status).toBe(409);
    expect(after.body).toMatchObject({ code: "session_completed" });
  });

  it("A-TURN-14: 결말의 서술이 끊겼으면 완료된 세션에서도 다시 받을 수 있다", async () => {
    t.llm.rule(ops({ op: "end_session", endingId: "failed" })).say({ failure: "gm_unavailable" });
    const turn = await t.act(id, "포기한다");
    expect(last(turn.events, "turn_failed").retry).toBe("resume_narration");
    expect((await stored()).status).toBe("completed");

    t.llm.say("당신은 돌아선다.");
    const turnId = last(turn.events, "turn_started").turnId;
    const resumed = await t.turn(`/sessions/${id}/turns/${turnId}/narration`);
    expect(last(resumed.events, "turn_completed").sessionStatus).toBe("completed");
  });
});

describe("연결이 끊겼을 때", () => {
  it("AP-3: 확정 전에 끊기면 판정자 호출을 멈추고 아무것도 남기지 않는다", async () => {
    const before = await stored();
    t.llm.rule({ hang: true });
    const call = t.send("post", `/sessions/${id}/turns`, { text: "문을 연다" });
    call.then(
      () => undefined,
      () => undefined,
    );
    await until(() => t.llm.callsOf("adjudicate").length === 1);
    expect(t.llm.callsOf("adjudicate")[0]?.hadSignal).toBe(true);
    call.abort();

    await until(async () => !(await stored()).locked && t.logLines("turn").length === 1);
    expect(await stored()).toEqual(before);
    expect(t.logLines("turn")[0]).toMatchObject({ outcome: "cancelled", committed: false });
  });

  it("AP-3: 확정 뒤에 끊기면 받는 쪽이 없어도 서술을 끝까지 받아 저장한다", async () => {
    const door = gate();
    t.llm
      .rule(ops({ op: "set_location", locationId: "mill_ground" }))
      .say({ text: "안으로 들어선다.", gate: door.promise });
    const call = t.send("post", `/sessions/${id}/turns`, { text: "들어간다" });
    call.then(
      () => undefined,
      () => undefined,
    );
    await until(() => t.llm.callsOf("narrate").length === 2);
    // 서술자 호출에는 취소 신호를 넘기지 않는다
    expect(t.llm.callsOf("narrate")[1]?.hadSignal).toBe(false);
    call.abort();
    await new Promise((resolve) => setTimeout(resolve, 30));
    door.open();

    await until(async () => !(await stored()).locked && t.logLines("turn").length === 1);
    const turn = await t.prisma.turn.findFirstOrThrow({ where: { sessionId: id } });
    expect(turn).toMatchObject({ status: "narrated", narration: "안으로 들어선다." });
    expect(t.logLines("turn")[0]).toMatchObject({ outcome: "completed", committed: true });
  });
});

describe("턴의 요약 로그", () => {
  it("AP-22: 턴마다 한 줄이고, 플레이어의 글과 GM의 글은 없다", async () => {
    t.llm
      .rule(INVALID, output({ rationale: "SENTINEL_RATIONALE" }, "SENTINEL_HINT"))
      .say("SENTINEL_NARRATION");
    await t.act(id, "SENTINEL_PLAYER_TEXT");
    const [line] = t.logLines("turn");
    expect(line).toMatchObject({
      event: "turn",
      sessionId: id,
      seq: 1,
      outcome: "completed",
      failure: null,
      retried: true,
      committed: true,
      scenesRevealed: 0,
      sessionCompleted: false,
      adjudicator: { model: "fake", in: 200, out: 40, cacheRead: 100, cacheWrite: 10 },
      narrator: { model: "fake", in: 100, out: 20 },
    });
    expect(Object.keys(line?.["stagesMs"] as object)).toEqual([
      "adjudicate",
      "resolve",
      "commit",
      "narrate",
    ]);
    for (const hidden of [
      "SENTINEL_PLAYER_TEXT",
      "SENTINEL_NARRATION",
      "SENTINEL_HINT",
      "test-env-key",
    ]) {
      expect(t.logText, hidden).not.toContain(hidden);
    }
  });
});
