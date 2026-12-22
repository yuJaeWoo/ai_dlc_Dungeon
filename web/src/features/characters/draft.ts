// 캐릭터 만들기의 초안 (domain-entities.md 5장). 순수한 함수들이다.
// 화면이 거르는 것은 개수와 빈 값뿐이고, 규칙의 판단은 API가 한다 (W-CHR-5).
import {
  ABILITY_IDS,
  type AbilityId,
  type CharacterInput,
  type CharacterOptions,
  type FieldError,
  type SkillId,
} from "@aidlc-dungeon/shared";

export const STEPS = ["class", "background", "abilities", "skills_spells", "confirm"] as const;
export type CreatorStep = (typeof STEPS)[number];

export const STEP_NAME: Record<CreatorStep, string> = {
  class: "클래스",
  background: "배경",
  abilities: "능력치",
  skills_spells: "기술과 주문",
  confirm: "이름과 확인",
};

export interface CharacterDraft {
  step: CreatorStep;
  classId: string | null;
  backgroundId: string | null;
  abilities: Record<AbilityId, number | null>;
  backgroundBonus: Partial<Record<AbilityId, 1 | 2>>;
  classSkills: SkillId[];
  expertise: SkillId[];
  spellIds: string[];
  name: string;
  /** 앞 단계를 바꿔 지워진 것의 안내 (W-CHR-4) */
  cleared: string[];
  fieldErrors: FieldError[];
}

export function emptyDraft(): CharacterDraft {
  return {
    step: "class",
    classId: null,
    backgroundId: null,
    abilities: { str: null, dex: null, con: null, int: null, wis: null, cha: null },
    backgroundBonus: {},
    classSkills: [],
    expertise: [],
    spellIds: [],
    name: "",
    cleared: [],
    fieldErrors: [],
  };
}

export const classOf = (options: CharacterOptions, draft: CharacterDraft) =>
  options.classes.find((entry) => entry.id === draft.classId) ?? null;
export const backgroundOf = (options: CharacterOptions, draft: CharacterDraft) =>
  options.backgrounds.find((entry) => entry.id === draft.backgroundId) ?? null;

/** 지금 숙련된 기술: 배경이 준 것과 고른 것 */
export function proficientSkills(options: CharacterOptions, draft: CharacterDraft): SkillId[] {
  const fromBackground = backgroundOf(options, draft)?.skillProficiencies ?? [];
  return [...new Set([...fromBackground, ...draft.classSkills])];
}

/** 이 클래스가 만들 때 고를 수 있는 주문 */
export function spellCandidates(options: CharacterOptions, draft: CharacterDraft) {
  const cls = classOf(options, draft);
  if (cls === null || cls.spellChoices === null) return [];
  return options.spells.filter((spell) => spell.classIds.includes(cls.id) && spell.level <= 1);
}

/** 고른 주문의 레벨별 수 */
export function spellCounts(options: CharacterOptions, draft: CharacterDraft) {
  const level = new Map(options.spells.map((spell) => [spell.id, spell.level]));
  let cantrips = 0;
  let level1 = 0;
  for (const id of draft.spellIds) {
    if (level.get(id) === 0) cantrips += 1;
    else if (level.get(id) === 1) level1 += 1;
  }
  return { cantrips, level1 };
}

export function selectClass(draft: CharacterDraft, classId: string): CharacterDraft {
  if (draft.classId === classId) return draft;
  const cleared: string[] = [];
  if (draft.classSkills.length > 0) cleared.push("클래스 기술");
  if (draft.expertise.length > 0) cleared.push("전문화");
  if (draft.spellIds.length > 0) cleared.push("주문");
  return { ...draft, classId, classSkills: [], expertise: [], spellIds: [], cleared };
}

