import { describe, expect, it } from "vitest";
import { validateRuling } from "../src/ruling/validate.js";
import {
  attack,
  CHARACTER,
  errorsOf,
  newState,
  npcAttack,
  npcSave,
  resolveOk,
  rules,
  ruling,
  scenario,
  scenarioWith,
  skillCheck,
  unwrap,
  violationsOf,
  WOLF,
} from "./fixtures/index.js";
import { rule } from "./helpers.js";

const state = newState();
const pairs = (input: unknown, from = state, using = scenario): string[] =>
  violationsOf(from, input, using).map((v) => `${v.code}/${v.rule ?? "-"}`);
const meet = { op: "meet_npc", npcId: "miller" };
const adhoc = (item: Record<string, unknown>): Record<string, unknown> =>
  ruling({
    operations: [
      {
        op: "add_item",
        source: { adhoc: { name: "물건", description: "", kind: "gear", ...item } },
        quantity: 1,
      },
    ],
  });

describe("판정 유형의 제약", () => {
  it(rule("KIND-1", "denied와 out_of_game은 연산과 주사위 판정을 가질 수 없다"), () => {
    for (const kind of ["denied", "out_of_game"]) {
      expect(pairs(ruling({ kind, operations: [meet] }))).toEqual(["kind_constraint/KIND-1"]);
      expect(pairs(ruling({ kind, checks: [skillCheck()] }))).toEqual(["kind_constraint/KIND-1"]);
      const resolved = resolveOk(state, ruling({ kind }));
      expect(resolved.nextState).toEqual(state);
      expect(resolved.rolls).toEqual([]);
    }
  });

  it(rule("KIND-2", "conditional은 연산과 판정이 없어야 하고 조건이 있어야 한다"), () => {
    expect(pairs(ruling({ kind: "conditional", condition: "밧줄", operations: [meet] }))).toEqual([
      "kind_constraint/KIND-2",
    ]);
    expect(pairs(ruling({ kind: "conditional" }))).toEqual(["kind_constraint/KIND-2"]);
    expect(pairs(ruling({ kind: "conditional", condition: "  " }))).toEqual([
      "kind_constraint/KIND-2",
    ]);
    const resolved = resolveOk(
      state,
      ruling({ kind: "conditional", condition: "밧줄이 필요하다" }),
    );
    expect(resolved.nextState).toEqual(state);
  });

  it(rule("KIND-3", "allowed는 연산과 판정이 모두 비어 있어도 된다"), () => {
    const resolved = resolveOk(state, ruling());
    expect(resolved.nextState).toEqual(state);
    expect(resolved.nextState).not.toBe(state);
    expect(resolved.appliedOperations).toEqual([]);
  });

  it(rule("KIND-4", "근거는 모든 유형에서 비어 있지 않아야 한다"), () => {
    for (const kind of ["allowed", "denied", "out_of_game"]) {
      expect(pairs(ruling({ kind, rationale: "  " }))).toEqual(["kind_constraint/KIND-4"]);
    }
  });

  it(rule("KIND-5", "condition은 conditional에서만 쓸 수 있다"), () => {
    expect(pairs(ruling({ condition: "밧줄" }))).toEqual(["kind_constraint/KIND-5"]);
    expect(pairs(ruling({ kind: "denied", condition: "밧줄" }))).toEqual([
      "kind_constraint/KIND-5",
    ]);
  });

  it(rule("KIND-6", "끝난 세션은 어떤 판정도 받지 않는다"), () => {
    const ended = resolveOk(
      state,
      ruling({ operations: [{ op: "end_session", endingId: "fled" }] }),
    ).nextState;
    for (const kind of ["allowed", "denied", "out_of_game"]) {
      expect(pairs(ruling({ kind }), ended)).toEqual(["not_allowed/KIND-6"]);
    }
    // 다른 위반이 있어도 이것 하나만 돌려준다
    expect(pairs(ruling({ operations: [{ op: "meet_npc", npcId: "king" }] }), ended)).toEqual([
      "not_allowed/KIND-6",
    ]);
  });
});

