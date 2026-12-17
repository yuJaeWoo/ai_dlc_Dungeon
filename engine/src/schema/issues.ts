// 스키마 오류를 위반으로 바꾼다.
import type { z } from "zod";
import { violation, type Violation } from "../result.js";

export function formatPath(path: readonly PropertyKey[], root = ""): string {
  let text = root;
  for (const part of path) {
    if (typeof part === "number") text += `[${part}]`;
    else text += text === "" ? String(part) : `.${String(part)}`;
  }
  return text;
}

/** 모양 검사에서 걸린 것은 규칙 번호가 없다. 크기 초과만 limit_exceeded로 구분한다. */
export function issuesToViolations(error: z.ZodError, root = ""): Violation[] {
  return error.issues.map((issue) =>
    violation(
      issue.code === "too_big" ? "limit_exceeded" : "invalid_value",
      null,
      formatPath(issue.path, root),
      `모양이 올바르지 않다. ${issue.message}`,
    ),
  );
}
