// 요청이 거절될 때의 오류. 오류 변환 필터가 ApiError로 바꿔 보낸다.

import type { ApiErrorCode, FieldError } from "@aidlc-dungeon/shared";

const STATUS: Readonly<Record<ApiErrorCode, number>> = {
  unauthenticated: 401,
  not_found: 404,
  invalid_input: 400,
  limit_reached: 409,
  rate_limited: 429,
  key_missing: 409,
  key_invalid: 400,
  character_busy: 409,
  character_incompatible: 409,
  session_completed: 409,
  turn_in_progress: 409,
  narration_pending: 409,
  nothing_to_resume: 409,
  no_spell_choice: 409,
  gm_unavailable: 503,
  internal: 500,
};

/** 화면에 그대로 보여 줄 수 있는 안내. 내부의 사정을 담지 않는다. */
const MESSAGES: Readonly<Record<ApiErrorCode, string>> = {
  unauthenticated: "로그인이 필요합니다.",
  not_found: "찾을 수 없습니다.",
  invalid_input: "입력을 확인해 주세요.",
  limit_reached: "만들 수 있는 수를 넘었습니다.",
  rate_limited: "요청이 너무 많습니다. 잠시 뒤 다시 시도해 주세요.",
  key_missing: "API 키를 먼저 등록해 주세요.",
  key_invalid: "API 키가 올바르지 않습니다.",
  character_busy: "이 캐릭터는 이미 모험 중입니다.",
  character_incompatible: "이 캐릭터는 지금의 룰과 맞지 않아 모험을 시작할 수 없습니다.",
  session_completed: "이미 끝난 모험입니다.",
  turn_in_progress: "앞선 행동을 처리하고 있습니다.",
  narration_pending: "끊긴 서술을 먼저 다시 받아 주세요.",
  nothing_to_resume: "다시 받을 서술이 없습니다.",
  no_spell_choice: "지금은 고를 주문이 없습니다.",
  gm_unavailable: "GM에 닿지 못했습니다. 잠시 뒤 다시 시도해 주세요.",
  internal: "문제가 생겼습니다. 잠시 뒤 다시 시도해 주세요.",
};

export function statusOf(code: ApiErrorCode): number {
  return STATUS[code];
}

export function defaultMessage(code: ApiErrorCode): string {
  return MESSAGES[code];
}

export class ApiException extends Error {
  readonly status: number;

  constructor(
    readonly code: ApiErrorCode,
    message?: string,
    readonly fields?: readonly FieldError[],
  ) {
    super(message ?? MESSAGES[code]);
    this.name = "ApiException";
    this.status = STATUS[code];
  }
}
