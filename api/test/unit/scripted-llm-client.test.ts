// 대본을 따르는 가짜 LLM (WP-21).

import { describe, expect, it } from "vitest";

import { createLogger } from "../../src/common/logger.js";
import { AnthropicLlmClient } from "../../src/llm/anthropic-llm-client.js";
import type { LlmRequest, NarrationChunk } from "../../src/llm/llm-client.js";
import { createLlmClient } from "../../src/llm/llm.module.js";
import {
  playerTextOf,
  scriptFor,
  SCRIPTS,
  ScriptedLlmClient,
} from "../../src/llm/scripted-llm-client.js";
import { testConfig } from "../helpers/config.js";

const OPTIONS = { apiKey: "any" };

function turnRequest(text: string, past: string[] = []): LlmRequest {
  const history = past.map((item) => JSON.stringify({ player_text: item })).join("\n");
  return {
    system: [{ text: "지시문" }],
    user: [{ text: `${history}\n## 이번 턴\n${JSON.stringify({ turn: 3, player_text: text })}` }],
  };
}

async function collect(stream: AsyncIterable<NarrationChunk>): Promise<NarrationChunk[]> {
  const chunks: NarrationChunk[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return chunks;
}

async function hintFor(client: ScriptedLlmClient, text: string): Promise<string> {
  const result = await client.adjudicate({ ...turnRequest(text), outputSchema: {} }, OPTIONS);
  if (!result.ok) throw new Error("판정이 실패했다");
  return (result.value as { narrationHint: string }).narrationHint;
}

function narrationRequest(hint: string): LlmRequest {
  return { system: [], user: [{ text: JSON.stringify({ hint }) }] };
}

describe("대본 가짜 LLM", () => {
  it("WP-21: 이번 턴의 글을 꺼낸다. 지난 턴의 글과 섞지 않는다", () => {
    expect(playerTextOf(turnRequest('문을 "살짝" 연다', ["굴림을 한다"]))).toBe('문을 "살짝" 연다');
    expect(playerTextOf({ system: [], user: [{ text: "글이 없다" }] })).toBe("");
  });

  it("WP-21: 글에 든 낱말로 대본을 고르고, 없으면 기본 대본이다", () => {
    expect(scriptFor("전투를 건다").name).toBe("전투");
    expect(scriptFor("주위를 살핀다").name).toBe("기본");
    expect(SCRIPTS.map((script) => script.keyword)).toEqual([
      "굴림",
      "전투",
      "끊김",
      "거절",
      "레벨",
      "결말",
    ]);
  });

  it("WP-21: 판정은 대본의 사본을 낸다. 받은 쪽이 고쳐도 대본이 바뀌지 않는다", async () => {
    const client = new ScriptedLlmClient(0);
    const first = await client.adjudicate({ ...turnRequest("굴림"), outputSchema: {} }, OPTIONS);
    if (!first.ok) throw new Error("판정이 실패했다");
    (first.value as { ruling: { kind: string } }).ruling.kind = "denied";
    const second = await client.adjudicate({ ...turnRequest("굴림"), outputSchema: {} }, OPTIONS);
    expect(second).toMatchObject({ ok: true, value: { ruling: { kind: "allowed" } } });
  });

  it("WP-21: 서술은 조각으로 오고 done으로 끝난다", async () => {
    const client = new ScriptedLlmClient(0);
    const chunks = await collect(
      client.narrate(narrationRequest(await hintFor(client, "살핀다")), OPTIONS),
    );
    expect(chunks.map((chunk) => chunk.type)).toEqual(["text", "text", "text", "done"]);
  });

  it("WP-21: 판정의 표시가 없는 서술 요청은 첫 장면이다", async () => {
    const chunks = await collect(
      new ScriptedLlmClient(0).narrate({ system: [], user: [{ text: "첫 장면" }] }, OPTIONS),
    );
    const first = chunks[0];
    expect(first?.type).toBe("text");
    expect(first?.type === "text" ? first.text : "").toContain("방앗간");
    expect(chunks.at(-1)?.type).toBe("done");
  });

  it("WP-21: 끊김 대본은 한 조각 뒤에 한 번 실패하고, 같은 요청이 다시 오면 끝까지 온다", async () => {
    const client = new ScriptedLlmClient(0);
    const request = narrationRequest(await hintFor(client, "끊김"));
    const first = await collect(client.narrate(request, OPTIONS));
    expect(first.map((chunk) => chunk.type)).toEqual(["text", "failed"]);
    expect(first[1]).toMatchObject({ failure: "gm_unavailable" });
    const second = await collect(client.narrate(request, OPTIONS));
    expect(second.map((chunk) => chunk.type)).toEqual(["text", "text", "done"]);
  });

  it("WP-21: 조각 사이에 쉬고, 취소되면 멈춘다", async () => {
    const client = new ScriptedLlmClient(20);
    const started = Date.now();
    await collect(client.narrate(narrationRequest("없는 표시"), OPTIONS));
    expect(Date.now() - started).toBeGreaterThanOrEqual(50);

    const controller = new AbortController();
    const stream = client.narrate(narrationRequest("없는 표시"), {
      ...OPTIONS,
      signal: controller.signal,
    });
    const seen: NarrationChunk[] = [];
    for await (const chunk of stream) {
      seen.push(chunk);
      controller.abort();
    }
    expect(seen.map((chunk) => chunk.type)).toEqual(["text", "failed"]);
    expect(seen[1]).toMatchObject({ failure: "aborted" });

    const aborted = new AbortController();
    aborted.abort();
    expect(
      await client.adjudicate(
        { ...turnRequest("살핀다"), outputSchema: {} },
        { ...OPTIONS, signal: aborted.signal },
      ),
    ).toEqual({ ok: false, failure: "aborted", usage: null });
  });

  it("WP-21: invalid가 든 키만 틀린 키로 본다", async () => {
    const client = new ScriptedLlmClient(0);
    expect(await client.verifyKey("sk-ant-anything")).toBe("valid");
    expect(await client.verifyKey("sk-ant-invalid-key")).toBe("invalid");
  });

  it("WP-21: 설정에 따라 구현을 고르고, 가짜를 쓰면 경고를 남긴다", () => {
    const lines: string[] = [];
    const logger = (level: string) =>
      createLogger(
        { ...testConfig(), logLevel: level },
        { write: (line: string) => void lines.push(line) },
      );
    expect(createLlmClient(testConfig(), logger("info"))).toBeInstanceOf(AnthropicLlmClient);
    expect(lines).toEqual([]);
    expect(createLlmClient(testConfig({ DEV_FAKE_LLM: "true" }), logger("info"))).toBeInstanceOf(
      ScriptedLlmClient,
    );
    expect(lines.join("")).toContain("fake_llm_enabled");
  });
});
