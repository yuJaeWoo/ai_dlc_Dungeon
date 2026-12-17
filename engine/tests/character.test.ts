import { describe, expect, it } from "vitest";
import { deriveCharacter } from "../src/character/derive.js";
import { validateCharacterInput } from "../src/character/validate.js";
import { buildInitialState } from "../src/state/initial.js";
import { chooseSpells, spellChoiceOffer } from "../src/character/spells.js";
import { toCarriedCharacter } from "../src/character/carry.js";
import { resolveRuling } from "../src/ruling/resolve.js";
import { createFixedDice } from "../src/dice/dice.js";
import { parseCharacterRules } from "../src/schema/rules-data.js";
import { parseGameState } from "../src/schema/state.js";
import {
  errorsOf,
  INPUTS,
  newState,
  RULES_DATA,
  rules,
  ruling,
  scenario,
  scenarioWith,
  unwrap,
} from "./fixtures/index.js";
import { rule } from "./helpers.js";

const fields = (input: unknown): string[] =>
  errorsOf(validateCharacterInput(rules, input)).map((error) => error.field);

describe("캐릭터 생성 입력의 검증", () => {
  it("올바른 입력을 받는다", () => {
    for (const input of Object.values(INPUTS)) {
      expect(validateCharacterInput(rules, input).ok).toBe(true);
    }
  });

  it("모양이 틀린 입력은 필드와 함께 거부한다", () => {
    expect(fields({ ...INPUTS.fighter, name: 3 })).toEqual(["name"]);
    expect(fields({ ...INPUTS.fighter, extra: true })).toEqual(["input"]);
    expect(fields("캐릭터")).toEqual(["input"]);
  });

  it(rule("CHAR-1", "이름은 다듬은 뒤 1자 이상 20자 이하"), () => {
    expect(fields({ ...INPUTS.fighter, name: "   " })).toEqual(["name"]);
    expect(fields({ ...INPUTS.fighter, name: "가".repeat(21) })).toEqual(["name"]);
    const trimmed = unwrap(validateCharacterInput(rules, { ...INPUTS.fighter, name: "  서진  " }));
    expect(trimmed.name).toBe("서진");
    expect(validateCharacterInput(rules, { ...INPUTS.fighter, name: "가".repeat(20) }).ok).toBe(
      true,
    );
  });

  it(rule("CHAR-2", "없는 클래스와 배경을 거부하고 거기서 멈춘다"), () => {
    expect(fields({ ...INPUTS.fighter, classId: "bard" })).toEqual(["classId"]);
    expect(fields({ ...INPUTS.fighter, classId: "bard", backgroundId: "noble" })).toEqual([
      "classId",
      "backgroundId",
    ]);
  });

  it(rule("CHAR-3", "시트의 능력치는 표준 배열의 배치에 배경의 상승을 더한 값이다"), () => {
    expect(deriveCharacter(rules, INPUTS.fighter).sheet.abilities).toEqual({
      str: 15,
      dex: 13,
      con: 15,
      int: 8,
      wis: 13,
      cha: 11,
    });
    expect(deriveCharacter(rules, INPUTS.rogue).sheet.abilities).toMatchObject({
      dex: 15,
      con: 15,
      cha: 15,
    });
  });

  it(rule("CHAR-11", "배경의 능력치 상승은 정해진 셋 안에서 +2와 +1 또는 +1 셋이다"), () => {
    const base = INPUTS.fighter;
    // 병사는 민첩, 건강, 매력을 올릴 수 있다
    for (const backgroundBonus of [
      { dex: 2, con: 1 },
      { cha: 2, dex: 1 },
      { dex: 1, con: 1, cha: 1 },
    ]) {
      expect(validateCharacterInput(rules, { ...base, backgroundBonus }).ok).toBe(true);
    }
    const rejected: unknown[] = [
      {},
      { dex: 1 },
      { dex: 2 },
      { dex: 1, con: 1 },
      { dex: 2, con: 2 },
      { dex: 2, con: 1, cha: 1 },
      // 배경이 정하지 않은 능력치
      { str: 2, dex: 1 },
      { str: 1, dex: 1, con: 1 },
    ];
    for (const backgroundBonus of rejected) {
      expect(fields({ ...base, backgroundBonus }), JSON.stringify(backgroundBonus)).toContain(
        "backgroundBonus",
      );
    }
    // 모양이 틀린 값
    expect(fields({ ...base, backgroundBonus: { dex: 3, con: 1 } })).toEqual(["backgroundBonus"]);
    expect(fields({ ...base, backgroundBonus: { luck: 1 } })).toEqual(["backgroundBonus"]);
  });

  it(rule("CHAR-11", "상승을 더한 능력치는 20을 넘을 수 없다"), () => {
    const high = unwrap(
      parseCharacterRules({ ...RULES_DATA, standardArray: [19, 14, 13, 12, 10, 8] }),
    );
    const input = {
      ...INPUTS.fighter,
      abilities: { str: 14, dex: 19, con: 13, int: 8, wis: 12, cha: 10 },
    };
    const over = validateCharacterInput(high, { ...input, backgroundBonus: { dex: 2, con: 1 } });
    expect(errorsOf(over).map((error) => error.field)).toEqual(["backgroundBonus"]);
    expect(validateCharacterInput(high, { ...input, backgroundBonus: { dex: 1, con: 2 } }).ok).toBe(
      true,
    );
  });

  it(rule("CHAR-3", "능력치는 표준 배열을 정확히 한 번씩 써야 한다"), () => {
    const allHigh = { str: 15, dex: 15, con: 15, int: 15, wis: 15, cha: 15 };
    expect(fields({ ...INPUTS.fighter, abilities: allHigh })).toEqual(["abilities"]);
    const oneOff = { ...INPUTS.fighter.abilities, cha: 11 };
    expect(fields({ ...INPUTS.fighter, abilities: oneOff })).toEqual(["abilities"]);
  });

  it(rule("CHAR-4", "클래스 기술은 허용 목록에서 정해진 수만큼 중복 없이 고른다"), () => {
    expect(fields({ ...INPUTS.fighter, classSkills: ["perception"] })).toEqual(["classSkills"]);
    expect(fields({ ...INPUTS.fighter, classSkills: ["perception", "perception"] })).toEqual([
      "classSkills",
    ]);
    expect(fields({ ...INPUTS.fighter, classSkills: ["perception", "arcana"] })).toEqual([
      "classSkills",
    ]);
  });

  it(rule("CHAR-5", "배경이 주는 기술은 클래스 기술로 고를 수 없다"), () => {
    // 병사가 athletics를 준다
    expect(fields({ ...INPUTS.fighter, classSkills: ["perception", "athletics"] })).toEqual([
      "classSkills",
    ]);
  });

  it(rule("CHAR-6", "전문화는 숙련된 기술에서 정해진 수만큼 중복 없이 고른다"), () => {
    expect(fields({ ...INPUTS.rogue, expertise: ["stealth"] })).toEqual(["expertise"]);
    expect(fields({ ...INPUTS.rogue, expertise: ["stealth", "stealth"] })).toEqual(["expertise"]);
    expect(fields({ ...INPUTS.rogue, expertise: ["stealth", "arcana"] })).toEqual(["expertise"]);
    expect(fields({ ...INPUTS.fighter, expertise: ["perception"] })).toEqual(["expertise"]);
    // 배경이 준 기술도 전문화할 수 있다
    expect(
      validateCharacterInput(rules, { ...INPUTS.rogue, expertise: ["stealth", "athletics"] }).ok,
    ).toBe(true);
  });

  it(rule("CHAR-7", "주문이 없는 클래스는 주문을 고를 수 없다"), () => {
    expect(fields({ ...INPUTS.fighter, spellIds: ["fire_bolt"] })).toEqual(["spellIds"]);
  });

  it(rule("CHAR-8", "주문은 클래스가 허용한 것에서 레벨별 정해진 수만큼 고른다"), () => {
    const wizard = INPUTS.wizard;
    expect(fields({ ...wizard, spellIds: ["fire_bolt", "light", "magic_missile"] })).toEqual([
      "spellIds",
    ]);
    expect(
      fields({ ...wizard, spellIds: ["fire_bolt", "fire_bolt", "magic_missile", "burning_hands"] }),
    ).toContain("spellIds");
    // 성직자의 주문
    expect(
      fields({ ...wizard, spellIds: ["fire_bolt", "light", "magic_missile", "cure_wounds"] }),
    ).toContain("spellIds");
    // 없는 주문
    expect(
      fields({ ...wizard, spellIds: ["fire_bolt", "light", "magic_missile", "wish"] }),
    ).toContain("spellIds");
    // 소마법 3개와 1레벨 1개: 합은 맞지만 구성이 틀리다
    expect(
      fields({ ...wizard, spellIds: ["fire_bolt", "light", "mage_hand", "magic_missile"] }),
    ).toEqual(["spellIds"]);
  });

  it("여러 필드의 오류를 한 번에 모아 돌려준다", () => {
    const errors = fields({
      ...INPUTS.fighter,
      name: "",
      classSkills: ["perception"],
      spellIds: ["fire_bolt"],
    });
    expect(errors).toEqual(["name", "classSkills", "spellIds"]);
  });
});

