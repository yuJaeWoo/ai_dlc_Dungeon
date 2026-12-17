// 입력 검사. 본문, 쿼리, 경로의 값을 Zod 스키마로 검사한다 (AP-18).

import type { FieldError } from "@aidlc-dungeon/shared";
import type { z } from "zod";

import { ApiException } from "./api-exception.js";

/** 스키마를 통과한 값을 돌려준다. 통과하지 못하면 필드별 오류를 담아 invalid_input으로 거절한다. */
export function parseInput<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const fields: FieldError[] = parsed.error.issues.map((issue) => ({
    field: issue.path.length === 0 ? "" : issue.path.join("."),
    message: "값이 올바르지 않습니다.",
  }));
  throw new ApiException("invalid_input", undefined, fields);
}
