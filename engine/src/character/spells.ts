// 레벨이 올라 생긴 주문 선택 (SPELL-1, SPELL-2).
//
// GM의 판정이 아니라 플레이어의 선택이다. 판정의 연산으로는 주문을 늘릴 수 없다 (PROT-4).
import type { CharacterSheet, FieldError } from "@aidlc-dungeon/shared";
import { fail, fieldError, ok, type Result } from "../result.js";
import { chooseSpellsInputSchema } from "../schema/character.js";
import type { DeepReadonly, ParsedRules } from "../types.js";

export interface SpellChoice {
  /** 고를 수 있는 수 */
  picks: number;
  maxSpellLevel: number;
  /** 아직 모르는 주문 가운데 고를 수 있는 것 */
  candidateIds: string[];
}

/** 고를 주문이 남아 있으면 무엇을 고를 수 있는지 알려 준다. 없으면 null. */
export function spellChoiceOffer(
  sheet: DeepReadonly<CharacterSheet>,
  rules: DeepReadonly<ParsedRules>,
): SpellChoice | null {
  if (sheet.pendingSpellPicks <= 0) return null;
  const cls = rules.classes.find((candidate) => candidate.id === sheet.classId);
  const maxSpellLevel = cls?.levels[sheet.level - 1]?.maxSpellLevel ?? 0;
  const known = new Set(sheet.spells.map((spell) => spell.id));
  // 소마법(0단계)은 레벨 상승으로 늘지 않는다
  const candidateIds = rules.spells
    .filter(
      (spell) =>
        spell.classIds.includes(sheet.classId) &&
        spell.level >= 1 &&
        spell.level <= maxSpellLevel &&
        !known.has(spell.id),
    )
    .map((spell) => spell.id);
  return { picks: sheet.pendingSpellPicks, maxSpellLevel, candidateIds };
}

/**
 * 고른 주문을 시트에 더한다. 입력은 모르는 값으로 받아 모양부터 검사한다.
 * 남은 수보다 적게 골라도 된다. 남은 수는 다음에 고를 수 있다.
 */
export function chooseSpells(
  sheet: DeepReadonly<CharacterSheet>,
  input: unknown,
  ctx: { rules: DeepReadonly<ParsedRules> },
): Result<CharacterSheet, FieldError> {
  const parsed = chooseSpellsInputSchema.safeParse(input);
  if (!parsed.success) {
    return fail([fieldError("spellIds", "입력의 모양이 올바르지 않다.")]);
  }
  const { spellIds } = parsed.data;
  const offer = spellChoiceOffer(sheet, ctx.rules);
  if (offer === null) {
    return fail([fieldError("spellIds", "지금은 고를 주문이 없다.")]);
  }

  // SPELL-1
  const errors: FieldError[] = [];
  if (spellIds.length < 1 || spellIds.length > offer.picks) {
    errors.push(fieldError("spellIds", `주문을 1개 이상 ${offer.picks}개 이하로 골라야 한다.`));
  }
  if (new Set(spellIds).size !== spellIds.length) {
    errors.push(fieldError("spellIds", "같은 주문을 두 번 고를 수 없다."));
  }
  if (spellIds.some((id) => !offer.candidateIds.includes(id))) {
    errors.push(fieldError("spellIds", "고를 수 없는 주문이 있다."));
  }
  if (errors.length > 0) return fail(errors);

  // SPELL-2: 주문 목록과 남은 수만 바꾼 새 시트를 만든다
  const next = structuredClone(sheet) as CharacterSheet;
  for (const id of spellIds) {
    const spell = ctx.rules.spells.find((candidate) => candidate.id === id);
    if (spell === undefined) throw new Error(`룰 선언에서 주문을 찾을 수 없다: ${id}`);
    next.spells.push({ id: spell.id, name: spell.name, level: spell.level });
  }
  next.pendingSpellPicks -= spellIds.length;
  return ok(next);
}