describe("캐릭터 시트 만들기", () => {
  it(rule("CHAR-9", "캐릭터는 1레벨, 가득 찬 HP와 자원으로 만들어진다"), () => {
    const fighter = deriveCharacter(rules, INPUTS.fighter).sheet;
    expect(fighter).toMatchObject({
      name: "서진",
      className: "전사",
      backgroundName: "병사",
      level: 1,
      proficiencyBonus: 2,
      maxHp: 12,
      hp: 12,
      hitDie: 10,
      castingAbility: null,
      subclassName: null,
      pendingSpellPicks: 0,
      skillProficiencies: ["athletics", "intimidation", "perception", "survival"],
      saveProficiencies: ["str", "con"],
    });
    expect(fighter.resources).toEqual([
      { id: "second_wind", name: "재기의 바람", current: 1, max: 1, recoversOn: "short_rest" },
    ]);

    const wizard = deriveCharacter(rules, INPUTS.wizard).sheet;
    expect(wizard.maxHp).toBe(7);
    expect(wizard.castingAbility).toBe("int");
    expect(wizard.resources[0]).toMatchObject({ id: "spell_slot_1", current: 2, max: 2 });
    expect(wizard.spells).toEqual([
      { id: "fire_bolt", name: "화염 화살", level: 0 },
      { id: "light", name: "빛", level: 0 },
      { id: "magic_missile", name: "마법 화살", level: 1 },
      { id: "burning_hands", name: "불타는 손길", level: 1 },
    ]);

    // 건강 13에 배경의 +2가 더해져 수정치가 +2다
    expect(deriveCharacter(rules, INPUTS.rogue).sheet).toMatchObject({
      maxHp: 10,
      expertise: ["stealth", "perception"],
      resources: [],
    });
    expect(deriveCharacter(rules, INPUTS.cleric).sheet).toMatchObject({
      maxHp: 10,
      castingAbility: "wis",
    });
  });

  it(rule("CHAR-10", "시작 소지품은 클래스의 것과 배경의 것을 합친 것이다"), () => {
    const derived = deriveCharacter(rules, INPUTS.fighter);
    expect(derived.startingItems.map((entry) => [entry.item.name, entry.quantity])).toEqual([
      ["장검", 1],
      ["사슬 갑옷", 1],
      ["방패", 1],
      ["금화", 10],
    ]);
  });

  it("검증을 통과하지 못한 입력으로는 시트를 만들지 않는다", () => {
    expect(() => deriveCharacter(rules, { ...INPUTS.fighter, name: "" })).toThrow();
  });
});

