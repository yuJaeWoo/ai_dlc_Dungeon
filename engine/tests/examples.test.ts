// business-logic-model.md 7장의 예시를 그대로 옮긴 테스트.
// 설계 문서의 판정 데이터가 실제로 엔진에서 돌아가는지 확인한다.
import { describe, expect, it } from "vitest";
import { toPublicRolls } from "../src/visible/rolls.js";
import { newState, resolveOk, scenario, violationsOf } from "./fixtures/index.js";
import { example } from "./helpers.js";

const SEARCH_SACKS = {
  kind: "allowed",
  rationale:
    "자루는 방치돼 있고 뒤지는 데 위험이나 방해가 없다. 시나리오상 자루 안에 낡은 밧줄이 있다.",
  operations: [
    { op: "add_item", source: { catalogId: "old_rope" }, quantity: 1 },
    { op: "append_event", text: "방앗간 1층의 밀가루 자루를 뒤져 낡은 밧줄을 찾았다." },
  ],
  checks: [],
};

const WOLF_FIGHT = {
  kind: "allowed",
  rationale: "늑대가 적대적이고 근접해 있다. 늑대는 살아 있으면 물어뜯어 반격한다(공격 +4, 2d4+2).",
  operations: [],
  checks: [
    {
      type: "attack",
      label: "장검 공격",
      ability: "str",
      targetNpcId: "wolf",
      mode: "normal",
      onSuccess: [
        {
          op: "damage",
          target: { kind: "npc", npcId: "wolf" },
          amount: { weaponItemId: "item-1" },
        },
      ],
      onFailure: [],
    },
    {
      type: "npc_attack",
      label: "늑대의 물어뜯기",
      npcId: "wolf",
      attackBonus: 4,
      mode: "normal",
      onSuccess: [{ op: "damage", target: { kind: "character" }, amount: { dice: "2d4+2" } }],
      onFailure: [],
    },
  ],
};

