import { describe, expect, it } from "vitest";
import { createFixedDice } from "../src/dice/dice.js";
import { resolveRuling } from "../src/ruling/resolve.js";
import {
  attack,
  CHARACTER,
  errorsOf,
  newState,
  npcAttack,
  npcSave,
  resolveOk,
  resolveWith,
  rules,
  ruling,
  scenario,
  skillCheck,
  unwrap,
  WOLF,
} from "./fixtures/index.js";
import { deepFreeze, rule } from "./helpers.js";

const meet = { op: "meet_npc", npcId: "miller" };
const outcomeOf = (resolved: { rolls: { kind: string }[] }, index = 0): string => {
  const roll = resolved.rolls[index] as { kind: string; outcome?: string; reason?: string };
  return roll.outcome ?? roll.reason ?? roll.kind;
};

describe("주사위 판정", () => {
  it(rule("DICE-2", "d20 하나를 굴리고, 유리함은 높은 눈을, 불리함은 낮은 눈을 쓴다"), () => {
    const state = newState();
    const roll = (mode: string, dice: number[]): unknown =>
      resolveOk(state, ruling({ checks: [skillCheck({ mode })] }), dice).rolls[0];
    expect(roll("normal", [7])).toMatchObject({ dice: [7], kept: 7 });
    expect(roll("advantage", [7, 14])).toMatchObject({ dice: [7, 14], kept: 14 });
    expect(roll("advantage", [14, 7])).toMatchObject({ kept: 14 });
    expect(roll("disadvantage", [7, 14])).toMatchObject({ dice: [7, 14], kept: 7 });
  });

  it(
    rule("DICE-3", "check는 눈 + 수정치가 난이도 이상이면 성공이고 자연 20과 1에 효과가 없다"),
    () => {
      const state = newState(); // 근력(운동) +4
      const check = (difficulty: number, die: number): unknown =>
        resolveOk(state, ruling({ checks: [skillCheck({ difficulty })] }), [die]).rolls[0];
      expect(check(15, 11)).toMatchObject({
        kind: "test",
        checkIndex: 0,
        checkType: "check",
        actor: { kind: "character" },
        modifier: 4,
        total: 15,
        target: 15,
        outcome: "success",
      });
      expect(check(15, 10)).toMatchObject({ total: 14, outcome: "failure" });
      expect(check(30, 20)).toMatchObject({ total: 24, outcome: "failure" });
      expect(check(5, 1)).toMatchObject({ total: 5, outcome: "success" });
    },
  );

  it(rule("DICE-3", "성공하면 onSuccess를, 실패하면 onFailure를 적용한다"), () => {
    const state = newState();
    const check = skillCheck({
      onSuccess: [{ op: "set_location", locationId: "mill_loft" }],
      onFailure: [{ op: "damage", target: CHARACTER, amount: 2 }],
    });
    const success = resolveOk(state, ruling({ checks: [check] }), [15]);
    expect(success.nextState.world.locationId).toBe("mill_loft");
    expect(success.nextState.character.hp).toBe(12);
    expect(success.appliedOperations[0]?.origin).toEqual({ checkIndex: 0, branch: "success" });

    const failure = resolveOk(state, ruling({ checks: [check] }), [3]);
    expect(failure.nextState.world.locationId).toBe("mill_ground");
    expect(failure.nextState.character.hp).toBe(10);
    expect(failure.appliedOperations[0]?.origin).toEqual({ checkIndex: 0, branch: "failure" });
  });

  it(rule("DICE-4", "attack은 눈 + 수정치가 대상의 방어도 이상이면 명중"), () => {
    const state = newState(); // 근력 공격 +4, 늑대 방어도 13
    const hit = resolveOk(state, ruling({ checks: [attack()] }), [9]).rolls[0];
    expect(hit).toMatchObject({
      checkType: "attack",
      modifier: 4,
      total: 13,
      target: 13,
      outcome: "success",
    });
    expect(outcomeOf(resolveOk(state, ruling({ checks: [attack()] }), [8]))).toBe("failure");
  });

  it(rule("DICE-5", "npc_attack은 눈 + attackBonus가 캐릭터의 방어도 이상이면 명중"), () => {
    const state = newState(); // 방어도 18
    const hit = resolveOk(state, ruling({ checks: [npcAttack()] }), [14]).rolls[0];
    expect(hit).toMatchObject({
      checkType: "npc_attack",
      actor: { kind: "npc", npcId: "wolf" },
      modifier: 4,
      total: 18,
      target: 18,
      outcome: "success",
    });
    expect(outcomeOf(resolveOk(state, ruling({ checks: [npcAttack()] }), [13]))).toBe("failure");
  });

  it(rule("DICE-6", "npc_save는 눈 + saveBonus가 주문 내성 난이도 이상이면 NPC가 저항한다"), () => {
    const state = newState("wizard"); // 주문 내성 난이도 12
    const save = npcSave({
      onSuccess: [{ op: "damage", target: WOLF, amount: 2 }],
      onFailure: [{ op: "damage", target: WOLF, amount: 6 }],
    });
    const resisted = resolveOk(state, ruling({ checks: [save] }), [11]);
    expect(resisted.rolls[0]).toMatchObject({
      modifier: 1,
      total: 12,
      target: 12,
      outcome: "success",
    });
    expect(resisted.nextState.world.npcs.wolf?.hp).toBe(9);
    const failed = resolveOk(state, ruling({ checks: [save] }), [10]);
    expect(outcomeOf(failed)).toBe("failure");
    expect(failed.nextState.world.npcs.wolf?.hp).toBe(5);
  });

  it(rule("DICE-7", "공격에서 쓴 눈이 20이면 치명타로 명중하고 1이면 빗나간다"), () => {
    const fighter = newState("fighter"); // 방어도 18
    // 20 - 5 = 15로 방어도에 못 미치지만 명중한다
    const crit = resolveOk(fighter, ruling({ checks: [npcAttack({ attackBonus: -5 })] }), [20]);
    expect(crit.rolls[0]).toMatchObject({ total: 15, target: 18, outcome: "critical_success" });

    const wizard = newState("wizard"); // 방어도 12
    // 1 + 12 = 13으로 방어도를 넘지만 빗나간다
    const fumble = resolveOk(wizard, ruling({ checks: [npcAttack({ attackBonus: 12 })] }), [1]);
    expect(fumble.rolls[0]).toMatchObject({ total: 13, target: 12, outcome: "critical_failure" });

    // 유불리에서는 쓴 눈이 기준이다
    const advantage = attack({ mode: "advantage" });
    expect(outcomeOf(resolveOk(fighter, ruling({ checks: [advantage] }), [20, 3]))).toBe(
      "critical_success",
    );
    const disadvantage = attack({ mode: "disadvantage" });
    expect(outcomeOf(resolveOk(fighter, ruling({ checks: [disadvantage] }), [20, 1]))).toBe(
      "critical_failure",
    );
    expect(outcomeOf(resolveOk(fighter, ruling({ checks: [disadvantage] }), [20, 9]))).toBe(
      "success",
    );
  });

  it(rule("DICE-8", "치명타는 성공 갈래의 피해 주사위 개수만 두 배로 굴린다"), () => {
    const state = newState();
    const crit = resolveOk(
      state,
      ruling({
        checks: [
          attack({
            onSuccess: [
              { op: "damage", target: WOLF, amount: { weaponItemId: "item-1" } },
              { op: "damage", target: WOLF, amount: { dice: "1d4+1" } },
              { op: "damage", target: WOLF, amount: 1 },
              { op: "heal", target: CHARACTER, amount: { dice: "1d4" } },
            ],
          }),
        ],
      }),
      [20, 1, 2, 1, 1, 3],
    );
    expect(crit.rolls.slice(1)).toMatchObject([
      { expression: "2d8", dice: [1, 2], modifier: 2, total: 5, critical: true },
      { expression: "2d4+1", dice: [1, 1], modifier: 1, total: 3, critical: true },
      { purpose: "heal", expression: "1d4", dice: [3], critical: false },
    ]);
    // 5 + 3 + 고정값 1
    expect(crit.nextState.world.npcs.wolf?.hp).toBe(2);

    const normal = resolveOk(
      state,
      ruling({
        checks: [
          attack({
            onSuccess: [{ op: "damage", target: WOLF, amount: { weaponItemId: "item-1" } }],
          }),
        ],
      }),
      [15, 6],
    );
    expect(normal.rolls[1]).toMatchObject({
      expression: "1d8",
      dice: [6],
      total: 8,
      critical: false,
    });
  });

  it(rule("DICE-10", "한 번 굴린 결과는 뒤의 해결에 의해 바뀌지 않는다"), () => {
    const state = newState();
    const input = ruling({
      checks: [skillCheck({ onFailure: [{ op: "damage", target: CHARACTER, amount: 2 }] })],
    });
    const first = resolveOk(state, input, [3]);
    const snapshot = structuredClone(first);
    const second = resolveOk(first.nextState, input, [19]);
    expect(first).toEqual(snapshot);
    expect(second.rolls[0]).toMatchObject({ kept: 19, outcome: "success" });
    expect(second.nextState.character.hp).toBe(10);
  });

  it("같은 상태, 같은 판정, 같은 주사위 눈이면 결과가 같다 (CORE-NFR-2)", () => {
    const state = newState();
    const input = ruling({
      checks: [
        attack({ onSuccess: [{ op: "damage", target: WOLF, amount: { dice: "2d6" } }] }),
        npcAttack({ onSuccess: [{ op: "damage", target: CHARACTER, amount: { dice: "2d4+2" } }] }),
      ],
    });
    const dice = [12, 3, 4, 19, 2, 2];
    expect(resolveOk(state, input, dice)).toEqual(resolveOk(state, input, dice));
  });
});

