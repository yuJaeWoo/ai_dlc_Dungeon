// 웹과 API가 함께 쓰는 기본 값.

export const ABILITY_IDS = ["str", "dex", "con", "int", "wis", "cha"] as const;
/** 근력, 민첩, 건강, 지능, 지혜, 매력 */
export type AbilityId = (typeof ABILITY_IDS)[number];

export const SKILL_IDS = [
  "athletics",
  "acrobatics",
  "sleight_of_hand",
  "stealth",
  "arcana",
  "history",
  "investigation",
  "nature",
  "religion",
  "animal_handling",
  "insight",
  "medicine",
  "perception",
  "survival",
  "deception",
  "intimidation",
  "performance",
  "persuasion",
] as const;
export type SkillId = (typeof SKILL_IDS)[number];

/** 기술이 기대는 능력치. SRD를 따른다. */
export const SKILL_ABILITY: Readonly<Record<SkillId, AbilityId>> = {
  athletics: "str",
  acrobatics: "dex",
  sleight_of_hand: "dex",
  stealth: "dex",
  arcana: "int",
  history: "int",
  investigation: "int",
  nature: "int",
  religion: "int",
  animal_handling: "wis",
  insight: "wis",
  medicine: "wis",
  perception: "wis",
  survival: "wis",
  deception: "cha",
  intimidation: "cha",
  performance: "cha",
  persuasion: "cha",
};

export const ATTITUDES = ["hostile", "unfriendly", "neutral", "friendly", "allied"] as const;
/** 적대, 비우호, 중립, 우호, 동맹 */
export type Attitude = (typeof ATTITUDES)[number];

export const ADVANTAGE_MODES = ["normal", "advantage", "disadvantage"] as const;
export type AdvantageMode = (typeof ADVANTAGE_MODES)[number];

export const DIFFICULTY_TIERS = [5, 10, 15, 20, 25, 30] as const;
export type DifficultyTier = (typeof DIFFICULTY_TIERS)[number];

export const RECOVERY_KINDS = ["short_rest", "long_rest"] as const;
export type RecoveryKind = (typeof RECOVERY_KINDS)[number];

export const HIT_DICE = [6, 8, 10, 12] as const;
export type HitDie = (typeof HIT_DICE)[number];
