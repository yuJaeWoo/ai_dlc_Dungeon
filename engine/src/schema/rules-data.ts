// 룰 선언: 엔진이 캐릭터를 계산하고 검증하는 데 필요한 최소한의 데이터.
import { z } from "zod";
import { fail, ok, violation, type Result, type Violation } from "../result.js";
import { armorCategorySchema } from "./character.js";
import { itemSpecProblems, itemSpecSchema } from "./inventory.js";
import { issuesToViolations } from "./issues.js";
import {
  abilityIdSchema,
  hitDieSchema,
  idSchema,
  intSchema,
  recoveryKindSchema,
  skillIdSchema,
} from "./primitives.js";

const startingItemSchema = z.strictObject({
  item: itemSpecSchema,
  quantity: intSchema.min(1).max(1000),
});

const classLevelSchema = z.strictObject({
  level: intSchema.min(1).max(20),
  resources: z
    .array(
      z.strictObject({
        id: idSchema,
        name: z.string().min(1).max(60),
        max: intSchema.min(1).max(99),
        recoversOn: recoveryKindSchema,
      }),
    )
    .max(20),
  /** 이 레벨이 될 때 새로 고를 주문의 수 */
  spellPicks: intSchema.min(0).max(20),
  /** 이 레벨에서 고를 수 있는 주문의 최고 단계 */
  maxSpellLevel: intSchema.min(0).max(9),
});

const classDefinitionSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1).max(60),
  hitDie: hitDieSchema,
  saveProficiencies: z.array(abilityIdSchema).max(6),
  armorProficiencies: z.array(armorCategorySchema).max(4),
  castingAbility: abilityIdSchema.nullable(),
  skillChoices: z.strictObject({
    count: intSchema.min(0).max(18),
    from: z.array(skillIdSchema).max(18),
  }),
  expertiseCount: intSchema.min(0).max(18),
  spellChoices: z
    .strictObject({ cantrips: intSchema.min(0).max(20), level1: intSchema.min(0).max(20) })
    .nullable(),
  startingItems: z.array(startingItemSchema).max(30),
  /** 정해진 레벨에 자동으로 받는 하위 유형 */
  subclass: z
    .strictObject({
      id: idSchema,
      name: z.string().min(1).max(60),
      level: intSchema.min(2).max(20),
    })
    .nullable(),
  levels: z.array(classLevelSchema).min(1).max(20),
});

const backgroundDefinitionSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1).max(60),
  skillProficiencies: z.tuple([skillIdSchema, skillIdSchema]),
  /** 능력치 상승을 줄 수 있는 세 능력치 */
  abilityOptions: z.tuple([abilityIdSchema, abilityIdSchema, abilityIdSchema]),
  startingItems: z.array(startingItemSchema).max(30),
});

const spellDefinitionSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1).max(60),
  level: intSchema.min(0).max(9),
  classIds: z.array(idSchema).max(20),
});

export const characterRulesSchema = z.strictObject({
  standardArray: z.array(intSchema.min(1).max(30)).length(6),
  classes: z.array(classDefinitionSchema).min(1).max(30),
  backgrounds: z.array(backgroundDefinitionSchema).min(1).max(50),
  spells: z.array(spellDefinitionSchema).max(500),
});

export type CharacterRules = z.infer<typeof characterRulesSchema>;
export type ClassDefinition = z.infer<typeof classDefinitionSchema>;
export type BackgroundDefinition = z.infer<typeof backgroundDefinitionSchema>;
export type SpellDefinition = z.infer<typeof spellDefinitionSchema>;
export type StartingItem = z.infer<typeof startingItemSchema>;

declare const parsedRulesBrand: unique symbol;
/** parseCharacterRules를 통과한 룰 선언. 검사하지 않은 객체는 이 타입이 될 수 없다. */
export type ParsedRules = CharacterRules & { readonly [parsedRulesBrand]: true };

function duplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) dup.add(value);
    seen.add(value);
  }
  return [...dup];
}