export function selectBackground(
  draft: CharacterDraft,
  options: CharacterOptions,
  backgroundId: string,
): CharacterDraft {
  if (draft.backgroundId === backgroundId) return draft;
  const granted =
    options.backgrounds.find((entry) => entry.id === backgroundId)?.skillProficiencies ?? [];
  const cleared: string[] = [];
  if (Object.keys(draft.backgroundBonus).length > 0) cleared.push("배경의 능력치 상승");
  const classSkills = draft.classSkills.filter((skill) => !granted.includes(skill));
  if (classSkills.length !== draft.classSkills.length) cleared.push("배경과 겹치는 클래스 기술");
  const proficient = new Set<SkillId>([...granted, ...classSkills]);
  const expertise = draft.expertise.filter((skill) => proficient.has(skill));
  if (expertise.length !== draft.expertise.length) cleared.push("숙련이 사라진 기술의 전문화");
  return { ...draft, backgroundId, backgroundBonus: {}, classSkills, expertise, cleared };
}

/** 표준 배열의 수 가운데 이 능력치가 고를 수 있는 것. 다른 능력치가 쓴 수는 빠진다. */
export function availableScores(
  options: CharacterOptions,
  draft: CharacterDraft,
  ability: AbilityId,
): number[] {
  const pool = [...options.standardArray];
  for (const id of ABILITY_IDS) {
    const used = draft.abilities[id];
    if (id === ability || used === null) continue;
    const index = pool.indexOf(used);
    if (index !== -1) pool.splice(index, 1);
  }
  return [...new Set(pool)].sort((a, b) => b - a);
}

export function setAbility(
  draft: CharacterDraft,
  ability: AbilityId,
  score: number | null,
): CharacterDraft {
  return { ...draft, abilities: { ...draft.abilities, [ability]: score } };
}

export function setBonus(
  draft: CharacterDraft,
  ability: AbilityId,
  bonus: 0 | 1 | 2,
): CharacterDraft {
  const next: Partial<Record<AbilityId, 1 | 2>> = {};
  for (const id of ABILITY_IDS) {
    const value = id === ability ? bonus : (draft.backgroundBonus[id] ?? 0);
    if (value !== 0) next[id] = value;
  }
  return { ...draft, backgroundBonus: next };
}

export function toggleClassSkill(
  draft: CharacterDraft,
  options: CharacterOptions,
  skill: SkillId,
): CharacterDraft {
  const cls = classOf(options, draft);
  if (cls === null) return draft;
  if (draft.classSkills.includes(skill)) {
    return {
      ...draft,
      classSkills: draft.classSkills.filter((entry) => entry !== skill),
      // 숙련이 사라지면 전문화도 사라진다
      expertise: draft.expertise.filter((entry) => entry !== skill),
    };
  }
  if (draft.classSkills.length >= cls.skillChoices.count) return draft;
  return { ...draft, classSkills: [...draft.classSkills, skill] };
}

export function toggleExpertise(
  draft: CharacterDraft,
  options: CharacterOptions,
  skill: SkillId,
): CharacterDraft {
  const cls = classOf(options, draft);
  if (cls === null) return draft;
  if (draft.expertise.includes(skill)) {
    return { ...draft, expertise: draft.expertise.filter((entry) => entry !== skill) };
  }
  if (draft.expertise.length >= cls.expertiseCount) return draft;
  if (!proficientSkills(options, draft).includes(skill)) return draft;
  return { ...draft, expertise: [...draft.expertise, skill] };
}

/** 이 주문을 더 고를 수 있는가 (W-CHR-9) */
export function canAddSpell(
  options: CharacterOptions,
  draft: CharacterDraft,
  level: number,
): boolean {
  const choices = classOf(options, draft)?.spellChoices ?? null;
  if (choices === null) return false;
  const counts = spellCounts(options, draft);
  return level === 0 ? counts.cantrips < choices.cantrips : counts.level1 < choices.level1;
}

function bonusValid(options: CharacterOptions, draft: CharacterDraft): boolean {
  const background = backgroundOf(options, draft);
  if (background === null) return false;
  const entries = Object.entries(draft.backgroundBonus) as [AbilityId, 1 | 2][];
  if (!entries.every(([ability]) => background.abilityOptions.includes(ability))) return false;
  const values = entries.map(([, value]) => value).sort((a, b) => b - a);
  const shape = values.join(",");
  return shape === "2,1" || shape === "1,1,1";
}

function abilitiesPlaced(options: CharacterOptions, draft: CharacterDraft): boolean {
  const placed = ABILITY_IDS.map((id) => draft.abilities[id]);
  if (placed.some((value) => value === null)) return false;
  const sorted = (values: (number | null)[]) => [...values].sort().join(",");
  return sorted(placed) === sorted(options.standardArray);
}

