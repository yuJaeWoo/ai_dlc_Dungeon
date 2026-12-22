// LLM용 스키마와 엔진의 스키마를 묶는 테스트 (AP-8).
// 엔진의 연산이나 판정의 종류가 바뀌면 여기서 실패해 알려 준다.

import { rulingSchema } from "@aidlc-dungeon/engine";
import { describe, expect, it } from "vitest";

import {
  ADJUDICATOR_OUTPUT_JSON_SCHEMA,
  normalizeOutput,
  parseAdjudicatorOutput,
} from "../../src/gm/schema/adjudicator-output.js";
import { schemaProblems, unsupportedKeywords } from "../helpers/json-schema.js";
import { SAMPLE_RULINGS } from "../helpers/rulings.js";

type Schema = Record<string, unknown>;
type ZodShape = Record<string, { value?: unknown; options?: unknown[] }>;

const root = ADJUDICATOR_OUTPUT_JSON_SCHEMA;
const rulingJson = (root["properties"] as Record<string, Schema>)["ruling"]!;
const rulingProps = rulingJson["properties"] as Record<string, Schema>;
const operationVariants = (root["$defs"] as Record<string, Schema>)["operation"]![
  "anyOf"
] as Schema[];
const checkVariants = (rulingProps["checks"]!["items"] as Schema)["anyOf"] as Schema[];

/** 구분 합집합의 가지마다 "구분 값 → 필드 이름들" */
function jsonVariants(variants: Schema[], tag: string): Record<string, string[]> {
  return Object.fromEntries(
    variants.map((variant) => {
      const properties = variant["properties"] as Record<string, Schema>;
      return [String(properties[tag]!["const"]), Object.keys(properties).sort()];
    }),
  );
}

function zodVariants(
  union: { options: { shape: ZodShape }[] },
  tag: string,
): Record<string, string[]> {
  return Object.fromEntries(
    union.options.map((option) => [
      String(option.shape[tag]!.value),
      Object.keys(option.shape).sort(),
    ]),
  );
}

describe("판정자의 출력 스키마", () => {
  it("AP-8 (1): 대표 판정 전부가 LLM용 스키마에 맞는다", () => {
    for (const [name, ruling] of Object.entries(SAMPLE_RULINGS)) {
      const problems = schemaProblems(root, { ruling, narrationHint: "문이 열린다." });
      expect(problems, name).toEqual([]);
    }
  });

  it("AP-8 (2): 연산의 종류와 필드가 엔진의 것과 정확히 같다", () => {
    const engineOps = zodVariants(rulingSchema.shape.operations.element as never, "op");
    expect(Object.keys(engineOps)).toHaveLength(13);
    expect(jsonVariants(operationVariants, "op")).toEqual(engineOps);
  });

  it("AP-8 (2): 판정의 종류와 필드가 엔진의 것과 정확히 같다", () => {
    const engineChecks = zodVariants(rulingSchema.shape.checks.element as never, "type");
    expect(Object.keys(engineChecks)).toHaveLength(4);
    expect(jsonVariants(checkVariants, "type")).toEqual(engineChecks);
  });

  it("AP-8 (2): 판정의 유형과 최상위 필드가 엔진의 것과 같다", () => {
    expect(Object.keys(rulingProps).sort()).toEqual(Object.keys(rulingSchema.shape).sort());
    expect(rulingProps["kind"]!["enum"]).toEqual(rulingSchema.shape.kind.options);
    expect(rulingJson["required"]).toEqual(["kind", "rationale", "operations", "checks"]);
  });

  it("AP-8 (3): 대표 판정 전부가 엔진의 스키마를 통과한다", () => {
    for (const [name, ruling] of Object.entries(SAMPLE_RULINGS)) {
      expect(rulingSchema.safeParse(ruling).success, name).toBe(true);
    }
  });

  it("AP-8: 대표 판정이 연산 13종과 판정 4종을 모두 쓴다", () => {
    const text = JSON.stringify(SAMPLE_RULINGS);
    for (const op of Object.keys(jsonVariants(operationVariants, "op")))
      expect(text).toContain(`"op":"${op}"`);
    for (const type of Object.keys(jsonVariants(checkVariants, "type")))
      expect(text).toContain(`"type":"${type}"`);
  });

  it("AP-8: 구조화된 출력이 받지 않는 제약을 쓰지 않고, 모든 객체가 닫혀 있다", () => {
    expect(unsupportedKeywords(root)).toEqual([]);
  });

  it("AP-8: 모든 필드에 설명이 있다", () => {
    const missing: string[] = [];
    const walk = (schema: unknown, path: string): void => {
      if (schema === null || typeof schema !== "object") return;
      const record = schema as Schema;
      const properties = record["properties"] as Record<string, Schema> | undefined;
      for (const [key, property] of Object.entries(properties ?? {})) {
        if (
          !("const" in property) &&
          !("$ref" in property) &&
          typeof property["description"] !== "string"
        ) {
          missing.push(`${path}.${key}`);
        }
        walk(property, `${path}.${key}`);
      }
      for (const option of (record["anyOf"] as Schema[] | undefined) ?? []) walk(option, path);
      if (record["items"] !== undefined) walk(record["items"], `${path}[]`);
    };
    walk(root, "$");
    walk((root["$defs"] as Record<string, Schema>)["operation"], "$defs.operation");
    expect(missing).toEqual([]);
  });

  it("AP-8: 스키마가 틀린 모양을 거절한다", () => {
    const plain = SAMPLE_RULINGS["plain"]!;
    expect(schemaProblems(root, { ruling: plain })).not.toEqual([]);
    expect(
      schemaProblems(root, { ruling: { ...plain, kind: "maybe" }, narrationHint: "x" }),
    ).not.toEqual([]);
    expect(
      schemaProblems(root, {
        ruling: { ...plain, operations: [{ op: "teleport" }] },
        narrationHint: "x",
      }),
    ).not.toEqual([]);
    expect(
      schemaProblems(root, { ruling: { ...plain, extra: 1 }, narrationHint: "x" }),
    ).not.toEqual([]);
  });
});

