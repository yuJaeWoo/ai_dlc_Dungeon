// 화면이 쓰는 오류의 모양 (domain-entities.md 3장). W7이 만든다.
import type { ApiErrorCode, FieldError } from "@aidlc-dungeon/shared";

export interface UiError {
  /** 서버에 닿지 못했으면 "internal" */
  code: ApiErrorCode;
  /** 화면에 보여 줄 글 */
  message: string;
  fields: FieldError[];
  /** 서버에 닿지 못했거나 응답을 읽지 못했다 (W-ERR-3) */
  network: boolean;
}

export function isUiError(value: unknown): value is UiError {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate["code"] === "string" &&
    typeof candidate["message"] === "string" &&
    Array.isArray(candidate["fields"]) &&
    typeof candidate["network"] === "boolean"
  );
}

/** 던질 수 있는 꼴의 UiError. W7의 함수는 실패하면 이것을 던진다 (WP-4). */
export class UiFailure extends Error implements UiError {
  readonly code: ApiErrorCode;
  readonly fields: FieldError[];
  readonly network: boolean;

  constructor(error: UiError) {
    super(error.message);
    this.name = "UiFailure";
    this.code = error.code;
    this.fields = error.fields;
    this.network = error.network;
  }
}

const FALLBACK = "문제가 생겼습니다. 다시 시도해 주세요.";

/** 무엇이 던져졌든 화면이 쓸 수 있는 오류로 바꾼다. */
export function toUiError(value: unknown): UiError {
  if (isUiError(value)) {
    return {
      code: value.code,
      message: value.message,
      fields: value.fields,
      network: value.network,
    };
  }
  return { code: "internal", message: FALLBACK, fields: [], network: false };
}

/** 서버에 닿지 못했을 때의 오류 */
export function networkError(): UiError {
  return { code: "internal", message: FALLBACK, fields: [], network: true };
}

/** 화면에 보여 줄 글. 서버의 글을 기본으로 하고, 정해 둔 경우에만 바꾼다 (W-ERR-2, 3). */
export function errorText(error: UiError): string {
  if (error.network) return `${FALLBACK} 연결을 확인해 주세요.`;
  switch (error.code) {
    case "rate_limited":
      return "잠시 뒤에 다시 해 주세요.";
    case "turn_in_progress":
      return "앞의 행동을 처리하고 있습니다.";
    case "character_busy":
      return "이 캐릭터는 다른 모험을 하고 있습니다.";
    case "key_missing":
      return "API 키를 먼저 등록해 주세요.";
    case "internal":
      return FALLBACK;
    default:
      return error.message === "" ? FALLBACK : error.message;
  }
}

/** 화면이 스스로 다시 보내도 되는 오류인가. 서버에 닿지 못한 읽기 요청뿐이다 (WEB-NFR-61). */
export function isRetryable(error: UiError): boolean {
  return error.network;
}
