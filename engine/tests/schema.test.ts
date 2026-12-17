import { describe, expect, it } from "vitest";
import { HARD_LIMITS } from "../src/limits.js";
import { parseCharacterRules } from "../src/schema/rules-data.js";
import { rulingSchema } from "../src/schema/ruling.js";
import { parseScenarioDeclaration } from "../src/schema/scenario.js";
import { parseGameState } from "../src/schema/state.js";
import {
  attack,
  CHARACTER,
  errorsOf,
  newState,
  npcAttack,
  npcSave,
  RULES_DATA,
  ruling,
  SCENARIO_DATA,
  skillCheck,
  unwrap,
  violationsOf,
  WOLF,
} from "./fixtures/index.js";

const OPERATIONS: Record<string, unknown>[] = [
  { op: "damage", target: WOLF, amount: 3 },
  { op: "heal", target: CHARACTER, amount: { dice: "1d4", ability: "wis" } },
  { op: "spend_resource", resourceId: "second_wind", amount: 1 },
  { op: "rest", kind: "short_rest" },
  { op: "add_item", source: { catalogId: "old_rope" }, quantity: 1 },
  {
    op: "add_item",
    source: { adhoc: { name: "횃불", description: "기름 먹인 횃불", kind: "gear" } },
    quantity: 1,
  },
  { op: "remove_item", itemId: "item-4", quantity: 1 },
  { op: "set_location", locationId: "cellar" },
  { op: "meet_npc", npcId: "miller" },
  { op: "set_attitude", npcId: "miller", attitude: "friendly" },
  { op: "set_flag", key: "alarm", value: 1 },
  { op: "append_event", text: "문을 부쉈다." },
  { op: "level_up", milestoneId: "wolf_slain" },
  { op: "end_session", endingId: "fled" },
];

const CHECKS = [skillCheck(), attack(), npcAttack(), npcSave()];

describe("판정의 스키마 (CORE-NFR-6, 7, 8)", () => {
  it("연산 13종과 판정 4종의 올바른 모양을 받는다", () => {
    for (const op of OPERATIONS) {
      expect(rulingSchema.safeParse(ruling({ operations: [op] })).success, JSON.stringify(op)).toBe(
        true,
      );
    }
    for (const check of CHECKS) {
      expect(rulingSchema.safeParse(ruling({ checks: [check] })).success).toBe(true);
    }
    expect(new Set(OPERATIONS.map((op) => op.op)).size).toBe(13);
  });

  it("연산의 종류마다 선언하지 않은 필드를 거부한다", () => {
    for (const op of OPERATIONS) {
      const withExtra = { ...op, extra: 1 };
      expect(
        rulingSchema.safeParse(ruling({ operations: [withExtra] })).success,
        JSON.stringify(op),
      ).toBe(false);
    }
  });

  it("판정의 종류마다 선언하지 않은 필드를 거부한다", () => {
    for (const check of CHECKS) {
      expect(rulingSchema.safeParse(ruling({ checks: [{ ...check, extra: 1 }] })).success).toBe(
        false,
      );
    }
    expect(rulingSchema.safeParse({ ...ruling(), extra: 1 }).success).toBe(false);
  });

  it("중첩된 값의 선언하지 않은 필드도 거부한다", () => {
    const nested = [
      { op: "damage", target: { kind: "character", hp: 999 }, amount: 1 },
      { op: "damage", target: CHARACTER, amount: { dice: "1d4", bonus: 99 } },
      { op: "add_item", source: { catalogId: "old_rope", adhoc: {} }, quantity: 1 },
      {
        op: "add_item",
        source: { adhoc: { name: "칼", description: "", kind: "gear", maxHp: 99 } },
        quantity: 1,
      },
    ];
    for (const op of nested) {
      expect(rulingSchema.safeParse(ruling({ operations: [op] })).success, JSON.stringify(op)).toBe(
        false,
      );
    }
  });

  it("없는 연산, 없는 판정 유형, 틀린 종류의 값을 거부한다", () => {
    const state = newState();
    const bad = [
      ruling({ operations: [{ op: "set_ability", ability: "str", value: 20 }] }),
      ruling({ operations: [{ op: "damage", target: CHARACTER, amount: "많이" }] }),
      ruling({ operations: [{ op: "damage", target: CHARACTER, amount: 1.5 }] }),
      ruling({ checks: [skillCheck({ difficulty: 13 })] }),
      ruling({ checks: [skillCheck({ mode: "lucky" })] }),
      ruling({ kind: "maybe" }),
      "판정이 아니다",
      null,
    ];
    for (const input of bad) {
      const errors = violationsOf(state, input);
      expect(errors.length).toBeGreaterThan(0);
      expect(errors.every((e) => e.rule === null)).toBe(true);
    }
  });

  it("절대 한계를 넘는 길이와 개수는 limit_exceeded로 거부한다", () => {
    const state = newState();
    const tooMany = ruling({
      operations: Array.from({ length: HARD_LIMITS.maxOperations + 1 }, () => ({
        op: "rest",
        kind: "short_rest",
      })),
    });
    const errors = violationsOf(state, tooMany);
    expect(errors[0]?.code).toBe("limit_exceeded");
    expect(errors[0]?.path).toBe("operations");
  });
});