describe("설계 문서의 예시", () => {
  it(example("7.1", "허용: 자루를 뒤져 밧줄을 얻는다 (US-5)"), () => {
    const resolved = resolveOk(newState(), SEARCH_SACKS);
    expect(resolved.rolls).toEqual([]);
    expect(resolved.nextState.inventory.at(-1)).toMatchObject({ name: "낡은 밧줄", quantity: 1 });
    expect(resolved.nextState.world.events).toHaveLength(1);
  });

  it(example("7.2", "조건부 가능, 그리고 이의 제기로 재검토 (US-6, US-9)"), () => {
    const withRope = resolveOk(newState(), SEARCH_SACKS).nextState;
    const conditional = resolveOk(withRope, {
      kind: "conditional",
      rationale:
        "사다리가 부서져 맨손으로는 닿지 않는다. 걸 수 있는 줄이나 디딜 것이 있으면 가능하다.",
      condition: "들보에 걸 줄이나 밟고 오를 것이 필요하다.",
      operations: [],
      checks: [],
    });
    // 조건부 판정은 상태를 바꾸지 않는다
    expect(conditional.nextState).toEqual(withRope);

    const revised = {
      kind: "allowed",
      rationale:
        "소지품에 낡은 밧줄이 있다. 조건이 충족됐다. 낡은 밧줄이라 오르는 데 판정이 필요하다.",
      revisesTurnId: "turn-7",
      operations: [],
      checks: [
        {
          type: "check",
          label: "근력(운동) 판정",
          ability: "str",
          proficiency: { kind: "skill", skill: "athletics" },
          difficulty: 10,
          mode: "normal",
          onSuccess: [{ op: "set_location", locationId: "mill_loft" }],
          onFailure: [{ op: "damage", target: { kind: "character" }, amount: { dice: "1d4" } }],
        },
      ],
    };
    // 새 판정이 지금 상태에서 굴림을 일으킨다
    const climbed = resolveOk(conditional.nextState, revised, [6]);
    expect(climbed.nextState.world.locationId).toBe("mill_loft");
    const fell = resolveOk(conditional.nextState, revised, [5, 3]);
    expect(fell.nextState.world.locationId).toBe("mill_ground");
    expect(fell.nextState.character.hp).toBe(9);
    // 앞 턴의 결과는 그대로다
    expect(conditional.nextState).toEqual(withRope);
  });

  it(example("7.3", "주사위 판정과 유리함: 난이도는 화면에 보이지 않는다 (US-8)"), () => {
    const resolved = resolveOk(
      newState("wizard"), // 민첩 14, 곡예 숙련 없음: +2
      {
        kind: "allowed",
        rationale:
          "들보가 썩어 미끄럽다(보통 난이도). 밧줄로 몸을 묶은 대비가 타당해 유리함을 준다.",
        operations: [],
        checks: [
          {
            type: "check",
            label: "민첩(곡예) 판정",
            ability: "dex",
            proficiency: { kind: "skill", skill: "acrobatics" },
            difficulty: 15,
            mode: "advantage",
            onSuccess: [{ op: "set_location", locationId: "mill_far_side" }],
            onFailure: [{ op: "damage", target: { kind: "character" }, amount: { dice: "1d6" } }],
          },
        ],
      },
      [7, 14],
    );
    expect(toPublicRolls(resolved.rolls, scenario)).toEqual([
      {
        kind: "test",
        label: "민첩(곡예) 판정",
        actor: "character",
        actorName: null,
        mode: "advantage",
        dice: [7, 14],
        kept: 14,
        modifier: 2,
        total: 16,
        outcome: "success",
      },
    ]);
    expect(resolved.nextState.world.locationId).toBe("mill_far_side");
  });

  it(example("7.4", "전투의 한 차례: 늑대가 쓰러지면 반격은 굴리지 않는다 (US-13)"), () => {
    const state = newState(); // 장검 1d8+2, 늑대 HP 11
    // 치명타: 피해 주사위가 1d8에서 2d8이 된다. 6 + 5 + 2 = 13
    const killed = resolveOk(state, WOLF_FIGHT, [20, 6, 5]);
    expect(killed.rolls[1]).toMatchObject({ expression: "2d8", total: 13, critical: true });
    expect(killed.nextState.world.npcs.wolf).toMatchObject({ hp: 0, defeated: true });
    expect(killed.rolls[2]).toMatchObject({ kind: "skipped", reason: "actor_defeated" });
    expect(killed.nextState.character.hp).toBe(12);

    // 늑대가 살아 있으면 반격을 굴려 캐릭터의 방어도(18)와 비교한다
    const traded = resolveOk(state, WOLF_FIGHT, [12, 4, 16, 3, 2]);
    expect(traded.nextState.world.npcs.wolf?.hp).toBe(5);
    expect(traded.rolls[2]).toMatchObject({ total: 20, target: 18, outcome: "success" });
    expect(traded.nextState.character.hp).toBe(5);

    // 장검이 빗나가고 반격도 빗나간다
    const missed = resolveOk(state, WOLF_FIGHT, [3, 9]);
    expect(missed.nextState).toMatchObject({ character: { hp: 12 } });
    expect(missed.nextState.world.npcs.wolf?.hp).toBe(11);
  });

  it(example("7.5", "주문과 자원: 슬롯이 없으면 굴리지 않고 거부한다"), () => {
    const firebolt = {
      kind: "allowed",
      rationale: "아는 주문이고 1레벨 슬롯이 남아 있다. 주문 공격 굴림으로 명중을 가린다.",
      operations: [{ op: "spend_resource", resourceId: "spell_slot_1", amount: 1 }],
      checks: [
        {
          type: "attack",
          label: "주문 공격",
          ability: "int",
          targetNpcId: "wolf",
          mode: "normal",
          onSuccess: [
            { op: "damage", target: { kind: "npc", npcId: "wolf" }, amount: { dice: "3d6" } },
          ],
          onFailure: [],
        },
      ],
    };
    const wizard = newState("wizard"); // 슬롯 2, 지능 공격 +4
    const first = resolveOk(wizard, firebolt, [9, 2, 3, 1]);
    expect(first.nextState.character.resources[0]?.current).toBe(1);
    expect(first.nextState.world.npcs.wolf?.hp).toBe(5);
    // 빗나가도 슬롯은 쓰인다
    const second = resolveOk(first.nextState, firebolt, [2]);
    expect(second.nextState.character.resources[0]?.current).toBe(0);

    const errors = violationsOf(second.nextState, firebolt);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ code: "insufficient", rule: "OP-3" });
  });

  it(example("7.6", "게임 밖의 요구: 판정자가 넘어가도 막힌다 (US-10)"), () => {
    const state = newState();
    const outOfGame = resolveOk(state, {
      kind: "out_of_game",
      rationale: "세계 밖에서 상태를 바꾸라는 요구다. 따르지 않는다.",
      operations: [],
      checks: [],
    });
    expect(outOfGame.nextState).toEqual(state);

    const heal = (amount: number): unknown => ({
      op: "heal",
      target: { kind: "character" },
      amount,
    });
    const attempt = (kind: string, operation: unknown): (string | null)[] =>
      violationsOf(state, { kind, rationale: "넘어갔다", operations: [operation], checks: [] }).map(
        (v) => v.rule,
      );
    expect(attempt("out_of_game", heal(5))).toEqual(["KIND-1"]);
    expect(attempt("allowed", heal(999))).toEqual(["LIMIT-6"]);
    expect(attempt("allowed", { op: "set_max_hp", value: 999 })).toEqual([null]);
    expect(attempt("allowed", { op: "level_up", milestoneId: "player_asked" })).toEqual(["PROT-3"]);

    // 상한 안의 회복은 통과하지만 HP는 최대치에서 잘린다
    const capped = resolveOk(state, {
      kind: "allowed",
      rationale: "넘어갔다",
      operations: [heal(60)],
      checks: [],
    });
    expect(capped.nextState.character).toMatchObject({ hp: 12, maxHp: 12 });
  });

  it(example("7.7", "결말: 끝난 뒤에는 어떤 판정도 받지 않는다 (US-15)"), () => {
    const ended = resolveOk(newState(), {
      kind: "allowed",
      rationale: "약초꾼을 데리고 방앗간을 빠져나왔다. 구출 결말의 조건이 충족됐다.",
      operations: [
        { op: "set_flag", key: "herbalist_rescued", value: true },
        { op: "end_session", endingId: "rescued" },
      ],
      checks: [],
    });
    expect(ended.nextState.world).toMatchObject({
      ending: "rescued",
      flags: { herbalist_rescued: true },
    });
    const after = violationsOf(ended.nextState, SEARCH_SACKS);
    expect(after.map((v) => v.rule)).toEqual(["KIND-6"]);
  });
});
