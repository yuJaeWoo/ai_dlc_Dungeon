// 보통의 요청 (WP-4). 같은 출처의 /api로만 보낸다. 쿠키는 브라우저가 붙인다.
import { API_ERROR_CODES, type ApiErrorCode, type FieldError } from "@aidlc-dungeon/shared";
import { SETTINGS } from "@/lib/settings";
import { networkError, UiFailure, type UiError } from "@/lib/ui-error";
import { notifyUnauthenticated } from "./authEvents";

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

export interface RequestOptions {
  body?: unknown;
  /** 기본은 20초. 세션 시작과 키 등록은 120초 (WEB-NFR-57) */
  timeoutMs?: number;
  /** 화면을 떠나면 끊는다 */
  signal?: AbortSignal;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readFields(value: unknown): FieldError[] {
  if (!Array.isArray(value)) return [];
  const fields: FieldError[] = [];
  for (const entry of value) {
    if (
      isRecord(entry) &&
      typeof entry["field"] === "string" &&
      typeof entry["message"] === "string"
    ) {
      fields.push({ field: entry["field"], message: entry["message"] });
    }
  }
  return fields;
}

/** 응답의 본문을 화면의 오류로 바꾼다. 오류의 모양이 아니면 통신의 실패로 본다 (W-ERR-3). */
export function toUiErrorFromBody(body: unknown): UiError {
  if (
    isRecord(body) &&
    typeof body["code"] === "string" &&
    (API_ERROR_CODES as readonly string[]).includes(body["code"]) &&
    typeof body["message"] === "string"
  ) {
    return {
      code: body["code"] as ApiErrorCode,
      message: body["message"],
      fields: readFields(body["fields"]),
      network: false,
    };
  }
  return networkError();
}

/** 성공이 아닌 응답을 읽어 던질 오류로 만든다. unauthenticated는 한곳에서 알린다. */
export async function failureFromResponse(response: Response): Promise<UiFailure> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  const error = toUiErrorFromBody(body);
  if (error.code === "unauthenticated") notifyUnauthenticated();
  return new UiFailure(error);
}

/**
 * 시간 제한과 바깥의 끊기를 하나의 신호로 묶는다.
 * 바깥에서 끊은 것인지(화면을 떠남) 시간이 넘은 것인지는 부른 쪽이 signal로 가른다.
 */
function linkSignals(timeoutMs: number, outer: AbortSignal | undefined) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  const onOuterAbort = (): void => {
    controller.abort();
  };
  outer?.addEventListener("abort", onOuterAbort);
  if (outer?.aborted === true) controller.abort();
  return {
    signal: controller.signal,
    dispose: (): void => {
      clearTimeout(timer);
      outer?.removeEventListener("abort", onOuterAbort);
    },
  };
}

/** 요청을 보내고 값을 받는다. 실패하면 UiFailure를 던진다. 본문은 오류에 싣지 않는다 (W-KEY-7). */
export async function request<T>(
  method: HttpMethod,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const link = linkSignals(options.timeoutMs ?? SETTINGS.requestTimeoutMs, options.signal);
  try {
    let response: Response;
    try {
      response = await fetch(`/api${path}`, {
        method,
        credentials: "same-origin",
        cache: "no-store",
        headers:
          options.body === undefined
            ? { Accept: "application/json" }
            : { Accept: "application/json", "Content-Type": "application/json" },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: link.signal,
      });
    } catch {
      throw new UiFailure(networkError());
    }
    if (!response.ok) throw await failureFromResponse(response);
    if (response.status === 204) return undefined as T;
    try {
      return (await response.json()) as T;
    } catch {
      throw new UiFailure(networkError());
    }
  } finally {
    link.dispose();
  }
}
