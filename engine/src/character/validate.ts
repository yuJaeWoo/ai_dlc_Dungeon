// 캐릭터 생성 입력의 검증 (CHAR-1 ~ CHAR-8, CHAR-11).
import {
  ABILITY_IDS,
  type AbilityId,
  type CharacterInput,
  type FieldError,
  type SkillId,
} from "@aidlc-dungeon/shared";
import { fail, fieldError, ok, type Result } from "../result.js";
import { characterInputSchema } from "../schema/character.js";
import type { DeepReadonly, ParsedRules } from "../types.js";

export const NAME_MAX_LENGTH = 20;
export const ABILITY_SCORE_MAX = 20;

/** 표준 배열의 배치에 배경의 상승을 더한다 (CHAR-3). */
export function finalAbilities(
  base: Readonly<Record<AbilityId, number>>,
  bonus: Readonly<Partial<Record<AbilityId, 1 | 2>>>,
): Record<AbilityId, number> {
  const result = { ...base };
  for (const ability of ABILITY_IDS) result[ability] += bonus[ability] ?? 0;
  return result;
}

function hasDuplicates(values: readonly string[]): boolean {
  return new Set(values).size !== values.length;
}

/**
 * 입력을 모르는 값으로 받아 모양부터 검사한다.
 * 통과하면 이름을 다듬은 입력을 돌려준다. 오류는 필드별로 모아 한 번에 돌려준다.
 */
export function validateCharacterInput(
  rules: DeepReadonly<ParsedRules>,
  input: unknown,
): Result<CharacterInput, FieldError> {
  const parsed = characterInputSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      parsed.error.issues.map((issue) =>
        fieldError(
          String(issue.path[0] ?? "input"),
          `입력의 모양이 올바르지 않다. ${issue.message}`,
        ),
      ),
    );
  }
  const data = parsed.data;
  const errors: FieldError[] = [];

  // CHAR-1
  const name = data.name.trim();
  if (name.length < 1 || name.length > NAME_MAX_LENGTH) {
    errors.push(fieldError("name", `이름은 1자 이상 ${NAME_MAX_LENGTH}자 이하여야 한다.`));
  }

  // CHAR-2. 뒤의 검사가 클래스와 배경에 기대므로 없으면 여기서 멈춘다
  const cls = rules.classes.find((c) => c.id === data.classId);
  const background = rules.backgrounds.find((b) => b.id === data.backgroundId);
  if (cls === undefined) errors.push(fieldError("classId", "없는 클래스다."));
  if (background === undefined) errors.push(fieldError("backgroundId", "없는 배경이다."));
  if (cls === undefined || background === undefined) return fail(errors);

  // CHAR-3
  const given = Object.values(data.abilities).sort((a, b) => a - b);
  const expected = [...rules.standardArray].sort((a, b) => a - b);
  if (given.length !== expected.length || given.some((value, i) => value !== expected[i])) {
    errors.push(
      fieldError("abilities", `능력치는 ${rules.standardArray.join(", ")}를 하나씩 배치해야 한다.`),
    );
  }

  // CHAR-11
  const bonusEntries = ABILITY_IDS.flatMap((ability) => {
    const amount = data.backgroundBonus[ability];
    return amount === undefined ? [] : [{ ability, amount }];
  });
  const amounts = bonusEntries.map((entry) => entry.amount).sort((a, b) => a - b);
  const validSplit = amounts.join(",") === "1,2" || amounts.join(",") === "1,1,1";
  const options: readonly AbilityId[] = background.abilityOptions;
  if (!validSplit) {
    errors.push(
      fieldError("backgroundBonus", "능력치 상승은 +2 하나와 +1 하나, 또는 +1 셋이어야 한다."),
    );
  }
  if (bonusEntries.some((entry) => !options.includes(entry.ability))) {
    errors.push(fieldError("backgroundBonus", "배경이 정한 능력치에만 상승을 줄 수 있다."));
  }
  const totals = finalAbilities(data.abilities, data.backgroundBonus);
  if (ABILITY_IDS.some((ability) => totals[ability] > ABILITY_SCORE_MAX)) {
    errors.push(fieldError("backgroundBonus", `능력치는 ${ABILITY_SCORE_MAX}을 넘을 수 없다.`));
  }

  // CHAR-4, CHAR-5
  const backgroundSkills: readonly SkillId[] = background.skillProficiencies;
  if (data.classSkills.length !== cls.skillChoices.count) {
    errors.push(fieldError("classSkills", `기술을 ${cls.skillChoices.count}개 골라야 한다.`));
  }
  if (hasDuplicates(data.classSkills)) {
    errors.push(fieldError("classSkills", "같은 기술을 두 번 고를 수 없다."));
  }
  if (data.classSkills.some((skill) => !cls.skillChoices.from.includes(skill))) {
    errors.push(fieldError("classSkills", "이 클래스가 고를 수 없는 기술이 있다."));
  }
  if (data.classSkills.some((skill) => backgroundSkills.includes(skill))) {
    errors.push(fieldError("classSkills", "배경이 이미 주는 기술은 고를 수 없다."));
  }

  // CHAR-6
  const proficient = new Set<SkillId>([...backgroundSkills, ...data.classSkills]);
  if (data.expertise.length !== cls.expertiseCount) {
    errors.push(fieldError("expertise", `전문화할 기술을 ${cls.expertiseCount}개 골라야 한다.`));
  }
  if (hasDuplicates(data.expertise)) {
    errors.push(fieldError("expertise", "같은 기술을 두 번 전문화할 수 없다."));
  }
  if (data.expertise.some((skill) => !proficient.has(skill))) {
    errors.push(fieldError("expertise", "숙련된 기술만 전문화할 수 있다."));
  }

  // CHAR-7, CHAR-8
  if (cls.spellChoices === null) {
    if (data.spellIds.length > 0) {
      errors.push(fieldError("spellIds", "이 클래스는 주문을 고를 수 없다."));
    }
  } else {
    const chosen = data.spellIds.map((id) => rules.spells.find((spell) => spell.id === id));
    if (hasDuplicates(data.spellIds)) {
      errors.push(fieldError("spellIds", "같은 주문을 두 번 고를 수 없다."));
    }
    if (chosen.some((spell) => spell === undefined || !spell.classIds.includes(cls.id))) {
      errors.push(fieldError("spellIds", "이 클래스가 고를 수 없는 주문이 있다."));
    }
    const cantrips = chosen.filter((spell) => spell?.level === 0).length;
    const level1 = chosen.filter((spell) => spell?.level === 1).length;
    if (
      cantrips !== cls.spellChoices.cantrips ||
      level1 !== cls.spellChoices.level1 ||
      chosen.length !== cantrips + level1
    ) {
      errors.push(
        fieldError(
          "spellIds",
          `소마법 ${cls.spellChoices.cantrips}개와 1레벨 주문 ${cls.spellChoices.level1}개를 골라야 한다.`,
        ),
      );
    }
  }

  if (errors.length > 0) return fail(errors);
  return ok({ ...data, name });
}
