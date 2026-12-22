// 실제 LLM을 부르지 않는다. 네트워크 자리에 정해 둔 응답을 넣고, SDK를 거친 결과가 어떤 종류로 바뀌는지 본다.

import { describe, expect, it } from "vitest";

import { AnthropicLlmClient } from "../../src/llm/anthropic-llm-client.js";
import type { NarrationChunk } from "../../src/llm/llm-client.js";
import { testConfig } from "../helpers/config.js";

interface Captured {
  url: string;
  headers: Headers;
  body: Record<string, unknown> | null;
}

/** SDK가 키를 싣는 헤더. 키의 모양에 따라 둘 가운데 하나를 쓴다 */
function sentKey(headers: Headers): string {
  return headers.get("x-api-key") ?? headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
}

function sse(events: [string, unknown][]): Response {
  const body = events
    .map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join("");
  return new Response(body, { status: 200, headers: { "content-type": "text/event-stream" } });
}

function messageStream(text: string, stopReason: string): Response {
  return sse([
    [
      "message_start",
      {
        type: "message_start",
        message: {
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: "m",
          content: [],
          stop_reason: null,
          stop_sequence: null,
          usage: {
            input_tokens: 100,
            output_tokens: 1,
            cache_read_input_tokens: 40,
            cache_creation_input_tokens: 7,
          },
        },
      },
    ],
    [
      "content_block_start",
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
    ],
    [
      "content_block_delta",
      {
        type: "content_block_delta",
        index: 0,
        delta: { type: "text_delta", text: text.slice(0, 5) },
      },
    ],
    [
      "content_block_delta",
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: text.slice(5) } },
    ],
    ["content_block_stop", { type: "content_block_stop", index: 0 }],
    [
      "message_delta",
      {
        type: "message_delta",
        delta: { stop_reason: stopReason, stop_sequence: null },
        usage: { output_tokens: 25 },
      },
    ],
    ["message_stop", { type: "message_stop" }],
  ]);
}

