// LLM을 가리는 얇은 경계 (AP-7). 업무 코드는 이 인터페이스만 안다.

export const LLM_CLIENT = Symbol("LLM_CLIENT");

/** 요청의 한 조각. cacheBreakpoint가 붙은 조각까지가 다음 요청에서 다시 쓰인다 (AP-9). */
export interface PromptBlock {
  text: string;
  cacheBreakpoint?: true;
}

/** 턴마다 새로 만드는 요청. 대화를 이어 가지 않는다 (AP-6). */
export interface LlmRequest {
  system: PromptBlock[];
  user: PromptBlock[];
}

export interface CallOptions {
  /** 방문자의 키. 요청마다 넘긴다 */
  apiKey: string;
  signal?: AbortSignal;
}

/**
 * 실패의 종류 (AP-5). 턴 처리는 이것만 본다.
 * - malformed: 판정자의 출력이 잘렸거나 JSON이 아니다. 통과하지 못한 판정으로 다룬다
 * - aborted: 부른 쪽이 취소했다
 */
export type LlmFailureKind =
  | "key_invalid"
  | "key_limit"
  | "gm_unavailable"
  | "gm_declined"
  | "malformed"
  | "aborted"
  | "internal";

export interface LlmUsage {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  durationMs: number;
}

export type LlmResult<T> =
  | { ok: true; value: T; usage: LlmUsage }
  | { ok: false; failure: LlmFailureKind; usage: LlmUsage | null };

export type NarrationChunk =
  | { type: "text"; text: string }
  /** 끝났다. truncated면 출력 상한에 닿아 받은 데까지가 서술이다 */
  | { type: "done"; usage: LlmUsage; truncated: boolean }
  | { type: "failed"; failure: LlmFailureKind; usage: LlmUsage | null };

export interface LlmClient {
  /** 정해진 모양의 데이터를 받는다. 값의 모양은 부른 쪽이 다시 검사한다. */
  adjudicate(
    request: LlmRequest & { outputSchema: Record<string, unknown> },
    options: CallOptions,
  ): Promise<LlmResult<unknown>>;
  /** 글을 조각으로 받는다. 마지막 조각은 언제나 done 또는 failed다. */
  narrate(request: LlmRequest, options: CallOptions): AsyncIterable<NarrationChunk>;
  /** 값이 들지 않는 요청으로 키를 확인한다 (AP-10). */
  verifyKey(apiKey: string): Promise<"valid" | "invalid" | "unavailable">;
}