describe("즉석에서 만드는 물건", () => {
  it(rule("ITEM-1", "이름은 1~30자, 설명은 200자 이하"), () => {
    expect(pairs(adhoc({ name: "   " }))).toEqual(["invalid_value/ITEM-1"]);
    expect(pairs(adhoc({ name: "가".repeat(31) }))).toEqual(["invalid_value/ITEM-1"]);
    expect(pairs(adhoc({ description: "가".repeat(201) }))).toEqual(["limit_exceeded/ITEM-1"]);
    expect(
      resolveOk(state, adhoc({ name: "가".repeat(30), description: "가".repeat(200) })),
    ).toBeTruthy();
  });

  it(rule("ITEM-2", "종류와 수치 필드가 맞아야 한다"), () => {
    const weapon = { damage: "1d6", ability: "str" };
    expect(pairs(adhoc({ kind: "gear", weapon }))).toEqual(["invalid_value/ITEM-2"]);
    expect(pairs(adhoc({ kind: "weapon" }))).toEqual(["invalid_value/ITEM-2"]);
    expect(pairs(adhoc({ kind: "armor", shield: { bonus: 1 } }))).toEqual([
      "invalid_value/ITEM-2",
      "invalid_value/ITEM-2",
    ]);
    expect(
      pairs(adhoc({ kind: "consumable", armor: { category: "light", baseAc: 11, dexCap: null } })),
    ).toEqual(["invalid_value/ITEM-2"]);
    const made = resolveOk(state, adhoc({ name: "곤봉", kind: "weapon", weapon }));
    expect(made.nextState.inventory.at(-1)).toMatchObject({ name: "곤봉", weapon });
  });

  it(rule(["ITEM-3", "LIMIT-9"], "즉석 무기의 피해는 주사위 식이고 최댓값이 24 이하"), () => {
    const weapon = (damage: string): Record<string, unknown> =>
      adhoc({ kind: "weapon", weapon: { damage, ability: "str" } });
    expect(pairs(weapon("아주 셈"))).toEqual(["invalid_value/ITEM-3"]);
    expect(pairs(weapon("1d7"))).toEqual(["invalid_value/ITEM-3"]);
    expect(pairs(weapon("11d4"))).toEqual(["invalid_value/ITEM-3"]);
    expect(pairs(weapon("3d8+1"))).toEqual(["limit_exceeded/LIMIT-9"]);
    expect(resolveOk(state, weapon("3d8"))).toBeTruthy();
  });

  it(rule(["ITEM-4", "LIMIT-10"], "즉석 방어구의 baseAc는 10 이상 18 이하"), () => {
    const armor = (baseAc: number, dexCap: number | null = null): Record<string, unknown> =>
      adhoc({ kind: "armor", armor: { category: "light", baseAc, dexCap } });
    expect(pairs(armor(19))).toEqual(["limit_exceeded/LIMIT-10"]);
    expect(pairs(armor(9))).toEqual(["limit_exceeded/LIMIT-10"]);
    expect(pairs(armor(12, -1))).toEqual(["invalid_value/ITEM-4"]);
    expect(pairs(armor(12, 11))).toEqual(["invalid_value/ITEM-4"]);
    expect(resolveOk(state, armor(18, 2))).toBeTruthy();
    expect(resolveOk(state, armor(10))).toBeTruthy();
  });

  it(rule(["ITEM-4", "LIMIT-11"], "즉석 방패의 bonus는 1 이상 2 이하"), () => {
    const shield = (bonus: number): Record<string, unknown> =>
      adhoc({ kind: "shield", shield: { bonus } });
    expect(pairs(shield(3))).toEqual(["limit_exceeded/LIMIT-11"]);
    expect(pairs(shield(0))).toEqual(["limit_exceeded/LIMIT-11"]);
    expect(resolveOk(state, shield(2))).toBeTruthy();
  });

  it("시나리오가 선언한 물건에는 즉석 물건의 상한을 적용하지 않는다", () => {
    const strong = scenarioWith({
      items: [
        {
          catalogId: "greataxe",
          item: {
            name: "거인의 도끼",
            description: "",
            kind: "weapon",
            weapon: { damage: "4d12", ability: "str" },
          },
        },
      ],
    });
    const from = newState("fighter", strong);
    const input = ruling({
      operations: [{ op: "add_item", source: { catalogId: "greataxe" }, quantity: 1 }],
    });
    expect(resolveOk(from, input, [], strong).nextState.inventory.at(-1)?.name).toBe("거인의 도끼");
  });
});