describe("여러 판정의 처리 순서", () => {
  it(rule("SEQ-1", "operations를 먼저 적용하고 그다음 checks를 순서대로 처리한다"), () => {
    const resolved = resolveOk(
      newState(),
      ruling({
        operations: [{ op: "set_location", locationId: "cellar" }, meet],
        checks: [
          skillCheck({
            label: "첫째",
            onSuccess: [{ op: "set_location", locationId: "mill_loft" }],
          }),
          skillCheck({
            label: "둘째",
            onFailure: [{ op: "set_location", locationId: "mill_far_side" }],
          }),
        ],
      }),
      [20, 1],
    );
    expect(resolved.appliedOperations.map((applied) => applied.origin)).toEqual([
      "unconditional",
      "unconditional",
      { checkIndex: 0, branch: "success" },
      { checkIndex: 1, branch: "failure" },
    ]);
    expect(resolved.rolls.map((roll) => (roll.kind === "test" ? roll.label : roll.kind))).toEqual([
      "첫째",
      "둘째",
    ]);
    expect(resolved.nextState.world.visitedLocationIds).toEqual([
      "mill_ground",
      "cellar",
      "mill_loft",
      "mill_far_side",
    ]);
  });

  it(rule("SEQ-2", "다음 판정은 앞 판정의 결과가 반영된 상태에서 처리한다"), () => {
    const state = newState(); // 사슬 갑옷과 방패로 방어도 18
    const resolved = resolveOk(
      state,
      ruling({
        checks: [
          skillCheck({
            onFailure: [
              { op: "remove_item", itemId: "item-2", quantity: 1 },
              { op: "remove_item", itemId: "item-3", quantity: 1 },
            ],
          }),
          npcAttack(),
        ],
      }),
      [1, 10],
    );
    // 갑옷을 잃어 방어도가 11이 됐다. 10 + 4 = 14로 명중한다
    expect(resolved.rolls[1]).toMatchObject({ target: 11, outcome: "success" });
  });

  it(
    rule(["SEQ-3", "SEQ-6"], "쓰러진 NPC의 공격과 내성은 굴리지 않고 갈래도 적용하지 않는다"),
    () => {
      const hurt = { op: "damage", target: CHARACTER, amount: 5 };
      const resolved = resolveOk(
        newState(),
        ruling({
          checks: [
            attack({ onSuccess: [{ op: "damage", target: WOLF, amount: 11 }] }),
            npcAttack({ onSuccess: [hurt], onFailure: [hurt] }),
            npcSave({ onSuccess: [hurt], onFailure: [hurt] }),
          ],
        }),
        [15],
      );
      expect(resolved.rolls.slice(1)).toEqual([
        { kind: "skipped", checkIndex: 1, label: "늑대의 물어뜯기", reason: "actor_defeated" },
        { kind: "skipped", checkIndex: 2, label: "늑대의 민첩 내성", reason: "actor_defeated" },
      ]);
      expect(resolved.nextState.character.hp).toBe(12);
      expect(resolved.appliedOperations).toHaveLength(1);
    },
  );

  it(rule(["SEQ-4", "SEQ-6"], "쓰러진 NPC를 향한 공격은 건너뛴다"), () => {
    const resolved = resolveOk(
      newState(),
      ruling({
        operations: [{ op: "damage", target: WOLF, amount: 11 }],
        checks: [attack({ onSuccess: [meet], onFailure: [meet] })],
      }),
    );
    expect(outcomeOf(resolved)).toBe("target_defeated");
    expect(resolved.nextState.world.npcs.miller?.met).toBe(false);
  });

  it(
    rule(["SEQ-5", "SEQ-6"], "캐릭터의 HP가 0이면 check와 attack을 건너뛰지만 npc_attack은 굴린다"),
    () => {
      const resolved = resolveOk(
        newState(),
        ruling({
          operations: [{ op: "damage", target: CHARACTER, amount: 12 }],
          checks: [skillCheck({ onSuccess: [meet], onFailure: [meet] }), attack(), npcAttack()],
        }),
        [5],
      );
      expect(resolved.rolls.map((_, index) => outcomeOf(resolved, index))).toEqual([
        "character_down",
        "character_down",
        "failure",
      ]);
      expect(resolved.appliedOperations).toHaveLength(1);
    },
  );

  it(rule("SEQ-7", "end_session이 적용되면 남은 연산과 판정을 처리하지 않는다"), () => {
    const state = newState();
    const first = resolveOk(
      state,
      ruling({
        operations: [{ op: "end_session", endingId: "fled" }, meet],
        checks: [skillCheck()],
      }),
    );
    expect(first.nextState.world.ending).toBe("fled");
    expect(first.nextState.world.npcs.miller?.met).toBe(false);
    expect(first.appliedOperations).toHaveLength(1);
    expect(first.rolls).toEqual([]);

    // 갈래 안에서 끝나도 같다
    const inBranch = resolveOk(
      state,
      ruling({
        checks: [
          skillCheck({ onSuccess: [{ op: "end_session", endingId: "rescued" }, meet] }),
          skillCheck(),
        ],
      }),
      [20],
    );
    expect(inBranch.nextState.world.ending).toBe("rescued");
    expect(inBranch.rolls).toHaveLength(1);
    expect(inBranch.appliedOperations).toHaveLength(1);
  });
});