describe("시작 상태 만들기", () => {
  it("소지품에 차례로 id를 붙이고 같은 물건은 합친다", () => {
    const derived = deriveCharacter(rules, INPUTS.fighter);
    const rope = { item: { name: "밧줄", description: "", kind: "gear" as const }, quantity: 1 };
    const state = buildInitialState(
      derived.sheet,
      [...derived.startingItems, rope, rope],
      scenario,
    );
    expect(state.inventory.map((item) => [item.id, item.name, item.quantity])).toEqual([
      ["item-1", "장검", 1],
      ["item-2", "사슬 갑옷", 1],
      ["item-3", "방패", 1],
      ["item-4", "금화", 10],
      ["item-5", "밧줄", 2],
    ]);
    expect(state.nextItemSeq).toBe(6);
  });

  it("세계 상태를 선언의 초기값으로 채운다", () => {
    const state = newState();
    expect(state.world).toEqual({
      locationId: "mill_ground",
      visitedLocationIds: ["mill_ground"],
      npcs: {
        wolf: { attitude: "hostile", met: false, hp: 11, defeated: false },
        miller: { attitude: "neutral", met: false, hp: null, defeated: false },
        herbalist: { attitude: "friendly", met: false, hp: 4, defeated: false },
      },
      flags: { herbalist_rescued: false, alarm: 0, cellar_door: "locked" },
      events: [],
      usedMilestones: [],
      ending: null,
    });
  });

  it("시트를 복사해 담는다", () => {
    const derived = deriveCharacter(rules, INPUTS.fighter);
    const state = buildInitialState(derived.sheet, derived.startingItems, scenario);
    state.character.hp = 1;
    expect(derived.sheet.hp).toBe(12);
  });
});