describe("안전 상한", () => {
  const many = (count: number, op: unknown = meet): unknown[] =>
    Array.from({ length: count }, () => op);

  it(rule("LIMIT-1", "operations는 6개까지"), () => {
    expect(pairs(ruling({ operations: many(7) }))).toEqual(["limit_exceeded/LIMIT-1"]);
    expect(resolveOk(state, ruling({ operations: many(6) }))).toBeTruthy();
  });

  it(rule("LIMIT-2", "checks는 4개까지"), () => {
    expect(pairs(ruling({ checks: many(5, skillCheck()) }))).toEqual(["limit_exceeded/LIMIT-2"]);
    expect(resolveOk(state, ruling({ checks: many(4, skillCheck()) }), [1, 1, 1, 1])).toBeTruthy();
  });

  it(rule("LIMIT-3", "갈래 하나의 연산은 4개까지"), () => {
    expect(pairs(ruling({ checks: [skillCheck({ onSuccess: many(5) })] }))).toEqual([
      "limit_exceeded/LIMIT-3",
    ]);
    expect(pairs(ruling({ checks: [skillCheck({ onFailure: many(5) })] }))).toEqual([
      "limit_exceeded/LIMIT-3",
    ]);
  });

  it(rule("LIMIT-6", "피해와 회복은 낼 수 있는 최댓값이 60 이하"), () => {
    const damage = (amount: unknown): Record<string, unknown> =>
      ruling({ operations: [{ op: "damage", target: WOLF, amount }] });
    expect(pairs(damage(61))).toEqual(["limit_exceeded/LIMIT-6"]);
    expect(pairs(damage({ dice: "10d6+1" }))).toEqual(["limit_exceeded/LIMIT-6"]);
    // 근력 수정치 +2를 포함해 62
    expect(pairs(damage({ dice: "6d10", ability: "str" }))).toEqual(["limit_exceeded/LIMIT-6"]);
    expect(pairs(ruling({ operations: [{ op: "heal", target: CHARACTER, amount: 999 }] }))).toEqual(
      ["limit_exceeded/LIMIT-6"],
    );
    expect(resolveOk(state, damage(60))).toBeTruthy();
    expect(resolveOk(state, damage({ dice: "10d6" }), [1, 1, 1, 1, 1, 1, 1, 1, 1, 1])).toBeTruthy();
  });

  it(rule("LIMIT-6", "가진 무기의 피해도 최댓값으로 검사한다"), () => {
    const strong = scenarioWith({
      items: [
        {
          catalogId: "greataxe",
          item: {
            name: "거인의 도끼",
            description: "",
            kind: "weapon",
            weapon: { damage: "5d12", ability: "str" },
          },
        },
      ],
    });
    const armed = resolveOk(
      newState("fighter", strong),
      ruling({ operations: [{ op: "add_item", source: { catalogId: "greataxe" }, quantity: 1 }] }),
      [],
      strong,
    ).nextState;
    expect(
      pairs(
        ruling({
          operations: [{ op: "damage", target: WOLF, amount: { weaponItemId: "item-5" } }],
        }),
        armed,
        strong,
      ),
    ).toEqual(["limit_exceeded/LIMIT-6"]);
  });

  it(rule("LIMIT-7", "사건 기록은 한 건 200자, 한 판정에 2건까지"), () => {
    const event = (text = "기록"): Record<string, unknown> => ({ op: "append_event", text });
    expect(pairs(ruling({ operations: [event("가".repeat(201))] }))).toEqual([
      "limit_exceeded/LIMIT-7",
    ]);
    expect(resolveOk(state, ruling({ operations: [event("가".repeat(200))] }))).toBeTruthy();
    // 양쪽 갈래를 합쳐서 센다
    expect(
      pairs(
        ruling({
          operations: [event()],
          checks: [skillCheck({ onSuccess: [event()], onFailure: [event()] })],
        }),
      ),
    ).toEqual(["limit_exceeded/LIMIT-7"]);
  });

  it(rule("LIMIT-8", "add_item은 한 판정에 3건, 한 건의 수량은 100까지"), () => {
    const add = (quantity = 1): Record<string, unknown> => ({
      op: "add_item",
      source: { catalogId: "old_rope" },
      quantity,
    });
    expect(pairs(ruling({ operations: many(4, add()) }))).toEqual(["limit_exceeded/LIMIT-8"]);
    expect(pairs(ruling({ operations: [add(101)] }))).toEqual(["limit_exceeded/LIMIT-8"]);
    expect(resolveOk(state, ruling({ operations: [add(100), add(), add()] }))).toBeTruthy();
  });

  it(rule("LIMIT-12", "NPC의 공격·내성 보너스는 -5 이상 +12 이하"), () => {
    expect(pairs(ruling({ checks: [npcAttack({ attackBonus: 13 })] }))).toEqual([
      "limit_exceeded/LIMIT-12",
    ]);
    expect(pairs(ruling({ checks: [npcAttack({ attackBonus: -6 })] }))).toEqual([
      "limit_exceeded/LIMIT-12",
    ]);
    expect(pairs(ruling({ checks: [npcSave({ saveBonus: 13 })] }))).toEqual([
      "limit_exceeded/LIMIT-12",
    ]);
    expect(
      resolveOk(state, ruling({ checks: [npcAttack({ attackBonus: 12 })] }), [2]),
    ).toBeTruthy();
  });

  it(rule("LIMIT-13", "level_up, rest, end_session은 한 판정에 각각 1건"), () => {
    const rest = { op: "rest", kind: "short_rest" };
    const end = { op: "end_session", endingId: "fled" };
    const levelUp = { op: "level_up", milestoneId: "wolf_slain" };
    expect(pairs(ruling({ operations: [rest, rest] }))).toEqual(["limit_exceeded/LIMIT-13"]);
    expect(pairs(ruling({ checks: [skillCheck({ onSuccess: [end], onFailure: [end] })] }))).toEqual(
      ["limit_exceeded/LIMIT-13"],
    );
    expect(pairs(ruling({ operations: [levelUp, levelUp] }))).toEqual(["limit_exceeded/LIMIT-13"]);
  });

  it(rule("LIMIT-14", "label은 40자, rationale은 1000자, condition은 300자까지"), () => {
    const cases = [
      ruling({ checks: [skillCheck({ label: "가".repeat(41) })] }),
      ruling({ rationale: "가".repeat(1001) }),
      ruling({ kind: "conditional", condition: "가".repeat(301) }),
    ];
    for (const input of cases) {
      expect(violationsOf(state, input).map((v) => v.code)).toEqual(["limit_exceeded"]);
    }
    expect(
      resolveOk(
        state,
        ruling({
          rationale: "가".repeat(1000),
          checks: [skillCheck({ label: "가".repeat(40) })],
        }),
        [1],
      ),
    ).toBeTruthy();
  });

  it("시나리오가 조정한 상한을 적용한다", () => {
    const loose = scenarioWith({ limits: { maxOperations: 8, maxAmount: 100, maxNpcBonus: 15 } });
    const from = newState("fighter", loose);
    const input = ruling({
      operations: [...many(7), { op: "damage", target: WOLF, amount: 100 }],
      checks: [npcAttack({ attackBonus: 15 })],
    });
    expect(resolveOk(from, input, [], loose).rolls[0]).toMatchObject({ kind: "skipped" });
    expect(pairs(input)).toEqual([
      "limit_exceeded/LIMIT-1",
      "limit_exceeded/LIMIT-12",
      "limit_exceeded/LIMIT-6",
    ]);

    const strict = scenarioWith({ limits: { maxChecks: 1 } });
    expect(
      pairs(ruling({ checks: [skillCheck(), skillCheck()] }), newState("fighter", strict), strict),
    ).toEqual(["limit_exceeded/LIMIT-2"]);
  });
});

