import {
  createFixedDice,
  resolveRuling,
  type GameState,
  type ResolvedRuling,
  type Ruling,
} from "@aidlc-dungeon/engine";
import { describe, expect, it } from "vitest";

import { buildBrief, summaryLines } from "../../src/gm/narration-brief.js";
import { narrationBriefSchema } from "../../src/gm/turn-record.js";
import { loadBundle } from "../helpers/content.js";
import { initialState, wizardInput } from "../helpers/game.js";

const bundle = loadBundle();

function resolve(state: GameState, ruling: Ruling, dice: number[]): ResolvedRuling {
  const result = resolveRuling(state, ruling, {
    scenario: bundle.scenario,
    rules: bundle.rules,
    dice: createFixedDice(dice),
  });
  if (!result.ok) throw new Error(result.errors.map((error) => error.message).join("\n"));
  return result.value;
}

function briefOf(state: GameState, ruling: Ruling, dice: number[] = []) {
  const resolved = resolve(state, ruling, dice);
  const brief = buildBrief({
    playerText: "행동",
    narrationHint: "이유",
    resolved,
    before: state,
    bundle,
  });
  return { resolved, brief };
}

function fight(): { state: GameState; ruling: Ruling } {
  const state = initialState(bundle);
  const sword = state.inventory.find((item) => item.name === "대검");
  if (sword === undefined) throw new Error("대검이 없다");
  return {
    state,
    ruling: {
      kind: "allowed",
      rationale: "늑대가 문 앞을 막고 있다. 방어도 12.",
      operations: [],
      checks: [
        {
          type: "attack",
          label: "대검으로 벤다",
          ability: "str",
          targetNpcId: "wolf",
          mode: "normal",
          onSuccess: [
            {
              op: "damage",
              target: { kind: "npc", npcId: "wolf" },
              amount: { weaponItemId: sword.id },
            },
          ],
          onFailure: [],
        },
        {
          type: "npc_attack",
          label: "늑대가 문다",
          npcId: "wolf",
          attackBonus: 4,
          mode: "normal",
          onSuccess: [{ op: "damage", target: { kind: "character" }, amount: { dice: "1d6+2" } }],
          onFailure: [],
        },
      ],
    },
  };
}