describe("룰 선언의 검사", () => {
  const withClass = (change: (cls: Record<string, unknown>) => void): unknown => {
    const data = structuredClone(RULES_DATA) as unknown as {
      classes: Record<string, unknown>[];
    };
    change(data.classes[0]!);
    return data;
  };

  it("테스트용 룰 선언을 받는다", () => {
    expect(unwrap(parseCharacterRules(RULES_DATA)).classes).toHaveLength(4);
  });

  it("모양이 틀리거나 모르는 필드가 있으면 거부한다", () => {
    expect(parseCharacterRules({}).ok).toBe(false);
    expect(parseCharacterRules({ ...RULES_DATA, extra: true }).ok).toBe(false);
  });

  it("정합성이 깨진 선언을 거부한다", () => {
    const cases: unknown[] = [
      { ...RULES_DATA, classes: [RULES_DATA.classes[0], RULES_DATA.classes[0]] },
      { ...RULES_DATA, backgrounds: [RULES_DATA.backgrounds[0], RULES_DATA.backgrounds[0]] },
      { ...RULES_DATA, spells: [RULES_DATA.spells[0], RULES_DATA.spells[0]] },
      {
        ...RULES_DATA,
        spells: [{ id: "x", name: "없는 클래스의 주문", level: 0, classIds: ["bard"] }],
      },
      {
        ...RULES_DATA,
        backgrounds: [
          { ...RULES_DATA.backgrounds[0], skillProficiencies: ["athletics", "athletics"] },
        ],
      },
      withClass((cls) => {
        cls.subclass = null;
        cls.levels = [{ level: 2, resources: [], spellPicks: 0, maxSpellLevel: 0 }];
      }),
      withClass((cls) => {
        cls.subclass = null;
        cls.levels = [
          {
            level: 1,
            resources: [
              { id: "a", name: "가", max: 1, recoversOn: "short_rest" },
              { id: "a", name: "나", max: 1, recoversOn: "short_rest" },
            ],
            spellPicks: 0,
            maxSpellLevel: 0,
          },
        ];
      }),
      withClass((cls) => {
        cls.skillChoices = { count: 2, from: ["athletics", "athletics"] };
      }),
      // 배경 병사가 athletics와 intimidation을 주므로 고를 기술이 모자란다
      withClass((cls) => {
        cls.skillChoices = { count: 2, from: ["athletics", "intimidation", "perception"] };
      }),
      withClass((cls) => {
        cls.expertiseCount = 9;
      }),
      withClass((cls) => {
        cls.spellChoices = { cantrips: 5, level1: 5 };
      }),
      withClass((cls) => {
        cls.startingItems = [
          { item: { name: "이상한 검", description: "", kind: "weapon" }, quantity: 1 },
        ];
      }),
    ];
    for (const [index, data] of cases.entries()) {
      expect(parseCharacterRules(data).ok, `경우 ${index}`).toBe(false);
    }
  });
});

describe("룰 선언의 검사: 하위 유형, 레벨별 주문, 배경의 능력치", () => {
  type Level = { level: number; resources: unknown[]; spellPicks: number; maxSpellLevel: number };
  type Cls = { id: string; subclass: unknown; levels: Level[]; spellChoices: unknown };
  const change = (classId: string, apply: (cls: Cls) => void): unknown => {
    const data = structuredClone(RULES_DATA) as unknown as { classes: Cls[] };
    apply(data.classes.find((cls) => cls.id === classId)!);
    return data;
  };
  const paths = (data: unknown): string[] => errorsOf(parseCharacterRules(data)).map((v) => v.path);

  it("하위 유형의 레벨이 레벨 표 안에 있어야 한다", () => {
    const data = change("fighter", (cls) => {
      cls.subclass = { id: "champion", name: "챔피언", level: 4 };
    });
    expect(paths(data)).toEqual(["classes[0].subclass.level"]);
  });

  it("1레벨의 주문 선택은 spellChoices로만 정한다", () => {
    const data = change("wizard", (cls) => {
      cls.levels[0]!.spellPicks = 1;
    });
    expect(paths(data)).toEqual(["classes[2].levels[0].spellPicks"]);
  });

  it("주문이 없는 클래스는 레벨별 주문 선택을 가질 수 없다", () => {
    const data = change("fighter", (cls) => {
      cls.levels[1]!.spellPicks = 1;
      cls.levels[1]!.maxSpellLevel = 1;
    });
    expect(paths(data)).toEqual(["classes[0].levels"]);
  });

  it("주문을 쓰는 클래스의 최고 단계는 1 이상이고 줄어들지 않는다", () => {
    const zero = change("wizard", (cls) => {
      cls.levels[0]!.maxSpellLevel = 0;
    });
    expect(paths(zero)).toEqual(["classes[2].levels[0].maxSpellLevel"]);
    const shrinking = change("wizard", (cls) => {
      cls.levels[1]!.maxSpellLevel = 2;
      cls.levels[2]!.maxSpellLevel = 1;
    });
    expect(paths(shrinking)).toEqual(["classes[2].levels[2].maxSpellLevel"]);
  });

  it("레벨 상승으로 고를 주문이 모자라면 거부한다", () => {
    const data = change("wizard", (cls) => {
      cls.levels[2]!.spellPicks = 9;
    });
    expect(paths(data)).toEqual(["classes[2].levels"]);
  });

  it("배경의 세 능력치는 서로 달라야 한다", () => {
    const data = structuredClone(RULES_DATA) as unknown as {
      backgrounds: { abilityOptions: string[] }[];
    };
    data.backgrounds[0]!.abilityOptions = ["str", "str", "con"];
    expect(paths(data)).toEqual(["backgrounds[0].abilityOptions"]);
  });
});