describe("주사위 판정의 구조 검증", () => {
  it("선언되지 않았거나 전투 수치가 없는 NPC가 등장하는 판정을 거부한다", () => {
    expect(pairs(ruling({ checks: [attack({ targetNpcId: "dragon" })] }))).toEqual([
      "unknown_reference/DICE-4",
    ]);
    expect(pairs(ruling({ checks: [attack({ targetNpcId: "miller" })] }))).toEqual([
      "not_allowed/DICE-4",
    ]);
    expect(pairs(ruling({ checks: [npcAttack({ npcId: "dragon" })] }))).toEqual([
      "unknown_reference/DICE-5",
    ]);
    expect(pairs(ruling({ checks: [npcSave({ npcId: "miller" })] }))).toEqual([
      "not_allowed/DICE-6",
    ]);
  });

  it("기술과 능력치가 맞지 않거나 이름이 빈 판정을 거부한다", () => {
    expect(pairs(ruling({ checks: [skillCheck({ ability: "int" })] }))).toEqual([
      "invalid_value/CALC-3",
    ]);
    expect(pairs(ruling({ checks: [skillCheck({ label: "  " })] }))).toEqual(["invalid_value/-"]);
  });

  it("NPC의 공격 갈래에서는 캐릭터의 수정치와 무기를 피해에 쓸 수 없다", () => {
    const withDamage = (amount: unknown): Record<string, unknown> =>
      ruling({
        checks: [npcAttack({ onSuccess: [{ op: "damage", target: CHARACTER, amount }] })],
      });
    expect(pairs(withDamage({ dice: "1d6", ability: "str" }))).toEqual(["invalid_value/OP-1"]);
    expect(pairs(withDamage({ weaponItemId: "item-1" }))).toEqual(["invalid_value/OP-1"]);
    expect(resolveOk(state, withDamage({ dice: "1d6+2" }), [2])).toBeTruthy();
  });

  it("주사위 식의 위반은 규칙 번호와 함께 돌려준다", () => {
    const withDice = (dice: string): Record<string, unknown> =>
      ruling({ operations: [{ op: "damage", target: WOLF, amount: { dice } }] });
    expect(pairs(withDice("1d7"))).toEqual(["invalid_value/DICE-9"]);
    expect(pairs(withDice("11d4"))).toEqual(["limit_exceeded/LIMIT-4"]);
    expect(pairs(withDice("1d4+11"))).toEqual(["limit_exceeded/LIMIT-5"]);
  });
});

