import { ARMOR_CATEGORIES, type CharacterInput, type CharacterSheet } from "@aidlc-dungeon/shared";
import { z } from "zod";
import {
  abilityIdSchema,
  hitDieSchema,
  idSchema,
  intSchema,
  recoveryKindSchema,
  skillIdSchema,
  type Assert,
  type Same,
} from "./primitives.js";

export const abilityScoresSchema = z.strictObject({
  str: intSchema,
  dex: intSchema,
  con: intSchema,
  int: intSchema,
  wis: intSchema,
  cha: intSchema,
});

const bonusSchema = z.union([z.literal(1), z.literal(2)]).optional();

/** 배경의 능력치 상승. 배분의 규칙(CHAR-11)은 character/validate.ts가 본다. */
export const backgroundBonusSchema = z.strictObject({
  str: bonusSchema,
  dex: bonusSchema,
  con: bonusSchema,
  int: bonusSchema,
  wis: bonusSchema,
  cha: bonusSchema,
});

/** 모양만 본다. 길이와 선택의 규칙(CHAR)은 character/validate.ts가 본다. */
export const characterInputSchema = z.strictObject({
  name: z.string().max(200),
  classId: idSchema,
  backgroundId: idSchema,
  abilities: abilityScoresSchema,
  backgroundBonus: backgroundBonusSchema,
  classSkills: z.array(skillIdSchema).max(18),
  expertise: z.array(skillIdSchema).max(18),
  spellIds: z.array(idSchema).max(50),
});

export const resourceSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1).max(60),
  current: intSchema.min(0),
  max: intSchema.min(0),
  recoversOn: recoveryKindSchema,
});

export const knownSpellSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1).max(60),
  level: intSchema.min(0).max(9),
});

export const armorCategorySchema = z.enum(ARMOR_CATEGORIES);

export const characterSheetSchema = z.strictObject({
  name: z.string().min(1).max(200),
  classId: idSchema,
  className: z.string().min(1).max(60),
  backgroundId: idSchema,
  backgroundName: z.string().min(1).max(60),
  level: intSchema.min(1).max(20),
  subclassName: z.string().min(1).max(60).nullable(),
  abilities: abilityScoresSchema,
  proficiencyBonus: intSchema,
  skillProficiencies: z.array(skillIdSchema).max(18),
  expertise: z.array(skillIdSchema).max(18),
  saveProficiencies: z.array(abilityIdSchema).max(6),
  armorProficiencies: z.array(armorCategorySchema).max(4),
  castingAbility: abilityIdSchema.nullable(),
  hitDie: hitDieSchema,
  maxHp: intSchema.min(1),
  hp: intSchema.min(0),
  resources: z.array(resourceSchema).max(50),
  spells: z.array(knownSpellSchema).max(100),
  pendingSpellPicks: intSchema.min(0).max(100),
});

/** 주문 고르기의 입력. 모양만 본다. */
export const chooseSpellsInputSchema = z.strictObject({
  spellIds: z.array(idSchema).max(50),
});

export type CharacterInputMatches = Assert<
  Same<z.infer<typeof characterInputSchema>, CharacterInput>
>;
export type CharacterSheetMatches = Assert<
  Same<z.infer<typeof characterSheetSchema>, CharacterSheet>
>;
