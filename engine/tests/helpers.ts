// 테스트 이름에 규칙 번호를 붙인다. scripts/check-rules.mjs가 이 표기를 읽는다.
import type { RuleId } from "../src/rules.js";

/** 규칙을 확인하는 테스트의 이름. 없는 번호를 쓰면 컴파일이 되지 않는다. */
export function rule(id: RuleId | readonly RuleId[], description: string): string {
  const ids = typeof id === "string" ? [id] : id;
  return `${ids.map((one) => `[${one}]`).join("")} ${description}`;
}

/** business-logic-model.md 7장의 예시를 옮긴 테스트의 이름. */
export function example(section: string, description: string): string {
  return `[예시 ${section}] ${description}`;
}

/** 값을 깊이 얼린다. 입력을 고치지 않는지 확인할 때 쓴다 (ATOM-2). */
export function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
