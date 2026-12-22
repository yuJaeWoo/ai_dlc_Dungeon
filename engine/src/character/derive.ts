// 캐릭터 시트 만들기 (CHAR-9, CHAR-10)와 저장하지 않는 수치의 계산.
import type {
  AbilityId,
  CharacterSheet,
  InventoryItem,
  KnownSpell,
  Resource,
} from "@aidlc-dungeon/shared";
import { allAbilityModifiers, proficiencyBonusForLevel, spellSaveDc } from "../calc/abilities.js";
import { armorClass } from "../calc/armor.js";
import { initialMaxHp } from "../calc/hp.js";
import type { DeepReadonly, ParsedRules, StartingItem } from "../types.js";
import { finalAbilities, validateCharacterInput } from "./validate.js";

export interface DerivedCharacter {
  sheet: CharacterSheet;
  startingItems: StartingItem[];
}

/**
 * 입력에서 1레벨 캐릭터 시트를 만든다.
 * 검증을 통과하지 못한 입력을 받으면 오류를 던진다. 먼저 validateCharacterInput의 결과를 확인할 것.
 */
export function deriveCharacter(
  rules: DeepReadonly<ParsedRules>,
  input: unknown,
): DerivedCharacter {
  const validated = validateCharacterInput(rules, input);
  if (!validated.ok) {
    throw new Error("검증을 통과하지 못한 입력으로 캐릭터를 만들 수 없다.");
  }
  const data = validated.value;
  const cls = rules.classes.find((c) => c.id === data.classId);
  const background = rules.backgrounds.find((b) => b.id === data.backgroundId);
  const firstLevel = cls?.levels[0];
  if (cls === undefined || background === undefined || firstLevel === undefined) {
    throw new Error("룰 선언에서 클래스나 배경을 찾을 수 없다.");
  }

  // CHAR-3: 표준 배열의 배치에 배경의 상승을 더한다
  const abilities = finalAbilities(data.abilities, data.backgroundBonus);
  const maxHp = initialMaxHp(cls.hitDie, abilities.con);
  const resources: Resource[] = firstLevel.resources.map((resource) => ({
    id: resource.id,
    name: resource.name,
    current: resource.max,
    max: resource.max,
    recoversOn: resource.recoversOn,
  }));
  const spells: KnownSpell[] = data.spellIds.map((id) => {
    const spell = rules.spells.find((candidate) => candidate.id === id);
    if (spell === undefined) throw new Error(`룰 선언에서 주문을 찾을 수 없다: ${id}`);
    return { id: spell.id, name: spell.name, level: spell.level };
  });

  const sheet: CharacterSheet = {
    name: data.name,
    classId: cls.id,
    className: cls.name,
    backgroundId: background.id,
    backgroundName: background.name,
    level: 1,
    subclassName: null,
    abilities,
    proficiencyBonus: proficiencyBonusForLevel(1),
    skillProficiencies: [...background.skillProficiencies, ...data.classSkills],
    expertise: [...data.expertise],
    saveProficiencies: [...cls.saveProficiencies],
    armorProficiencies: [...cls.armorProficiencies],
    castingAbility: cls.castingAbility,
    hitDie: cls.hitDie,
    maxHp,
    hp: maxHp,
    resources,
    spells,
    pendingSpellPicks: 0,
  };
  const startingItems = structuredClone([
    ...cls.startingItems,
    ...background.startingItems,
  ]) as StartingItem[];
  return { sheet, startingItems };
}

export interface DerivedStats {
  abilityModifiers: Record<AbilityId, number>;
  armorClass: number;
  spellSaveDc: number | null;
}

/** 시트에 저장하지 않고 그때그때 계산하는 수치. */
export function derivedStats(
  sheet: DeepReadonly<CharacterSheet>,
  inventory: DeepReadonly<InventoryItem[]>,
): DerivedStats {
  return {
    abilityModifiers: allAbilityModifiers(sheet),
    armorClass: armorClass(sheet, inventory),
    spellSaveDc: sheet.castingAbility === null ? null : spellSaveDc(sheet, sheet.castingAbility),
  };
}