function errorResponse(status: number, type: string): Response {
  return new Response(JSON.stringify({ type: "error", error: { type, message: "x" } }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function clientWith(respond: () => Response): { client: AnthropicLlmClient; calls: Captured[] } {
  const calls: Captured[] = [];
  const fakeFetch: typeof fetch = (input, init) => {
    const raw = typeof init?.body === "string" ? init.body : null;
    calls.push({
      url: input instanceof Request ? input.url : input.toString(),
      headers: new Headers(init?.headers),
      body: raw === null ? null : (JSON.parse(raw) as Record<string, unknown>),
    });
    return Promise.resolve(respond());
  };
  // 재시도를 끈다. 재시도는 SDK의 일이고, 여기서는 종류로 바꾸는 것만 본다
  const config = { ...testConfig(), llm: { ...testConfig().llm, maxRetries: 0 } };
  return { client: new AnthropicLlmClient(config, fakeFetch), calls };
}

const REQUEST = {
  system: [{ text: "지시문" }, { text: "룰", cacheBreakpoint: true as const }],
  user: [{ text: "장면", cacheBreakpoint: true as const }, { text: "이번 턴" }],
};
const SCHEMA = { type: "object", properties: {}, additionalProperties: false };

async function collect(stream: AsyncIterable<NarrationChunk>): Promise<NarrationChunk[]> {
  const chunks: NarrationChunk[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return chunks;
}

describe("AnthropicLlmClient.adjudicate", () => {
  it("API-NFR-7: 역할에 고정된 모양으로 요청하고 데이터와 사용량을 돌려준다", async () => {
    const { client, calls } = clientWith(() => messageStream('{"a":1,"b":[2]}', "end_turn"));
    const result = await client.adjudicate(
      { ...REQUEST, outputSchema: SCHEMA },
      { apiKey: "sk-test-visitor" },
    );

    expect(result).toMatchObject({
      ok: true,
      value: { a: 1, b: [2] },
      usage: { inputTokens: 100, outputTokens: 25, cacheReadTokens: 40, cacheWriteTokens: 7 },
    });
    const call = calls[0]!;
    // 환경의 자격 증명이 아니라 넘긴 키가 실린다 (AP-15)
    expect(sentKey(call.headers)).toBe("sk-test-visitor");
    expect(call.body).toMatchObject({
      model: "claude-opus-5-5",
      max_tokens: 8000,
      stream: true,
      output_config: { effort: "medium" },
    });
    // 구조화된 출력은 쓰지 않는다(실제 API가 판정 스키마의 문법이 너무 크다고 거부했다).
    // 스키마는 지시문의 맨 앞에 글로 간다
    expect(call.body?.["output_config"]).not.toHaveProperty("format");
    const system = call.body?.["system"] as { text: string }[];
    expect(system[0]?.text).toContain(JSON.stringify(SCHEMA));
    expect(system[1]?.text).toBe("지시문");
    // 생각하기, 도구, 강제 선택을 지정하지 않는다
    expect(call.body).not.toHaveProperty("thinking");
    expect(call.body).not.toHaveProperty("tools");
    expect(call.body).not.toHaveProperty("tool_choice");
    // 재사용 지점은 표시한 조각에만 붙는다 (AP-9)
    expect(system.slice(1)).toEqual([
      { type: "text", text: "지시문" },
      { type: "text", text: "룰", cache_control: { type: "ephemeral" } },
    ]);
    expect(call.body?.["messages"]).toEqual([
      {
        role: "user",
        content: [
          { type: "text", text: "장면", cache_control: { type: "ephemeral" } },
          { type: "text", text: "이번 턴" },
        ],
      },
    ]);
  });

  it("AP-8: 답에 코드 울타리나 앞뒤의 글이 붙어 와도 JSON 객체만 읽는다", async () => {
    const { client } = clientWith(() =>
      messageStream('판정입니다.\n```json\n{"a":{"b":1}}\n```', "end_turn"),
    );
    const result = await client.adjudicate({ ...REQUEST, outputSchema: SCHEMA }, { apiKey: "k" });
    expect(result).toMatchObject({ ok: true, value: { a: { b: 1 } } });
  });

  it.each([
    [401, "authentication_error", "key_invalid"],
    [403, "permission_error", "key_invalid"],
    [429, "rate_limit_error", "key_limit"],
    [402, "billing_error", "key_limit"],
    [500, "api_error", "gm_unavailable"],
    [529, "overloaded_error", "gm_unavailable"],
    [400, "invalid_request_error", "internal"],
  ])("AP-5: 상태 코드 %i는 %s → %s", async (status, type, failure) => {
    const { client } = clientWith(() => errorResponse(status, type));
    const result = await client.adjudicate({ ...REQUEST, outputSchema: SCHEMA }, { apiKey: "k" });
    expect(result).toEqual({ ok: false, failure, usage: null });
  });

  it("AP-5: 거절로 끝나면 gm_declined다", async () => {
    const { client } = clientWith(() => messageStream("", "refusal"));
    const result = await client.adjudicate({ ...REQUEST, outputSchema: SCHEMA }, { apiKey: "k" });
    expect(result).toMatchObject({ ok: false, failure: "gm_declined" });
  });

  it("AP-5: 출력 상한에 닿았거나 JSON이 아니면 통과하지 못한 판정으로 다룬다", async () => {
    const cut = clientWith(() => messageStream('{"a":', "max_tokens"));
    expect(
      await cut.client.adjudicate({ ...REQUEST, outputSchema: SCHEMA }, { apiKey: "k" }),
    ).toMatchObject({
      ok: false,
      failure: "malformed",
    });
    const broken = clientWith(() => messageStream("not json", "end_turn"));
    expect(
      await broken.client.adjudicate({ ...REQUEST, outputSchema: SCHEMA }, { apiKey: "k" }),
    ).toMatchObject({
      ok: false,
      failure: "malformed",
    });
  });

  it("AP-3: 취소 신호가 오면 aborted로 끝난다", async () => {
    const { client } = clientWith(() => messageStream("{}", "end_turn"));
    const controller = new AbortController();
    controller.abort();
    const result = await client.adjudicate(
      { ...REQUEST, outputSchema: SCHEMA },
      { apiKey: "k", signal: controller.signal },
    );
    expect(result).toEqual({ ok: false, failure: "aborted", usage: null });
  });

  it("A-CRED-6: 실패의 결과에 키와 원래의 오류가 담기지 않는다", async () => {
    const { client } = clientWith(() => errorResponse(401, "authentication_error"));
    const result = await client.adjudicate(
      { ...REQUEST, outputSchema: SCHEMA },
      { apiKey: "sk-SENTINEL-KEY" },
    );
    expect(JSON.stringify(result)).not.toContain("SENTINEL");
  });
});

describe("AnthropicLlmClient.narrate", () => {
  it("API-NFR-7: 글을 받는 대로 조각으로 넘기고 사용량으로 끝난다", async () => {
    const { client, calls } = clientWith(() =>
      messageStream("문이 열린다. 안은 어둡다.", "end_turn"),
    );
    const chunks = await collect(client.narrate(REQUEST, { apiKey: "k" }));

    expect(chunks.filter((chunk) => chunk.type === "text").map((chunk) => chunk.text)).toEqual([
      "문이 열린",
      "다. 안은 어둡다.",
    ]);
    expect(chunks.at(-1)).toMatchObject({
      type: "done",
      truncated: false,
      usage: { outputTokens: 25 },
    });
    expect(calls[0]!.body).toMatchObject({
      model: "claude-sonnet-5-5",
      max_tokens: 2000,
      output_config: { effort: "low" },
    });
    expect(calls[0]!.body?.["output_config"]).not.toHaveProperty("format");
  });

  it("AP-5: 출력 상한에 닿으면 받은 데까지를 서술로 끝낸다", async () => {
    const { client } = clientWith(() => messageStream("문이 열린다", "max_tokens"));
    const chunks = await collect(client.narrate(REQUEST, { apiKey: "k" }));
    expect(chunks.at(-1)).toMatchObject({ type: "done", truncated: true });
  });

  it("AP-5: 실패는 마지막 조각으로 알린다", async () => {
    const limited = clientWith(() => errorResponse(429, "rate_limit_error"));
    expect(await collect(limited.client.narrate(REQUEST, { apiKey: "k" }))).toEqual([
      { type: "failed", failure: "key_limit", usage: null },
    ]);
    const refused = clientWith(() => messageStream("", "refusal"));
    expect((await collect(refused.client.narrate(REQUEST, { apiKey: "k" }))).at(-1)).toMatchObject({
      type: "failed",
      failure: "gm_declined",
    });
  });
});

describe("AnthropicLlmClient.verifyKey", () => {
  const models = (): Response =>
    new Response(JSON.stringify({ data: [], has_more: false, first_id: null, last_id: null }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });

  it("AP-10: 값이 들지 않는 모델 조회로 확인한다", async () => {
    const { client, calls } = clientWith(models);
    expect(await client.verifyKey("sk-test")).toBe("valid");
    expect(calls[0]!.url).toContain("/v1/models");
    expect(sentKey(calls[0]!.headers)).toBe("sk-test");
  });

  it("AP-10: 거부되면 invalid, 닿지 못하면 unavailable이다", async () => {
    expect(
      await clientWith(() => errorResponse(401, "authentication_error")).client.verifyKey("k"),
    ).toBe("invalid");
    expect(await clientWith(() => errorResponse(503, "api_error")).client.verifyKey("k")).toBe(
      "unavailable",
    );
    expect(
      await clientWith(() => errorResponse(429, "rate_limit_error")).client.verifyKey("k"),
    ).toBe("unavailable");
  });
});