describe("서술용 결과", () => {
  it("A-NAR-2: 굴림은 결과와 아슬아슬함으로 바뀌고, 눈과 목표값은 없다", () => {
    const { state, ruling } = fight();
    // 공격 7+5=12 (방어도 12, 아슬아슬), 피해 3+4+3=10, 늑대의 공격 15+4=19 (방어도 16), 피해 4+2=6
    const { brief } = briefOf(state, ruling, [7, 3, 4, 15, 4]);
    expect(brief.rolls).toEqual([
      { label: "대검으로 벤다", actor: "캐릭터", outcome: "success", margin: "narrow" },
      { label: "늑대가 문다", actor: "늑대", outcome: "success", margin: "clear" },
    ]);
  });

  it("A-NAR-2: NPC의 HP는 수치가 아니라 상태 말로 준다", () => {
    const { state, ruling } = fight();
    const { brief, resolved } = briefOf(state, ruling, [7, 3, 4, 15, 4]);
    expect(resolved.nextState.world.npcs["wolf"]?.hp).toBe(1);
    expect(brief.effects).toEqual([
      {
        kind: "character_hp",
        change: "damaged",
        amount: 6,
        hpNow: state.character.maxHp - 6,
        hpMax: state.character.maxHp,
      },
      { kind: "npc_condition", npcName: "늑대", condition: "badly_hurt" },
    ]);
  });

  it("A-NAR-2: NPC의 상태는 HP의 비율로 정한다", () => {
    const conditionAfter = (damage: number): unknown => {
      const { brief } = briefOf(initialState(bundle), {
        kind: "allowed",
        rationale: "r",
        checks: [],
        operations: [{ op: "damage", target: { kind: "npc", npcId: "wolf" }, amount: damage }],
      });
      return brief.effects[0];
    };
    expect(conditionAfter(0)).toMatchObject({ condition: "unhurt" });
    expect(conditionAfter(5)).toMatchObject({ condition: "hurt" }); // 6/11 남음
    expect(conditionAfter(6)).toMatchObject({ condition: "badly_hurt" }); // 5/11 남음
    expect(conditionAfter(11)).toMatchObject({ condition: "down" });
  });

  it("A-NAR-2: 난이도, 방어도, NPC의 HP 수치, 내부 근거가 서술용 결과에 없다", () => {
    const state = initialState(bundle);
    const ruling: Ruling = {
      kind: "allowed",
      rationale: "SENTINEL_RATIONALE 난이도 25",
      operations: [{ op: "damage", target: { kind: "npc", npcId: "wolf" }, amount: 4 }],
      checks: [
        {
          type: "check",
          label: "문 부수기",
          ability: "str",
          proficiency: { kind: "skill", skill: "athletics" },
          difficulty: 25,
          mode: "normal",
          onSuccess: [{ op: "set_flag", key: "cellar_door", value: "broken" }],
          onFailure: [],
        },
      ],
    };
    const { brief, resolved } = briefOf(state, ruling, [19]);
    const text = JSON.stringify(brief);
    expect(text).not.toContain("SENTINEL");
    expect(text).not.toContain("25");
    expect(text).not.toContain("difficulty");
    expect(text).not.toContain("target");
    // 늑대의 남은 HP(7)와 방어도(12)는 어디에도 없다
    expect(resolved.nextState.world.npcs["wolf"]?.hp).toBe(7);
    expect(text).not.toMatch(/"hp":7|\b12\b/);
    // 모양은 서술자용 타입 그대로다. 필드가 늘면 스키마가 막는다 (A-NAR-3)
    expect(narrationBriefSchema.safeParse(brief).success).toBe(true);
    expect(Object.keys(brief).sort()).toEqual([
      "characterDown",
      "condition",
      "effects",
      "ending",
      "hint",
      "kind",
      "leveledUp",
      "playerText",
      "revised",
      "rolls",
    ]);
  });

  it("A-NAR-4: 실제로 일어난 변화만 옮긴다", () => {
    const state = initialState(bundle);
    const javelin = state.inventory.find((item) => item.name === "투창");
    const first = briefOf(state, {
      kind: "allowed",
      rationale: "r",
      checks: [],
      operations: [
        { op: "add_item", source: { catalogId: "sack_rope" }, quantity: 1 },
        {
          op: "add_item",
          source: { adhoc: { name: "녹슨 못", description: "굽은 못.", kind: "gear" } },
          quantity: 3,
        },
        { op: "remove_item", itemId: javelin?.id ?? "", quantity: 2 },
        { op: "set_location", locationId: "mill_ground" },
        { op: "set_attitude", npcId: "wolf", attitude: "neutral" },
        { op: "spend_resource", resourceId: "second_wind", amount: 1 },
      ],
    });
    expect(first.brief.effects).toEqual([
      { kind: "item", change: "gained", name: "밧줄", quantity: 1 },
      { kind: "item", change: "gained", name: "녹슨 못", quantity: 3 },
      { kind: "item", change: "lost", name: "투창", quantity: 2 },
      { kind: "moved", locationName: "방앗간 1층" },
      { kind: "attitude", npcName: "늑대", attitude: "neutral" },
      { kind: "resource", name: "재기의 바람", left: 1 },
    ]);

    const second = briefOf(first.resolved.nextState, {
      kind: "allowed",
      rationale: "r",
      checks: [],
      operations: [
        { op: "heal", target: { kind: "character" }, amount: 3 },
        { op: "rest", kind: "short_rest" },
        { op: "meet_npc", npcId: "wolf" },
        { op: "set_flag", key: "wolf_state", value: "calmed" },
        { op: "append_event", text: "늑대가 물러났다." },
      ],
    });
    expect(second.brief.effects).toEqual([
      {
        kind: "character_hp",
        change: "healed",
        amount: 0,
        hpNow: state.character.maxHp,
        hpMax: state.character.maxHp,
      },
      { kind: "rested", restKind: "short_rest" },
    ]);
    // 안 보이는 표지와 사건 기록은 옮기지 않는다
    expect(JSON.stringify(second.brief)).not.toContain("wolf_state");
    expect(JSON.stringify(second.brief)).not.toContain("물러났다");
  });

  it("A-NAR-8: 판정의 유형, 조건, 재검토 여부를 옮긴다", () => {
    const state = initialState(bundle);
    expect(
      briefOf(state, { kind: "denied", rationale: "r", operations: [], checks: [] }).brief,
    ).toMatchObject({
      kind: "denied",
      playerText: "행동",
      hint: "이유",
      condition: null,
      revised: false,
      rolls: [],
      effects: [],
    });
    expect(
      briefOf(state, {
        kind: "conditional",
        rationale: "r",
        condition: "늑대가 덤빈다",
        operations: [],
        checks: [],
      }).brief,
    ).toMatchObject({ kind: "conditional", condition: "늑대가 덤빈다" });
    expect(
      briefOf(state, {
        kind: "allowed",
        rationale: "r",
        revisesTurnId: "t1",
        operations: [],
        checks: [],
      }).brief.revised,
    ).toBe(true);
  });

  it("A-ADJ-17: 캐릭터가 쓰러졌는지를 알린다", () => {
    const state = initialState(bundle);
    const { brief } = briefOf(state, {
      kind: "allowed",
      rationale: "r",
      checks: [],
      operations: [{ op: "damage", target: { kind: "character" }, amount: 60 }],
    });
    expect(brief.characterDown).toBe(true);
    expect(brief.effects[0]).toMatchObject({
      kind: "character_hp",
      hpNow: 0,
      amount: state.character.maxHp,
    });
  });

  it("SEQ-6: 건너뛴 굴림은 skipped로 옮긴다", () => {
    const state = initialState(bundle);
    const { brief } = briefOf(state, {
      kind: "allowed",
      rationale: "r",
      operations: [{ op: "damage", target: { kind: "npc", npcId: "wolf" }, amount: 60 }],
      checks: [
        {
          type: "npc_attack",
          label: "늑대가 문다",
          npcId: "wolf",
          attackBonus: 4,
          mode: "normal",
          onSuccess: [],
          onFailure: [],
        },
      ],
    });
    expect(brief.rolls).toEqual([
      { label: "늑대가 문다", actor: "캐릭터", outcome: "skipped", margin: null },
    ]);
  });

  it("A-NAR-11: 레벨이 오르면 새 레벨, 새 능력의 이름, 고를 주문의 수를 알린다", () => {
    const fighter = briefOf(initialState(bundle), {
      kind: "allowed",
      rationale: "r",
      checks: [],
      operations: [{ op: "level_up", milestoneId: "past_the_wolf" }],
    });
    expect(fighter.brief.leveledUp).toEqual({
      level: 2,
      featureNames: ["행동 연쇄", "전술적 사고"],
      spellPicks: 0,
    });

    const wizard = briefOf(initialState(bundle, wizardInput(bundle)), {
      kind: "allowed",
      rationale: "r",
      checks: [],
      operations: [{ op: "level_up", milestoneId: "past_the_wolf" }],
    });
    expect(wizard.brief.leveledUp).toMatchObject({ level: 2, spellPicks: 1 });
    expect(
      briefOf(initialState(bundle), { kind: "allowed", rationale: "r", operations: [], checks: [] })
        .brief.leveledUp,
    ).toBeNull();
  });

  it("A-NAR-12: 결말이면 그 id와 제목을 알린다", () => {
    const { brief } = briefOf(initialState(bundle), {
      kind: "allowed",
      rationale: "r",
      checks: [],
      operations: [{ op: "end_session", endingId: "failed" }],
    });
    expect(brief.ending).toEqual({ id: "failed", title: "실패" });
  });
});

