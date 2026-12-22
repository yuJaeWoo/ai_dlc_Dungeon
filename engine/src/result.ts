// 예상한 실패는 값으로 돌려준다 (NFR 설계 패턴 5).
import type { FieldError } from "@aidlc-dungeon/shared";
import type { RuleId } from "./rules.js";

export type Result<T, E> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly errors: readonly E[] };

export function ok<T>(value: T): { readonly ok: true; readonly value: T } {
  return { ok: true, value };
}

export function fail<E>(errors: readonly E[]): {
  readonly ok: false;
  readonly errors: readonly E[];
} {
  return { ok: false, errors };
}

export type ViolationCode =
  | "kind_constraint" // 판정 유형이 가질 수 없는 것을 가졌다
  | "unknown_reference" // 선언되지 않았거나 없는 대상
  | "invalid_value" // 형식이나 값의 범위가 틀렸다
  | "limit_exceeded" // 안전 상한을 넘었다
  | "insufficient" // 수량이나 자원이 모자란다
  | "not_allowed"; // 지금 상태에서 허용되지 않는다

/**
 * 판정이나 선언이 규칙에 맞지 않을 때의 결과.
 * message에는 선언된 이름 같은 숨겨야 할 값이 들어갈 수 있으므로 플레이어에게 보여 주지 않는다.
 */
export interface Violation {
  readonly code: ViolationCode;
  /** 걸린 규칙의 번호. 모양 검사에서 걸렸으면 null */
  readonly rule: RuleId | null;
  /** 입력 안의 위치. 예: "checks[1].onSuccess[0]" */
  readonly path: string;
  /** 판정자에게 다시 보낼 설명 */
  readonly message: string;
}

export function violation(
  code: ViolationCode,
  rule: RuleId | null,
  path: string,
  message: string,
): Violation {
  return { code, rule, path, message: path === "" ? message : `${path}: ${message}` };
}

export function fieldError(field: string, message: string): FieldError {
  return { field, message };
}