describe("시나리오 선언의 검사", () => {
  it("테스트용 시나리오 선언을 받고 적용되는 상한을 붙인다", () => {
    const parsed = unwrap(parseScenarioDeclaration(SCENARIO_DATA));
    expect(parsed.effectiveLimits.maxOperations).toBe(6);
  });

  it("정합성이 깨진 선언을 거부한다", () => {
    const base = structuredClone(SCENARIO_DATA);
    const cases: unknown[] = [
      { ...base, extra: 1 },
      { ...base, startLocationId: "nowhere" },
      { ...base, locations: [base.locations[0], base.locations[0]] },
      { ...base, npcs: [base.npcs[0], base.npcs[0]] },
      { ...base, flags: [base.flags[0], base.flags[0]] },
      { ...base, items: [base.items[0], base.items[0]] },
      { ...base, milestones: ["a", "a"] },
      { ...base, endings: ["a", "a"] },
      { ...base, endings: [] },
      { ...base, flags: [{ ...base.flags[0], initial: "yes" }] },
      { ...base, flags: [{ ...base.flags[1], initial: 9 }] },
      { ...base, flags: [{ ...base.flags[1], initial: "많음" }] },
      { ...base, flags: [{ ...base.flags[1], type: { kind: "number", min: 5, max: 1 } }] },
      { ...base, flags: [{ ...base.flags[2], initial: "ajar" }] },
      {
        ...base,
        items: [{ catalogId: "bad", item: { name: "검", description: "", kind: "weapon" } }],
      },
      {
        ...base,
        items: [
          {
            catalogId: "bad",
            item: {
              name: "검",
              description: "",
              kind: "weapon",
              weapon: { damage: "세게", ability: "str" },
            },
          },
        ],
      },
      {
        ...base,
        items: [
          {
            catalogId: "bad",
            item: { name: "돌", description: "", kind: "gear", shield: { bonus: 1 } },
          },
        ],
      },
    ];
    for (const [index, data] of cases.entries()) {
      expect(parseScenarioDeclaration(data).ok, `경우 ${index}`).toBe(false);
    }
  });

  it("상한의 조정은 절대 한계 안에서만 받는다", () => {
    const adjusted = unwrap(
      parseScenarioDeclaration({ ...SCENARIO_DATA, limits: { maxAmount: 100, maxChecks: 6 } }),
    );
    expect(adjusted.effectiveLimits.maxAmount).toBe(100);
    expect(adjusted.effectiveLimits.maxChecks).toBe(6);

    const over = errorsOf(
      parseScenarioDeclaration({
        ...SCENARIO_DATA,
        limits: { maxAmount: HARD_LIMITS.maxAmount + 1 },
      }),
    );
    expect(over[0]?.code).toBe("limit_exceeded");
    // 조정할 수 없는 항목은 필드 자체가 없다
    expect(
      parseScenarioDeclaration({ ...SCENARIO_DATA, limits: { maxEventLength: 9999 } }).ok,
    ).toBe(false);
  });
});

describe("게임 상태의 검사", () => {
  it("엔진이 만든 상태를 그대로 받는다", () => {
    const state = newState("wizard");
    expect(unwrap(parseGameState(structuredClone(state)))).toEqual(state);
  });

  it("모양이 틀린 상태를 거부한다", () => {
    const state = newState();
    expect(parseGameState({ ...state, extra: 1 }).ok).toBe(false);
    expect(parseGameState({ ...state, character: { ...state.character, hp: -1 } }).ok).toBe(false);
    expect(parseGameState(null).ok).toBe(false);
  });
});