describe("지난 턴의 요약", () => {
  it("A-CTX-8: 판정자용에는 근거와 수치가 있고 서술자용에는 없다", () => {
    const { state, ruling } = fight();
    const { resolved, brief } = briefOf(state, ruling, [7, 3, 4, 15, 4]);
    const lines = summaryLines(resolved, brief);

    const forAdjudicator = JSON.parse(lines.adjudicatorLine) as {
      rolls: unknown[];
      changes: unknown[];
      rationale: string;
    };
    expect(forAdjudicator.rationale).toContain("방어도 12");
    expect(forAdjudicator.rolls[0]).toEqual({
      label: "대검으로 벤다",
      total: 12,
      target: 12,
      outcome: "success",
    });
    expect(forAdjudicator.rolls).toHaveLength(4);
    expect(forAdjudicator.changes[0]).toMatchObject({ op: "damage", applied: 10 });

    expect(lines.narratorLine).not.toContain("방어도");
    expect(lines.narratorLine).not.toContain("target");
    expect(lines.narratorLine).not.toContain("total");
    expect(lines.narratorLine).not.toContain("rationale");
    expect(JSON.parse(lines.narratorLine)).toMatchObject({
      kind: "allowed",
      rolls: [
        { label: "대검으로 벤다", actor: "캐릭터", outcome: "success" },
        { label: "늑대가 문다", actor: "늑대", outcome: "success" },
      ],
    });
  });
});