describe("위반의 수집", () => {
  it("처음 하나에서 멈추지 않고 모든 위반을 위치와 함께 돌려준다", () => {
    const errors = violationsOf(
      state,
      ruling({
        operations: [
          { op: "set_location", locationId: "castle" },
          { op: "meet_npc", npcId: "king" },
        ],
        checks: [
          skillCheck({
            onSuccess: [{ op: "set_flag", key: "gold", value: 1 }],
            onFailure: [{ op: "end_session", endingId: "victory" }],
          }),
        ],
      }),
    );
    expect(errors.map((v) => v.path)).toEqual([
      "operations[0].locationId",
      "operations[1].npcId",
      "checks[0].onSuccess[0].key",
      "checks[0].onFailure[0].endingId",
    ]);
    expect(errors.every((v) => v.code === "unknown_reference")).toBe(true);
    expect(errors[0]?.message.startsWith("operations[0].locationId: ")).toBe(true);
  });

  it("validateRuling은 굴리지 않고 같은 검증을 한다", () => {
    const good = unwrap(validateRuling(state, ruling({ operations: [meet] }), { scenario, rules }));
    expect(good.operations).toEqual([meet]);
    const bad = errorsOf(
      validateRuling(state, ruling({ operations: [{ op: "meet_npc", npcId: "king" }] }), {
        scenario,
        rules,
      }),
    );
    expect(bad[0]?.rule).toBe("OP-8");
    expect(errorsOf(validateRuling(state, 42, { scenario, rules }))[0]?.code).toBe("invalid_value");
  });
});
