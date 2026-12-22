// 테스트용 LLM. 정해 둔 응답을 차례로 내고, 받은 요청을 기록한다. 실제 LLM을 부르지 않는다.

import type {
  CallOptions,
  LlmClient,
  LlmFailureKind,
  LlmRequest,
  LlmResult,
  LlmUsage,
  NarrationChunk,
} from "../../src/llm/llm-client.js";

export const FAKE_USAGE: LlmUsage = {
  model: "fake",
  inputTokens: 100,
  outputTokens: 20,
  cacheReadTokens: 50,
  cacheWriteTokens: 5,
  durationMs: 1,
};

type AdjudicateStep =
  | { value: unknown }
  | { failure: LlmFailureKind }
  /** 부른 쪽이 취소할 때까지 끝나지 않는다 */
  | { hang: true };

type NarrateStep =
  | { text: string; truncated?: boolean }
  | { failure: LlmFailureKind; after?: string }
  /** 조각을 하나 낸 뒤, release()가 불릴 때까지 기다린다 */
  | { text: string; gate: Promise<void> };

export interface RecordedCall {
  role: "adjudicate" | "narrate";
  request: LlmRequest;
  apiKey: string;
  hadSignal: boolean;
}

function chunksOf(text: string): string[] {
  const middle = Math.ceil(text.length / 2);
  return [text.slice(0, middle), text.slice(middle)].filter((part) => part !== "");
}

export class FakeLlmClient implements LlmClient {
  readonly calls: RecordedCall[] = [];
  readonly verified: string[] = [];
  private readonly adjudicateQueue: AdjudicateStep[] = [];
  private readonly narrateQueue: NarrateStep[] = [];
  keyVerdict: "valid" | "invalid" | "unavailable" = "valid";

  /** 판정자의 다음 응답들 */
  rule(...steps: AdjudicateStep[]): this {
    this.adjudicateQueue.push(...steps);
    return this;
  }

  /** 서술자의 다음 응답들 */
  say(...steps: (NarrateStep | string)[]): this {
    this.narrateQueue.push(
      ...steps.map((step) => (typeof step === "string" ? { text: step } : step)),
    );
    return this;
  }

  get pending(): { adjudicate: number; narrate: number } {
    return { adjudicate: this.adjudicateQueue.length, narrate: this.narrateQueue.length };
  }

  callsOf(role: RecordedCall["role"]): RecordedCall[] {
    return this.calls.filter((call) => call.role === role);
  }

  adjudicate(
    request: LlmRequest & { outputSchema: Record<string, unknown> },
    options: CallOptions,
  ): Promise<LlmResult<unknown>> {
    this.calls.push({
      role: "adjudicate",
      request,
      apiKey: options.apiKey,
      hadSignal: options.signal !== undefined,
    });
    const step = this.adjudicateQueue.shift();
    if (step === undefined) throw new Error("FakeLlmClient: 준비한 판정이 떨어졌다.");
    if ("hang" in step) {
      return new Promise((resolve) => {
        const done = (): void => {
          resolve({ ok: false, failure: "aborted", usage: null });
        };
        if (options.signal?.aborted === true) done();
        else options.signal?.addEventListener("abort", done, { once: true });
      });
    }
    if ("failure" in step) {
      return Promise.resolve({
        ok: false,
        failure: step.failure,
        usage: step.failure === "malformed" ? FAKE_USAGE : null,
      });
    }
    return Promise.resolve({ ok: true, value: structuredClone(step.value), usage: FAKE_USAGE });
  }

  async *narrate(request: LlmRequest, options: CallOptions): AsyncIterable<NarrationChunk> {
    this.calls.push({
      role: "narrate",
      request,
      apiKey: options.apiKey,
      hadSignal: options.signal !== undefined,
    });
    const step = this.narrateQueue.shift();
    if (step === undefined) throw new Error("FakeLlmClient: 준비한 서술이 떨어졌다.");
    if ("failure" in step) {
      if (step.after !== undefined) yield { type: "text", text: step.after };
      yield { type: "failed", failure: step.failure, usage: null };
      return;
    }
    const [first, ...rest] = chunksOf(step.text);
    if (first !== undefined) yield { type: "text", text: first };
    if ("gate" in step) await step.gate;
    for (const text of rest) yield { type: "text", text };
    yield {
      type: "done",
      usage: FAKE_USAGE,
      truncated: "truncated" in step && step.truncated === true,
    };
  }

  verifyKey(apiKey: string): Promise<"valid" | "invalid" | "unavailable"> {
    this.verified.push(apiKey);
    return Promise.resolve(this.keyVerdict);
  }
}

/** 요청의 모든 글을 이어 붙인다. 무엇이 들어갔는지 볼 때 쓴다. */
export function requestText(request: LlmRequest): string {
  return [...request.system, ...request.user].map((block) => block.text).join("\n\n");
}