describe("전부 아니면 전무", () => {
  it(rule("ATOM-1", "위반이 하나라도 있으면 아무것도 적용하지 않는다"), () => {
    const state = newState();
    const before = structuredClone(state);
    const { result } = resolveWith(
      state,
      ruling({ operations: [meet, { op: "set_location", locationId: "castle" }] }),
    );
    expect(errorsOf(result)).toHaveLength(1);
    expect("value" in result).toBe(false);
    expect(state).toEqual(before);
  });

  it(rule("ATOM-2", "입력으로 받은 상태, 판정, 선언을 고치지 않는다"), () => {
    const state = deepFreeze(newState());
    const input = deepFreeze(
      ruling({
        operations: [
          { op: "add_item", source: { catalogId: "old_rope" }, quantity: 1 },
          { op: "append_event", text: "밧줄을 찾았다." },
          { op: "level_up", milestoneId: "wolf_slain" },
        ],
        checks: [
          attack({
            onSuccess: [{ op: "damage", target: WOLF, amount: { weaponItemId: "item-1" } }],
          }),
          npcAttack({ onSuccess: [{ op: "damage", target: CHARACTER, amount: 3 }] }),
        ],
      }),
    );
    const resolved = unwrap(
      resolveRuling(state, input, {
        scenario: deepFreeze(structuredClone(scenario)),
        rules: deepFreeze(structuredClone(rules)),
        dice: createFixedDice([15, 4, 19]),
      }),
    );
    expect(resolved.nextState).not.toBe(state);
    expect(resolved.nextState.inventory).not.toBe(state.inventory);
    expect(state.inventory).toHaveLength(4);
    expect(state.character.level).toBe(1);
    expect(resolved.nextState.character.level).toBe(2);
    // 돌려받은 상태는 얼어 있지 않다
    expect(Object.isFrozen(resolved.nextState.world)).toBe(false);
  });

  it(rule("ATOM-3", "구조 검증에서 걸린 판정은 주사위를 한 번도 굴리지 않는다"), () => {
    const { result, dice } = resolveWith(
      newState(),
      ruling({
        checks: [skillCheck(), skillCheck({ onSuccess: [{ op: "meet_npc", npcId: "king" }] })],
      }),
      [10, 10],
    );
    expect(result.ok).toBe(false);
    expect(dice.remaining()).toBe(2);
  });

  it(rule("ATOM-4", "적용 중에 모자람이 드러나면 그때까지의 적용과 굴림을 모두 버린다"), () => {
    const state = newState(); // 금화 10
    const before = structuredClone(state);
    const pay = skillCheck({
      difficulty: 5,
      onSuccess: [{ op: "remove_item", itemId: "item-4", quantity: 6 }],
    });
    const { result, dice } = resolveWith(
      state,
      ruling({ operations: [meet], checks: [pay, pay] }),
      [10, 10],
    );
    const errors = errorsOf(result);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({
      code: "insufficient",
      rule: "OP-6",
      path: "checks[1].onSuccess[0]",
    });
    expect(dice.remaining()).toBe(0);
    expect("value" in result).toBe(false);
    expect(state).toEqual(before);

    // 갈래에서 자원이 모자란 경우도 같다
    const spend = skillCheck({
      difficulty: 5,
      onSuccess: [{ op: "spend_resource", resourceId: "second_wind", amount: 1 }],
    });
    const again = resolveWith(state, ruling({ checks: [spend, spend] }), [10, 10]);
    expect(errorsOf(again.result)[0]).toMatchObject({ code: "insufficient", rule: "OP-3" });
  });
});
