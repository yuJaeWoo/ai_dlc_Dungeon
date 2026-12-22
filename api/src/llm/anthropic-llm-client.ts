// Claude API 연결. @anthropic-ai/sdk를 쓰는 유일한 파일이다.
//
// - 요청마다 방문자의 키로 클라이언트를 만든다. 환경의 자격 증명을 읽지 않는다 (AP-15).
// - SDK의 오류는 종류로만 바꿔 돌려준다. 원래의 오류 객체에는 요청 헤더가 들어 있을 수 있어 버린다.
// - 판정의 출력 모양은 구조화된 출력이 아니라 지시문의 글로 준다 (outputInstruction 참고).
// - 생각하기는 지정하지 않는다. 판정자의 모델은 끌 수 없고, 깊이는 effort로만 정한다 (AP-6).

import Anthropic from "@anthropic-ai/sdk";

import type { AppConfig } from "../config/config.js";
import type {
  CallOptions,
  LlmClient,
  LlmFailureKind,
  LlmRequest,
  LlmResult,
  LlmUsage,
  NarrationChunk,
  PromptBlock,
} from "./llm-client.js";

type FetchLike = typeof fetch;

function toBlocks(blocks: readonly PromptBlock[]): Anthropic.TextBlockParam[] {
  return blocks.map((block) =>
    block.cacheBreakpoint === true
      ? { type: "text", text: block.text, cache_control: { type: "ephemeral" } }
      : { type: "text", text: block.text },
  );
}

/**
 * 판정의 출력 형식을 글로 알린다.
 * 구조화된 출력(output_config.format)은 쓰지 않는다: 판정의 스키마(연산 13종과 판정 4종의 합집합)를
 * 실제 API가 "compiled grammar is too large"로 거부했다. 모양은 받은 뒤에 Zod와 엔진이 검사하고,
 * 맞지 않으면 위반을 붙여 한 번 다시 묻는다 (AP-8, A-TURN-5).
 */
export function outputInstruction(schema: Record<string, unknown>): string {
  return [
    "# 출력 형식",
    "답은 아래 JSON Schema에 맞는 JSON 객체 하나뿐이다. 객체 앞뒤에 설명, 인사, 코드 울타리(```)를 붙이지 않는다.",
    "스키마에 없는 필드를 넣지 않는다. 선택 필드는 쓸 일이 없으면 아예 빼고, null이나 빈 문자열로 채우지 않는다.",
    "",
    JSON.stringify(schema),
  ].join("\n");
}

/** 답에서 JSON 객체를 꺼낸다. 코드 울타리나 앞뒤의 글이 붙어 왔어도 객체만 읽는다. */
export function extractJson(text: string): string {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}

/** SDK의 오류를 종류로 바꾼다 (AP-5). 글자 맞추기가 아니라 클래스와 상태 코드로 나눈다. */
export function classifyError(error: unknown): LlmFailureKind {
  if (error instanceof Anthropic.APIUserAbortError) return "aborted";
  if (error instanceof Anthropic.AuthenticationError) return "key_invalid";
  if (error instanceof Anthropic.PermissionDeniedError) return "key_invalid";
  if (error instanceof Anthropic.RateLimitError) return "key_limit";
  if (error instanceof Anthropic.APIConnectionError) return "gm_unavailable";
  if (error instanceof Anthropic.APIError) {
    const status = error.status as number | undefined;
    // 잔액 부족
    if (status === 402) return "key_limit";
    // 상태 코드가 없는 것은 스트림 도중에 온 오류다
    if (status === undefined || status === 408 || status >= 500) return "gm_unavailable";
  }
  return "internal";
}

export class AnthropicLlmClient implements LlmClient {
  constructor(
    private readonly config: AppConfig,
    /** 테스트가 네트워크를 대신할 때만 넘긴다 */
    private readonly fetchImpl?: FetchLike,
  ) {}

  private client(apiKey: string): Anthropic {
    return new Anthropic({
      apiKey,
      timeout: this.config.llm.timeoutMs,
      maxRetries: this.config.llm.maxRetries,
      ...(this.fetchImpl === undefined ? {} : { fetch: this.fetchImpl }),
    });
  }

  private usage(model: string, usage: Anthropic.Usage, startedAt: number): LlmUsage {
    return {
      model,
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      cacheReadTokens: usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
      durationMs: Math.round(performance.now() - startedAt),
    };
  }

  async adjudicate(
    request: LlmRequest & { outputSchema: Record<string, unknown> },
    options: CallOptions,
  ): Promise<LlmResult<unknown>> {
    const model = this.config.llm.adjudicatorModel;
    const startedAt = performance.now();
    let message: Anthropic.Message;
    try {
      // 긴 호출에서 연결이 끊기지 않게 스트리밍으로 받고, 끝난 뒤의 전체 메시지를 쓴다
      message = await this.client(options.apiKey)
        .messages.stream(
          {
            model,
            max_tokens: this.config.llm.adjudicatorMaxTokens,
            // 스키마는 지시문의 맨 앞에 글로 준다. 늘 같은 글이라 재사용 지점 앞에 놓인다 (AP-9)
            system: [
              { type: "text", text: outputInstruction(request.outputSchema) },
              ...toBlocks(request.system),
            ],
            messages: [{ role: "user", content: toBlocks(request.user) }],
            output_config: { effort: "medium" },
          },
          { signal: options.signal },
        )
        .finalMessage();
    } catch (error) {
      return { ok: false, failure: classifyError(error), usage: null };
    }

    const usage = this.usage(model, message.usage, startedAt);
    if (message.stop_reason === "refusal") return { ok: false, failure: "gm_declined", usage };
    // 출력 상한에 닿았으면 데이터가 잘렸다. 통과하지 못한 판정으로 다룬다
    if (message.stop_reason !== "end_turn") return { ok: false, failure: "malformed", usage };

    const text = message.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("");
    try {
      return { ok: true, value: JSON.parse(extractJson(text)) as unknown, usage };
    } catch {
      return { ok: false, failure: "malformed", usage };
    }
  }

  async *narrate(request: LlmRequest, options: CallOptions): AsyncIterable<NarrationChunk> {
    const model = this.config.llm.narratorModel;
    const startedAt = performance.now();
    try {
      const stream = this.client(options.apiKey).messages.stream(
        {
          model,
          max_tokens: this.config.llm.narratorMaxTokens,
          system: toBlocks(request.system),
          messages: [{ role: "user", content: toBlocks(request.user) }],
          output_config: { effort: "low" },
        },
        { signal: options.signal },
      );
      for await (const event of stream) {
        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
          yield { type: "text", text: event.delta.text };
        }
      }
      const message = await stream.finalMessage();
      const usage = this.usage(model, message.usage, startedAt);
      if (message.stop_reason === "refusal") {
        yield { type: "failed", failure: "gm_declined", usage };
        return;
      }
      yield { type: "done", usage, truncated: message.stop_reason === "max_tokens" };
    } catch (error) {
      yield { type: "failed", failure: classifyError(error), usage: null };
    }
  }

  async verifyKey(apiKey: string): Promise<"valid" | "invalid" | "unavailable"> {
    try {
      await this.client(apiKey).models.list({ limit: 1 });
      return "valid";
    } catch (error) {
      return classifyError(error) === "key_invalid" ? "invalid" : "unavailable";
    }
  }
}