describe("주문 고르기", () => {
  const two = scenarioWith({ milestones: ["wolf_slain", "herbalist_saved"] });
  const levelUp = (state: ReturnType<typeof newState>, milestoneId: string) =>
    unwrap(
      resolveRuling(state, ruling({ operations: [{ op: "level_up", milestoneId }] }), {
        scenario: two,
        rules,
        dice: createFixedDice([]),
      }),
    ).nextState;
  const wizardAt = (level: 2 | 3) => {
    let state = levelUp(newState("wizard", two), "wolf_slain");
    if (level === 3) state = levelUp(state, "herbalist_saved");
    return state.character;
  };
  const fieldsOf = (sheet: Parameters<typeof chooseSpells>[0], input: unknown): string[] =>
    errorsOf(chooseSpells(sheet, input, { rules })).map((error) => error.message);

  it("고를 주문이 없으면 제안도 없다", () => {
    expect(spellChoiceOffer(newState("wizard").character, rules)).toBeNull();
    expect(spellChoiceOffer(newState("fighter").character, rules)).toBeNull();
  });

  it(rule("SPELL-1", "제안은 자기 클래스의, 아직 모르는, 허용 단계의 주문만 담는다"), () => {
    // 2레벨: 1단계까지. 아는 주문(마법 화살, 불타는 손길)과 소마법은 빠진다
    expect(spellChoiceOffer(wizardAt(2), rules)).toEqual({
      picks: 1,
      maxSpellLevel: 1,
      candidateIds: ["shield_spell", "sleep"],
    });
    // 3레벨: 2단계까지
    expect(spellChoiceOffer(wizardAt(3), rules)).toEqual({
      picks: 2,
      maxSpellLevel: 2,
      candidateIds: ["shield_spell", "sleep", "misty_step", "web"],
    });
  });

  it(rule("SPELL-1", "남은 수보다 많이, 중복으로, 고를 수 없는 주문을 고르면 거부한다"), () => {
    const sheet = wizardAt(2);
    expect(fieldsOf(sheet, { spellIds: [] })).toHaveLength(1);
    expect(fieldsOf(sheet, { spellIds: ["shield_spell", "sleep"] })).toHaveLength(1);
    // 이미 아는 주문, 단계가 높은 주문, 소마법, 남의 주문, 없는 주문
    for (const id of ["magic_missile", "web", "mage_hand", "cure_wounds", "wish"]) {
      expect(fieldsOf(sheet, { spellIds: [id] }), id).toEqual(["고를 수 없는 주문이 있다."]);
    }
    expect(fieldsOf(wizardAt(3), { spellIds: ["web", "web"] })).toEqual([
      "같은 주문을 두 번 고를 수 없다.",
    ]);
    // 모양이 틀린 입력
    expect(fieldsOf(sheet, { spellIds: "sleep" })).toHaveLength(1);
    expect(fieldsOf(sheet, { spellIds: ["sleep"], extra: 1 })).toHaveLength(1);
    // 고를 주문이 없는 캐릭터
    expect(fieldsOf(newState("wizard").character, { spellIds: ["sleep"] })).toEqual([
      "지금은 고를 주문이 없다.",
    ]);
  });

  it(rule("SPELL-2", "주문 목록과 고를 주문의 수만 바꾸고 입력을 고치지 않는다"), () => {
    const sheet = wizardAt(3);
    const before = structuredClone(sheet);
    const after = unwrap(chooseSpells(sheet, { spellIds: ["web"] }, { rules }));
    expect(sheet).toEqual(before);
    expect(after.spells.at(-1)).toEqual({ id: "web", name: "거미줄", level: 2 });
    expect(after.pendingSpellPicks).toBe(1);
    expect({
      ...after,
      spells: before.spells,
      pendingSpellPicks: before.pendingSpellPicks,
    }).toEqual(before);
    // 남은 수는 다음에 고를 수 있다
    const done = unwrap(chooseSpells(after, { spellIds: ["sleep"] }, { rules }));
    expect(done.pendingSpellPicks).toBe(0);
    expect(spellChoiceOffer(done, rules)).toBeNull();
  });
});

