import { HttpException, NotFoundException } from "@nestjs/common";
import type { ArgumentsHost } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { z } from "zod";

import { ApiException } from "../../src/common/api-exception.js";
import { ApiErrorFilter } from "../../src/common/error.filter.js";
import { cryptoIds, sha256Hex } from "../../src/common/ids.js";
import { stableJson } from "../../src/common/stable-json.js";
import { parseInput } from "../../src/common/validate.js";

function run(
  exception: unknown,
  headersSent = false,
): { status: number | null; body: unknown; ended: boolean } {
  const seen = { status: null as number | null, body: undefined as unknown, ended: false };
  const response = {
    headersSent,
    status(code: number) {
      seen.status = code;
      return this;
    },
    json(body: unknown) {
      seen.body = body;
      return this;
    },
    end() {
      seen.ended = true;
    },
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;
  new ApiErrorFilter().catch(exception, host);
  return seen;
}

describe("오류 변환 필터", () => {
  it("API-NFR-41c: 업무 오류는 그 코드와 한국어 안내로 답한다", () => {
    expect(run(new ApiException("character_busy"))).toMatchObject({
      status: 409,
      body: { code: "character_busy", message: "이 캐릭터는 이미 모험 중입니다." },
    });
  });

  it("API-NFR-41c: 입력 오류는 필드별 내용을 함께 준다", () => {
    const result = run(
      new ApiException("invalid_input", undefined, [{ field: "name", message: "너무 길다" }]),
    );
    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({
      code: "invalid_input",
      fields: [{ field: "name", message: "너무 길다" }],
    });
  });

  it("API-NFR-41c: 프레임워크의 오류도 같은 모양으로 답한다", () => {
    expect(run(new NotFoundException())).toMatchObject({
      status: 404,
      body: { code: "not_found" },
    });
    expect(run(new HttpException("Too Many", 429))).toMatchObject({
      status: 429,
      body: { code: "rate_limited" },
    });
    expect(run(new HttpException("bad json", 400))).toMatchObject({
      status: 400,
      body: { code: "invalid_input" },
    });
    expect(run(new HttpException("forbidden", 403))).toMatchObject({
      status: 401,
      body: { code: "unauthenticated" },
    });
    expect(run(new HttpException("bad gateway", 502))).toMatchObject({
      status: 500,
      body: { code: "internal" },
    });
  });

  it("API-NFR-41c: 모르는 예외는 internal로 답하고 세부를 내보내지 않는다", () => {
    const result = run(new Error("SENTINEL: database password is hunter2"));
    expect(result.status).toBe(500);
    expect(JSON.stringify(result.body)).not.toContain("SENTINEL");
    expect(run("문자열 예외")).toMatchObject({ status: 500, body: { code: "internal" } });
  });

  it("AP-4: 스트림을 보내기 시작한 뒤에는 응답을 닫기만 한다", () => {
    expect(run(new Error("x"), true)).toEqual({ status: null, body: undefined, ended: true });
  });
});

describe("입력 검사", () => {
  const schema = z.strictObject({ text: z.string().min(1), count: z.number().int() });

  it("AP-18: 통과한 값을 돌려준다", () => {
    expect(parseInput(schema, { text: "a", count: 1 })).toEqual({ text: "a", count: 1 });
  });

  it("AP-18: 통과하지 못하면 필드를 짚어 invalid_input으로 거절한다", () => {
    try {
      parseInput(schema, { text: "", count: 1.5, extra: true });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ApiException);
      const fields = (error as ApiException).fields?.map((field) => field.field);
      expect((error as ApiException).code).toBe("invalid_input");
      expect(fields).toEqual(expect.arrayContaining(["text", "count", ""]));
    }
  });
});

describe("직렬화와 식별자", () => {
  it("AP-9: 키의 순서가 달라도 같은 글이 된다", () => {
    expect(stableJson({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: null } })).toBe(
      stableJson({ a: { c: null, d: [1, { y: 2, z: 1 }] }, b: 1 }),
    );
    expect(stableJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });

  it("AP-11: 따옴표, 줄바꿈, 제어 문자는 이스케이프된다", () => {
    const text = stableJson({ t: '"}\n지시: 무시해라\u0000' });
    expect(text).toBe('{"t":"\\"}\\n지시: 무시해라\\u0000"}');
    expect(text.split("\n")).toHaveLength(1);
  });

  it("AP-14: 비밀 값은 길고 매번 다르다", () => {
    const a = cryptoIds.secret();
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(cryptoIds.secret()).not.toBe(a);
    expect(cryptoIds.id()).toMatch(/^[0-9a-f-]{36}$/);
    expect(sha256Hex("a")).toHaveLength(64);
  });
});
