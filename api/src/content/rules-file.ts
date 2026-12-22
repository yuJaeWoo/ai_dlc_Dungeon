// 룰 데이터 파일의 모양.
//
// 파일에는 엔진이 쓰는 수치와 화면에 보여 줄 글이 함께 있다.
// 엔진의 스키마는 모르는 필드를 거부하므로, 화면용 필드를 떼어 낸 부분만 엔진에 넘긴다.

import { parseCharacterRules, type ParsedRules, type Violation } from "@aidlc-dungeon/engine";
import {
  ABILITY_IDS,
  SKILL_ABILITY,
  SKILL_IDS,
  type CharacterOptions,
} from "@aidlc-dungeon/shared";
import { z } from "zod";

const text = z.string().min(1).max(300);

const featureSchema = z.strictObject({
  level: z.number().int().min(1).max(20),
  name: z.string().min(1).max(60),
  summary: text,
});

/** 화면용 필드만 본다. 나머지는 엔진의 스키마가 검사한다. */
const displaySchema = z.looseObject({
  standardArray: z.unknown(),
  abilities: z
    .array(
      z.strictObject({
        id: z.enum(ABILITY_IDS),
        name: z.string().min(1).max(20),
        description: text,
      }),
    )
    .length(ABILITY_IDS.length),
  skills: z
    .array(
      z.strictObject({
        id: z.enum(SKILL_IDS),
        name: z.string().min(1).max(20),
        ability: z.enum(ABILITY_IDS),
      }),
    )
    .length(SKILL_IDS.length),
  classes: z.array(
    z.looseObject({ id: z.string(), description: text, features: z.array(featureSchema).max(40) }),
  ),
  backgrounds: z.array(z.looseObject({ id: z.string(), description: text })),
  spells: z.array(z.looseObject({ id: z.string(), description: text })),
});

export interface ParsedRulesFile {
  rules: ParsedRules;
  options: CharacterOptions;
  /** 클래스와 레벨로 찾는 특성의 이름. 레벨 상승을 알릴 때 쓴다 */
  featureNames: Readonly<Record<string, readonly { level: number; name: string }[]>>;
  /** 주문의 한 줄 설명 */
  spellDescriptions: Readonly<Record<string, string>>;
}

export type RulesFileResult =
  { ok: true; value: ParsedRulesFile } | { ok: false; problems: string[] };

function describe(violations: readonly Violation[]): string[] {
  return violations.map((violation) => violation.message);
}

function unique(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

/** 룰 데이터를 검사하고 엔진용 부분과 화면용 부분으로 나눈다 (A-CONTENT-2). */
export function parseRulesFile(input: unknown): RulesFileResult {
  const display = displaySchema.safeParse(input);
  if (!display.success) {
    return {
      ok: false,
      problems: display.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    };
  }
  const file = display.data;

  const engineInput = {
    standardArray: file.standardArray,
    classes: file.classes.map(({ description: _d, features: _f, ...rest }) => rest),
    backgrounds: file.backgrounds.map(({ description: _d, ...rest }) => rest),
    spells: file.spells.map(({ description: _d, ...rest }) => rest),
  };
  const parsed = parseCharacterRules(engineInput);
  if (!parsed.ok) return { ok: false, problems: describe(parsed.errors) };
  const rules = parsed.value;

  const problems: string[] = [];
  if (!unique(file.abilities.map((ability) => ability.id))) problems.push("abilities: id가 겹친다");
  if (!unique(file.skills.map((skill) => skill.id))) problems.push("skills: id가 겹친다");
  for (const skill of file.skills) {
    if (SKILL_ABILITY[skill.id] !== skill.ability) {
      problems.push(`skills: ${skill.id}의 능력치가 엔진의 것과 다르다`);
    }
  }
  if (problems.length > 0) return { ok: false, problems };

  const classText = new Map(file.classes.map((cls) => [cls.id, cls]));
  const backgroundText = new Map(file.backgrounds.map((bg) => [bg.id, bg.description]));
  const spellDescriptions: Record<string, string> = {};
  for (const spell of file.spells) spellDescriptions[spell.id] = spell.description;

  const options: CharacterOptions = {
    standardArray: [...rules.standardArray],
    abilities: file.abilities.map((ability) => ({ ...ability })),
    skills: file.skills.map((skill) => ({ ...skill })),
    classes: rules.classes.map((cls) => ({
      id: cls.id,
      name: cls.name,
      description: classText.get(cls.id)?.description ?? "",
      hitDie: cls.hitDie,
      skillChoices: { count: cls.skillChoices.count, from: [...cls.skillChoices.from] },
      expertiseCount: cls.expertiseCount,
      spellChoices: cls.spellChoices === null ? null : { ...cls.spellChoices },
      features: (classText.get(cls.id)?.features ?? []).map((feature) => ({ ...feature })),
    })),
    backgrounds: rules.backgrounds.map((background) => ({
      id: background.id,
      name: background.name,
      description: backgroundText.get(background.id) ?? "",
      skillProficiencies: [...background.skillProficiencies],
      abilityOptions: [...background.abilityOptions],
    })),
    spells: rules.spells.map((spell) => ({
      id: spell.id,
      name: spell.name,
      level: spell.level,
      classIds: [...spell.classIds],
      description: spellDescriptions[spell.id] ?? "",
    })),
  };

  const featureNames: Record<string, { level: number; name: string }[]> = {};
  for (const cls of file.classes) {
    featureNames[cls.id] = cls.features.map((feature) => ({
      level: feature.level,
      name: feature.name,
    }));
  }

  return { ok: true, value: { rules, options, featureNames, spellDescriptions } };
}
