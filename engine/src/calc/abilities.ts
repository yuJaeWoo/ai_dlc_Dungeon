// 능력치에서 나오는 수치 (CALC-1 ~ CALC-7, CALC-11).
import {
  ABILITY_IDS,
  type AbilityId,
  type CharacterSheet,
  type SkillId,
  type WeaponStats,
} from "@aidlc-dungeon/shared";
import type { DeepReadonly } from "../types.js";

type Sheet = DeepReadonly<CharacterSheet>;

/** CALC-1. 음수에서도 내림이다: 능력치 9는 -1. */
export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

/** CALC-2 */
export function proficiencyBonusForLevel(level: number): number {
  return 2 + Math.floor((level - 1) / 4);
}

export function modifierOf(sheet: Sheet, ability: AbilityId): number {
  return abilityModifier(sheet.abilities[ability]);
}

export function allAbilityModifiers(sheet: Sheet): Record<AbilityId, number> {
  const result = {} as Record<AbilityId, number>;
  for (const ability of ABILITY_IDS) result[ability] = modifierOf(sheet, ability);
  return result;
}

export type Proficiency =
  | { readonly kind: "none" }
  | { readonly kind: "skill"; readonly skill: SkillId }
  | { readonly kind: "save" };

/** CALC-3, CALC-4, CALC-5 */
export function checkModifier(sheet: Sheet, ability: AbilityId, proficiency: Proficiency): number {
  const base = modifierOf(sheet, ability);
  switch (proficiency.kind) {
    case "none":
      return base;
    case "skill": {
      if (!sheet.skillProficiencies.includes(proficiency.skill)) return base;
      const multiplier = sheet.expertise.includes(proficiency.skill) ? 2 : 1;
      return base + sheet.proficiencyBonus * multiplier;
    }
    case "save":
      return sheet.saveProficiencies.includes(ability) ? base + sheet.proficiencyBonus : base;
  }
}

/** CALC-6. 캐릭터는 쓰는 모든 무기에 숙련된 것으로 본다. */
export function attackModifier(sheet: Sheet, ability: AbilityId): number {
  return modifierOf(sheet, ability) + sheet.proficiencyBonus;
}

/** CALC-7 */
export function spellSaveDc(sheet: Sheet, ability: AbilityId): number {
  return 8 + sheet.proficiencyBonus + modifierOf(sheet, ability);
}

/** CALC-11. finesse는 근력과 민첩 가운데 수정치가 높은 쪽. */
export function weaponDamageModifier(sheet: Sheet, weapon: DeepReadonly<WeaponStats>): number {
  switch (weapon.ability) {
    case "str":
      return modifierOf(sheet, "str");
    case "dex":
      return modifierOf(sheet, "dex");
    case "finesse":
      return Math.max(modifierOf(sheet, "str"), modifierOf(sheet, "dex"));
  }
}