/** 룰 선언을 검사한다. 서버가 시작할 때 한 번 부른다. */
export function parseCharacterRules(input: unknown): Result<ParsedRules, Violation> {
  const parsed = characterRulesSchema.safeParse(input);
  if (!parsed.success) return fail(issuesToViolations(parsed.error));
  const rules = parsed.data;
  const errors: Violation[] = [];
  const bad = (path: string, message: string): void => {
    errors.push(violation("invalid_value", null, path, message));
  };

  for (const id of duplicates(rules.classes.map((c) => c.id))) {
    bad("classes", `클래스 id가 겹친다: ${id}`);
  }
  for (const id of duplicates(rules.backgrounds.map((b) => b.id))) {
    bad("backgrounds", `배경 id가 겹친다: ${id}`);
  }
  for (const id of duplicates(rules.spells.map((s) => s.id))) {
    bad("spells", `주문 id가 겹친다: ${id}`);
  }

  const checkItems = (path: string, items: readonly StartingItem[]): void => {
    items.forEach((entry, index) => {
      for (const problem of itemSpecProblems(entry.item)) {
        bad(`${path}[${index}].item`, problem);
      }
    });
  };

  rules.backgrounds.forEach((background, index) => {
    const path = `backgrounds[${index}]`;
    if (background.skillProficiencies[0] === background.skillProficiencies[1]) {
      bad(`${path}.skillProficiencies`, "배경의 두 기술이 같다.");
    }
    if (new Set(background.abilityOptions).size !== 3) {
      bad(`${path}.abilityOptions`, "배경의 세 능력치가 서로 달라야 한다.");
    }
    checkItems(`${path}.startingItems`, background.startingItems);
  });

  rules.classes.forEach((cls, index) => {
    const path = `classes[${index}]`;
    if (duplicates(cls.skillChoices.from).length > 0) {
      bad(`${path}.skillChoices.from`, "고를 수 있는 기술 목록에 중복이 있다.");
    }
    cls.levels.forEach((level, levelIndex) => {
      if (level.level !== levelIndex + 1) {
        bad(`${path}.levels[${levelIndex}].level`, "레벨은 1부터 차례로 적어야 한다.");
      }
      if (duplicates(level.resources.map((r) => r.id)).length > 0) {
        bad(`${path}.levels[${levelIndex}].resources`, "자원 id가 겹친다.");
      }
    });
    checkItems(`${path}.startingItems`, cls.startingItems);

    // CHAR-5 때문에 배경과의 조합에 따라 고를 기술이 모자랄 수 있다
    for (const background of rules.backgrounds) {
      const available = cls.skillChoices.from.filter(
        (skill) => !background.skillProficiencies.includes(skill),
      );
      if (available.length < cls.skillChoices.count) {
        bad(
          `${path}.skillChoices`,
          `배경 ${background.id}와 함께 고르면 기술이 모자란다 (필요 ${cls.skillChoices.count}, 가능 ${available.length}).`,
        );
      }
    }
    if (cls.expertiseCount > cls.skillChoices.count + 2) {
      bad(`${path}.expertiseCount`, "전문화할 기술 수가 숙련 기술 수보다 많다.");
    }
    if (cls.subclass !== null && cls.subclass.level > cls.levels.length) {
      bad(`${path}.subclass.level`, "하위 유형을 받는 레벨이 레벨 표에 없다.");
    }
    if (cls.levels[0] !== undefined && cls.levels[0].spellPicks !== 0) {
      bad(`${path}.levels[0].spellPicks`, "1레벨의 주문은 spellChoices로 정한다.");
    }
    if (cls.spellChoices === null) {
      if (cls.levels.some((level) => level.spellPicks !== 0 || level.maxSpellLevel !== 0)) {
        bad(`${path}.levels`, "주문이 없는 클래스는 주문 선택을 가질 수 없다.");
      }
    } else {
      cls.levels.forEach((level, levelIndex) => {
        const previous = cls.levels[levelIndex - 1];
        if (level.maxSpellLevel < 1) {
          bad(
            `${path}.levels[${levelIndex}].maxSpellLevel`,
            "주문을 쓰는 클래스는 1 이상이어야 한다.",
          );
        }
        if (previous !== undefined && level.maxSpellLevel < previous.maxSpellLevel) {
          bad(`${path}.levels[${levelIndex}].maxSpellLevel`, "최고 단계가 줄어들 수 없다.");
        }
      });
      const leveled = rules.spells.filter(
        (spell) => spell.classIds.includes(cls.id) && spell.level >= 1,
      ).length;
      const needed =
        cls.spellChoices.level1 + cls.levels.reduce((sum, level) => sum + level.spellPicks, 0);
      if (leveled < needed) {
        bad(`${path}.levels`, "레벨 상승으로 고를 주문이 모자란다.");
      }
    }
    if (cls.spellChoices !== null) {
      const own = rules.spells.filter((spell) => spell.classIds.includes(cls.id));
      const cantrips = own.filter((spell) => spell.level === 0).length;
      const level1 = own.filter((spell) => spell.level === 1).length;
      if (cantrips < cls.spellChoices.cantrips || level1 < cls.spellChoices.level1) {
        bad(`${path}.spellChoices`, "고를 수 있는 주문이 선택 수보다 적다.");
      }
    }
  });

  const classIds = new Set(rules.classes.map((c) => c.id));
  rules.spells.forEach((spell, index) => {
    for (const classId of spell.classIds) {
      if (!classIds.has(classId)) {
        bad(`spells[${index}].classIds`, `없는 클래스를 가리킨다: ${classId}`);
      }
    }
  });

  if (errors.length > 0) return fail(errors);
  return ok(rules as ParsedRules);
}
