// 시나리오 선언: 엔진이 "선언된 이름인가"를 검사하는 데 필요한 최소한의 데이터.
import { z } from "zod";
import { ADJUSTABLE_LIMITS, mergeLimits, type Limits } from "../limits.js";
import { fail, ok, violation, type Result, type Violation } from "../result.js";
import { itemSpecProblems, itemSpecSchema } from "./inventory.js";
import { issuesToViolations } from "./issues.js";
import { attitudeSchema, flagValueSchema, idSchema, intSchema } from "./primitives.js";

const npcDeclarationSchema = z.strictObject({
  id: idSchema,
  name: z.string().min(1).max(60),
  initialAttitude: attitudeSchema,
  /** 싸울 수 없는 NPC는 null */
  combat: z
    .strictObject({ maxHp: intSchema.min(1).max(10_000), armorClass: intSchema.min(1).max(40) })
    .nullable(),
});

const flagTypeSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("boolean") }),
  z.strictObject({ kind: z.literal("number"), min: intSchema, max: intSchema }),
  z.strictObject({
    kind: z.literal("enum"),
    values: z.array(z.string().min(1).max(60)).min(1).max(50),
  }),
]);

const flagDeclarationSchema = z.strictObject({
  key: idSchema,
  /** 상태 패널에 보일 이름 */
  label: z.string().min(1).max(60),
  visible: z.boolean(),
  type: flagTypeSchema,
  initial: flagValueSchema,
});

const limitOverridesSchema = z.strictObject(
  Object.fromEntries(ADJUSTABLE_LIMITS.map((key) => [key, intSchema.optional()])) as Record<
    (typeof ADJUSTABLE_LIMITS)[number],
    z.ZodOptional<typeof intSchema>
  >,
);

export const scenarioDeclarationSchema = z.strictObject({
  id: idSchema,
  startLocationId: idSchema,
  locations: z
    .array(z.strictObject({ id: idSchema, name: z.string().min(1).max(60) }))
    .min(1)
    .max(200),
  npcs: z.array(npcDeclarationSchema).max(200),
  flags: z.array(flagDeclarationSchema).max(200),
  items: z.array(z.strictObject({ catalogId: idSchema, item: itemSpecSchema })).max(500),
  milestones: z.array(idSchema).max(20),
  endings: z.array(idSchema).min(1).max(50),
  limits: limitOverridesSchema.optional(),
});

export type ScenarioDeclaration = z.infer<typeof scenarioDeclarationSchema>;
export type NpcDeclaration = z.infer<typeof npcDeclarationSchema>;
export type FlagDeclaration = z.infer<typeof flagDeclarationSchema>;

declare const parsedScenarioBrand: unique symbol;
/**
 * parseScenarioDeclaration을 통과한 시나리오 선언.
 * 기본값과 조정값을 합친 "적용되는 상한"이 들어 있다.
 */
export type ParsedScenario = ScenarioDeclaration & {
  readonly effectiveLimits: Limits;
  readonly [parsedScenarioBrand]: true;
};

/** 표지의 값이 선언한 종류와 맞는지 본다. 맞으면 null. */
export function flagValueProblem(
  declaration: {
    readonly type:
      | { readonly kind: "boolean" }
      | { readonly kind: "number" }
      | { readonly kind: "enum"; readonly values: readonly string[] };
  },
  value: boolean | number | string,
): string | null {
  const type = declaration.type;
  switch (type.kind) {
    case "boolean":
      return typeof value === "boolean" ? null : "참 또는 거짓이어야 한다.";
    case "number":
      return typeof value === "number" && Number.isInteger(value) ? null : "정수여야 한다.";
    case "enum":
      return typeof value === "string" && type.values.includes(value)
        ? null
        : `다음 가운데 하나여야 한다: ${type.values.join(", ")}`;
  }
}

/** 시나리오 선언을 검사한다. 서버가 시작할 때 한 번 부른다. */
export function parseScenarioDeclaration(input: unknown): Result<ParsedScenario, Violation> {
  const parsed = scenarioDeclarationSchema.safeParse(input);
  if (!parsed.success) return fail(issuesToViolations(parsed.error));
  const scenario = parsed.data;
  const errors: Violation[] = [];
  const bad = (path: string, message: string): void => {
    errors.push(violation("invalid_value", null, path, message));
  };
  const unique = (path: string, values: readonly string[]): void => {
    if (new Set(values).size !== values.length) bad(path, "id가 겹친다.");
  };

  unique(
    "locations",
    scenario.locations.map((l) => l.id),
  );
  unique(
    "npcs",
    scenario.npcs.map((n) => n.id),
  );
  unique(
    "flags",
    scenario.flags.map((f) => f.key),
  );
  unique(
    "items",
    scenario.items.map((i) => i.catalogId),
  );
  unique("milestones", scenario.milestones);
  unique("endings", scenario.endings);

  if (!scenario.locations.some((location) => location.id === scenario.startLocationId)) {
    bad("startLocationId", `장소 목록에 없다: ${scenario.startLocationId}`);
  }

  scenario.flags.forEach((flag, index) => {
    const path = `flags[${index}]`;
    if (flag.type.kind === "number" && flag.type.min > flag.type.max) {
      bad(`${path}.type`, "최솟값이 최댓값보다 크다.");
    }
    const problem = flagValueProblem(flag, flag.initial);
    if (problem !== null) {
      bad(`${path}.initial`, problem);
    } else if (
      flag.type.kind === "number" &&
      typeof flag.initial === "number" &&
      (flag.initial < flag.type.min || flag.initial > flag.type.max)
    ) {
      bad(`${path}.initial`, "초기값이 선언한 범위를 벗어난다.");
    }
  });

  scenario.items.forEach((entry, index) => {
    for (const problem of itemSpecProblems(entry.item)) {
      bad(`items[${index}].item`, problem);
    }
  });

  const limits = mergeLimits(scenario.limits);
  if (!limits.ok) errors.push(...limits.errors);

  if (errors.length > 0 || !limits.ok) return fail(errors);
  return ok({ ...scenario, effectiveLimits: limits.value } as ParsedScenario);
}