/** 단계의 조건이 채워졌는가 (W-CHR-2, W-CHR-5) */
export function stepComplete(
  options: CharacterOptions,
  draft: CharacterDraft,
  step: CreatorStep,
): boolean {
  const cls = classOf(options, draft);
  switch (step) {
    case "class":
      return cls !== null;
    case "background":
      return backgroundOf(options, draft) !== null;
    case "abilities":
      return abilitiesPlaced(options, draft) && bonusValid(options, draft);
    case "skills_spells": {
      if (cls === null) return false;
      if (draft.classSkills.length !== cls.skillChoices.count) return false;
      if (draft.expertise.length !== cls.expertiseCount) return false;
      if (cls.spellChoices === null) return true;
      const counts = spellCounts(options, draft);
      return (
        counts.cantrips === cls.spellChoices.cantrips && counts.level1 === cls.spellChoices.level1
      );
    }
    case "confirm":
      return draft.name.trim() !== "";
  }
}

/** 이 단계로 갈 수 있는가. 앞 단계가 모두 채워져야 한다. */
export function canEnter(
  options: CharacterOptions,
  draft: CharacterDraft,
  step: CreatorStep,
): boolean {
  return STEPS.slice(0, STEPS.indexOf(step)).every((earlier) =>
    stepComplete(options, draft, earlier),
  );
}

export function goTo(
  options: CharacterOptions,
  draft: CharacterDraft,
  step: CreatorStep,
): CharacterDraft {
  if (!canEnter(options, draft, step)) return draft;
  // 지워진 것의 안내는 한 번 보여 주고 지운다
  return { ...draft, step, cleared: draft.step === step ? draft.cleared : [] };
}

export function toInput(draft: CharacterDraft): CharacterInput | null {
  if (draft.classId === null || draft.backgroundId === null) return null;
  const abilities = {} as Record<AbilityId, number>;
  for (const id of ABILITY_IDS) {
    const value = draft.abilities[id];
    if (value === null) return null;
    abilities[id] = value;
  }
  return {
    name: draft.name.trim(),
    classId: draft.classId,
    backgroundId: draft.backgroundId,
    abilities,
    backgroundBonus: draft.backgroundBonus,
    classSkills: draft.classSkills,
    expertise: draft.expertise,
    spellIds: draft.spellIds,
  };
}

const FIELD_STEP: Record<string, CreatorStep> = {
  classId: "class",
  backgroundId: "background",
  abilities: "abilities",
  backgroundBonus: "abilities",
  classSkills: "skills_spells",
  expertise: "skills_spells",
  spellIds: "skills_spells",
  name: "confirm",
};

/** 검증 오류가 속한 단계. 화면의 입력과 맞지 않으면 null (W-CHR-6) */
export function stepOfField(field: string): CreatorStep | null {
  return FIELD_STEP[field.split(".")[0] ?? ""] ?? null;
}

/** 이 단계의 위에 보여 줄 오류의 글. 이름의 오류는 입력 칸 옆에 보이므로 뺀다. */
export function errorsOfStep(draft: CharacterDraft, step: CreatorStep): string[] {
  return draft.fieldErrors
    .filter((error) => stepOfField(error.field) === step && error.field.split(".")[0] !== "name")
    .map((error) => error.message);
}

/** 화면의 입력과 맞지 않는 오류의 글. 5단계의 위에 그대로 보여 준다 (W-CHR-6) */
export function unmatchedErrors(draft: CharacterDraft): string[] {
  return draft.fieldErrors
    .filter((error) => stepOfField(error.field) === null)
    .map((error) => error.message);
}

/** API의 검증 오류를 초안에 싣고, 오류가 있는 가장 앞 단계로 옮긴다. */
export function applyFieldErrors(draft: CharacterDraft, fields: FieldError[]): CharacterDraft {
  const steps = fields.map((error) => stepOfField(error.field) ?? "confirm");
  const first = STEPS.find((step) => steps.includes(step)) ?? "confirm";
  return { ...draft, fieldErrors: fields, step: first, cleared: [] };
}