describe("API의 모양 검사", () => {
  const plain = SAMPLE_RULINGS["plain"]!;

  it("A-ADJ-1: 정해진 모양의 출력을 받는다", () => {
    const parsed = parseAdjudicatorOutput({ ruling: plain, narrationHint: "문은 낡았다." });
    expect(parsed).toEqual({ ok: true, output: { ruling: plain, narrationHint: "문은 낡았다." } });
  });

  it("A-ADJ-6: narrationHint는 300자를 조금 넘어도 받고, 두 배(600자)를 넘으면 돌려보낸다", () => {
    // 실제 LLM은 글자 수를 정확히 맞추지 못한다. 조금 넘었다고 판정 전체를 다시 묻지 않는다
    expect(parseAdjudicatorOutput({ ruling: plain, narrationHint: "가".repeat(320) }).ok).toBe(
      true,
    );
    expect(parseAdjudicatorOutput({ ruling: plain, narrationHint: "가".repeat(601) }).ok).toBe(
      false,
    );
    expect(parseAdjudicatorOutput({ ruling: plain, narrationHint: "" }).ok).toBe(false);
  });

  it("A-TURN-5: 모양이 틀리면 어디가 틀렸는지 알린다", () => {
    const parsed = parseAdjudicatorOutput({
      ruling: { ...plain, checks: "none" },
      narrationHint: "x",
    });
    expect(parsed.ok).toBe(false);
    expect(!parsed.ok && parsed.problems.join()).toContain("ruling.checks");
    expect(parseAdjudicatorOutput("not an object").ok).toBe(false);
    expect(parseAdjudicatorOutput({ ruling: null, narrationHint: "x" }).ok).toBe(false);
    expect(parseAdjudicatorOutput({ ruling: plain, narrationHint: "x", extra: 1 }).ok).toBe(false);
  });

  it("AP-8: 빈 값으로 온 선택 필드는 없는 것으로 다룬다", () => {
    const parsed = parseAdjudicatorOutput({
      ruling: { ...plain, condition: "", revisesTurnId: null },
      narrationHint: "x",
    });
    expect(parsed.ok && parsed.output.ruling).toEqual(plain);
    expect(normalizeOutput(5)).toBe(5);
  });
});