describe("캐릭터로 옮기기", () => {
  it(rule("CARRY-1", "시트는 HP와 자원을 가득 채우고 소지품은 수량과 함께 그대로 옮긴다"), () => {
    const state = newState("fighter");
    state.character.hp = 3;
    state.character.resources[0]!.current = 0;
    const frozen = structuredClone(state);
    const carried = toCarriedCharacter(state);
    expect(state).toEqual(frozen);
    expect(carried.sheet).toEqual({
      ...state.character,
      hp: state.character.maxHp,
      resources: [{ ...state.character.resources[0]!, current: 1 }],
    });
    expect(carried.items).toEqual([
      {
        item: {
          name: "장검",
          description: "잘 벼린 한손검",
          kind: "weapon",
          weapon: { damage: "1d8", ability: "str" },
        },
        quantity: 1,
      },
      {
        item: {
          name: "사슬 갑옷",
          description: "무거운 사슬 갑옷",
          kind: "armor",
          armor: { category: "heavy", baseAc: 16, dexCap: 0 },
        },
        quantity: 1,
      },
      {
        item: { name: "방패", description: "나무 방패", kind: "shield", shield: { bonus: 2 } },
        quantity: 1,
      },
      { item: { name: "금화", description: "닳은 금화", kind: "gear" }, quantity: 10 },
    ]);
  });

  it(rule("CARRY-1", "옮긴 것으로 다음 모험의 시작 상태를 만들 수 있다"), () => {
    const state = newState("wizard");
    state.character.hp = 1;
    const carried = toCarriedCharacter(state);
    const next = buildInitialState(carried.sheet, carried.items, scenario);
    expect(parseGameState(next).ok).toBe(true);
    expect(next.character.hp).toBe(next.character.maxHp);
    expect(next.inventory.map((item) => [item.name, item.quantity])).toEqual(
      state.inventory.map((item) => [item.name, item.quantity]),
    );
  });
});
