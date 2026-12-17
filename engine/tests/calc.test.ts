import { describe, expect, it } from "vitest";
import {
  abilityModifier,
  attackModifier,
  checkModifier,
  proficiencyBonusForLevel,
  spellSaveDc,
  weaponDamageModifier,
} from "../src/calc/abilities.js";
import { armorClass } from "../src/calc/armor.js";
import { initialMaxHp, levelUpHpGain } from "../src/calc/hp.js";
import { derivedStats } from "../src/character/derive.js";
import { CHARACTER, newState, resolveOk, ruling } from "./fixtures/index.js";
import { rule } from "./helpers.js";

describe("계산 규칙", () => {
  it(rule("CALC-1", "능력 수정치는 음수에서도 내림이다"), () => {
    const expected: [number, number][] = [
      [1, -5],
      [8, -1],
      [9, -1],
      [10, 0],
      [11, 0],
      [12, 1],
      [15, 2],
      [20, 5],
    ];
    for (const [score, modifier] of expected) expect(abilityModifier(score)).toBe(modifier);
  });

  it(rule("CALC-2", "숙련 보너스는 1~4레벨에 +2, 5레벨부터 +3"), () => {
    expect([1, 2, 3, 4, 5, 8, 9, 20].map(proficiencyBonusForLevel)).toEqual([
      2, 2, 2, 2, 3, 3, 4, 6,
    ]);
  });

  it(rule("CALC-3", "기술 판정은 숙련돼 있으면 숙련 보너스를, 전문화면 두 배를 더한다"), () => {
    const rogue = newState("rogue").character; // 민첩 15(+2), 지혜 10(0), 매력 14(+2)
    // 전문화: stealth
    expect(checkModifier(rogue, "dex", { kind: "skill", skill: "stealth" })).toBe(2 + 4);
    // 숙련: acrobatics
    expect(checkModifier(rogue, "dex", { kind: "skill", skill: "acrobatics" })).toBe(2 + 2);
    // 숙련 없음: sleight_of_hand
    expect(checkModifier(rogue, "dex", { kind: "skill", skill: "sleight_of_hand" })).toBe(2);
  });

  it(rule("CALC-4", "내성 굴림은 숙련된 능력에만 숙련 보너스를 더한다"), () => {
    const fighter = newState("fighter").character; // 근력 15(+2), 지혜 13(+1)
    expect(checkModifier(fighter, "str", { kind: "save" })).toBe(4);
    expect(checkModifier(fighter, "wis", { kind: "save" })).toBe(1);
  });

  it(rule("CALC-5", "숙련 없는 능력 판정은 능력 수정치만 쓴다"), () => {
    const fighter = newState("fighter").character; // 지능 8(-1)
    expect(checkModifier(fighter, "int", { kind: "none" })).toBe(-1);
    expect(checkModifier(fighter, "str", { kind: "none" })).toBe(2);
  });

  it(rule("CALC-6", "공격 굴림은 능력 수정치에 숙련 보너스를 더한다"), () => {
    expect(attackModifier(newState("fighter").character, "str")).toBe(4);
    expect(attackModifier(newState("wizard").character, "int")).toBe(4);
  });

  it(rule("CALC-7", "주문 내성 난이도는 8 + 숙련 보너스 + 능력 수정치"), () => {
    const wizard = newState("wizard");
    expect(spellSaveDc(wizard.character, "int")).toBe(12);
    expect(derivedStats(wizard.character, wizard.inventory).spellSaveDc).toBe(12);
    const fighter = newState("fighter");
    expect(derivedStats(fighter.character, fighter.inventory).spellSaveDc).toBeNull();
  });

  it(rule("CALC-8", "1레벨 최대 HP는 HP 주사위 최댓값 + 건강 수정치, 최소 1"), () => {
    expect(initialMaxHp(10, 14)).toBe(12);
    expect(initialMaxHp(6, 8)).toBe(5);
    expect(initialMaxHp(6, 1)).toBe(1);
  });

  it(rule("CALC-9", "레벨 상승 시 HP 증가는 주사위 절반 + 1 + 건강 수정치, 최소 1"), () => {
    expect(levelUpHpGain(10, 14)).toBe(8);
    expect(levelUpHpGain(6, 13)).toBe(5);
    expect(levelUpHpGain(6, 1)).toBe(1);
  });

  it(rule("CALC-10", "방어도는 입을 수 있는 가장 좋은 방어구와 방패로 계산한다"), () => {
    const fighter = newState("fighter"); // 사슬 갑옷 16(민첩 없음) + 방패 2
    expect(armorClass(fighter.character, fighter.inventory)).toBe(18);
    const rogue = newState("rogue"); // 가죽 11 + 민첩 2
    expect(armorClass(rogue.character, rogue.inventory)).toBe(13);
    const cleric = newState("cleric"); // 비늘 14 + min(-1, 2) + 방패 2
    expect(armorClass(cleric.character, cleric.inventory)).toBe(15);
    const wizard = newState("wizard"); // 방어구 없음: 10 + 민첩 2
    expect(armorClass(wizard.character, wizard.inventory)).toBe(12);
  });

  it(rule("CALC-10", "숙련되지 않은 방어구와 방패는 세지 않는다"), () => {
    const wizard = newState("wizard");
    const fighterGear = newState("fighter").inventory;
    expect(armorClass(wizard.character, fighterGear)).toBe(12);
    // 민첩 상한이 있는 방어구: 비늘 갑옷은 민첩을 2까지만 더한다
    const rogueSheet = { ...newState("rogue").character, armorProficiencies: ["medium" as const] };
    expect(armorClass(rogueSheet, newState("cleric").inventory)).toBe(16);
  });

  it(rule("CALC-11", "무기 피해에는 무기의 능력 수정치를 더하고 finesse는 높은 쪽을 쓴다"), () => {
    const rogue = newState("rogue").character; // 근력 8(-1), 민첩 15(+2)
    expect(weaponDamageModifier(rogue, { damage: "1d6", ability: "finesse" })).toBe(2);
    expect(weaponDamageModifier(rogue, { damage: "1d6", ability: "str" })).toBe(-1);
    expect(weaponDamageModifier(rogue, { damage: "1d6", ability: "dex" })).toBe(2);
    const fighter = newState("fighter").character; // 근력 15(+2), 민첩 12(+1)
    expect(weaponDamageModifier(fighter, { damage: "1d4", ability: "finesse" })).toBe(2);
  });

  it(rule("CALC-12", "피해량은 수정치가 음수여도 0보다 작아지지 않는다"), () => {
    const state = newState("fighter");
    const resolved = resolveOk(
      state,
      ruling({ operations: [{ op: "damage", target: CHARACTER, amount: { dice: "1d4-5" } }] }),
      [1],
    );
    expect(resolved.nextState.character.hp).toBe(state.character.hp);
    expect(resolved.appliedOperations[0]?.effect).toEqual({ requested: 0, applied: 0 });
  });
});
