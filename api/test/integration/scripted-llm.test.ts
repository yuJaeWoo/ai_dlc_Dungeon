// 대본 가짜 LLM으로 실제 턴 처리를 돌린다 (WP-21). 대본마다 엔진을 통과하는지 본다.

import type { TurnEvent } from "@aidlc-dungeon/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ScriptedLlmClient } from "../../src/llm/scripted-llm-client.js";
import { eventTypes, TestApp } from "../helpers/app.js";

function narration(events: readonly TurnEvent[]): string {
  return events
    .filter((event) => event.type === "narration_delta")
    .map((event) => event.text)
    .join("");
}

function last<T extends TurnEvent["type"]>(
  events: readonly TurnEvent[],
  type: T,
): Extract<TurnEvent, { type: T }> {
  const found = events.filter((event) => event.type === type).at(-1);
  if (found === undefined) throw new Error(`${type}이 없다: ${eventTypes(events).join(", ")}`);
  return found as Extract<TurnEvent, { type: T }>;
}

describe("대본 가짜 LLM으로 돌리는 턴", () => {
  let t: TestApp;
  let id: string;

  beforeAll(async () => {
    t = await TestApp.create({ llm: new ScriptedLlmClient(0) });
    const character = await t.createCharacter();
    const session = await t.startSession(character.id);
    id = session.summary.id;
    expect(session.transcript[0]).toMatchObject({ role: "opening" });
  });
  afterAll(async () => {
    await t.close();
  });

  it("WP-21: 기본 대본은 상태를 바꾸지 않고 서술을 낸다", async () => {
    const turn = await t.act(id, "주위를 살핀다");
    expect(eventTypes(turn.events).at(-1)).toBe("turn_completed");
    expect(turn.events.filter((event) => event.type === "roll")).toEqual([]);
    expect(narration(turn.events)).toContain("물레방아");
  });

  it("WP-21: 굴림 대본은 판정 하나와 수치 굴림 하나를 내고 물건을 준다", async () => {
    const turn = await t.act(id, "굴림을 해 본다");
    expect(eventTypes(turn.events).at(-1)).toBe("turn_completed");
    const rolls = turn.events.filter((event) => event.type === "roll").map((event) => event.roll);
    expect(rolls.map((roll) => roll.kind).sort()).toEqual(["amount", "test"]);
    expect(rolls.find((roll) => roll.kind === "amount")).toMatchObject({ sides: 6 });
    expect(last(turn.events, "state_updated").state.inventory.map((item) => item.name)).toContain(
      "약초 꾸러미",
    );
  });

  it("WP-21: 전투 대본은 굴림을 셋 이상 내고 HP를 깎는다", async () => {
    const before = (await t.openSession(id)).state.character.hp;
    const turn = await t.act(id, "전투를 건다");
    expect(eventTypes(turn.events).at(-1)).toBe("turn_completed");
    expect(turn.events.filter((event) => event.type === "roll").length).toBeGreaterThanOrEqual(3);
    expect(last(turn.events, "state_updated").state.character.hp).toBeLessThan(before);
  });

  it("WP-21: 끊김 대본은 확정된 뒤 서술이 끊기고, 다시 받으면 끝까지 온다", async () => {
    const turn = await t.act(id, "끊김을 만든다");
    const failed = last(turn.events, "turn_failed");
    expect(failed.retry).toBe("resume_narration");
    const turnId = last(turn.events, "turn_started").turnId;
    expect((await t.openSession(id)).pendingTurnId).toBe(turnId);

    const resumed = await t.turn(`/sessions/${id}/turns/${turnId}/narration`);
    expect(eventTypes(resumed.events).at(-1)).toBe("turn_completed");
    expect(narration(resumed.events)).toContain("차가운 바람");
    expect((await t.openSession(id)).pendingTurnId).toBeNull();
  });

  it("WP-21: 거절 대본은 판정이 두 번 모두 통과하지 못한다", async () => {
    const turn = await t.act(id, "거절을 만든다");
    expect(last(turn.events, "turn_failed")).toMatchObject({
      reason: "ruling_rejected",
      retry: "resend_action",
    });
  });

  it("WP-21: 레벨 대본은 레벨을 올린다", async () => {
    const before = (await t.openSession(id)).state.character.level;
    const turn = await t.act(id, "레벨을 올린다");
    expect(eventTypes(turn.events).at(-1)).toBe("turn_completed");
    expect(last(turn.events, "state_updated").state.character.level).toBe(before + 1);
  });

  it("WP-21: 결말 대본은 세션을 끝낸다", async () => {
    const turn = await t.act(id, "결말로 간다");
    expect(eventTypes(turn.events).at(-1)).toBe("turn_completed");
    expect(last(turn.events, "state_updated").state.ended).toBe(true);
    expect((await t.openSession(id)).summary.status).toBe("completed");
  });
});
