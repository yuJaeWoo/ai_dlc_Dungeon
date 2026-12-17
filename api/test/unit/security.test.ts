import { describe, expect, it } from "vitest";

import { parseCookies, serializeCookie } from "../../src/auth/cookies.js";
import { HttpKakaoClient } from "../../src/auth/kakao.client.js";
import { createLogger } from "../../src/common/logger.js";
import { singleLine } from "../../src/common/text.js";
import { KeyCipher, KeyCipherError } from "../../src/credential/key-cipher.js";
import { formatEvent } from "../../src/session/turn-event-stream.js";
import { testConfig } from "../helpers/config.js";

const KEY = Buffer.alloc(32, 7);

describe("키의 암호화", () => {
  const cipher = new KeyCipher(KEY);

  it("AP-15: 암호화한 것을 같은 사용자로 풀면 원래 값이다", () => {
    const stored = cipher.encrypt("sk-ant-secret-value", "user-1");
    expect(stored).not.toContain("secret");
    expect(cipher.decrypt(stored, "user-1")).toBe("sk-ant-secret-value");
    const raw = Buffer.from(stored, "base64");
    // 판 번호(1) | 초기값(12) | 암호문 | 인증 태그(16)
    expect(raw[0]).toBe(1);
    expect(raw.length).toBe(1 + 12 + "sk-ant-secret-value".length + 16);
  });

  it("AP-15: 초기값은 매번 새로 뽑는다", () => {
    expect(cipher.encrypt("same", "user-1")).not.toBe(cipher.encrypt("same", "user-1"));
  });

  it("AP-15: 다른 사용자의 행으로 옮긴 암호문은 풀리지 않는다", () => {
    const stored = cipher.encrypt("sk-ant-secret-value", "user-1");
    expect(() => cipher.decrypt(stored, "user-2")).toThrow(KeyCipherError);
  });

  it("AP-15: 고쳐진 암호문, 다른 키, 모르는 판 번호는 풀리지 않고, 오류에 값이 없다", () => {
    const stored = cipher.encrypt("sk-ant-secret-value", "user-1");
    const raw = Buffer.from(stored, "base64");
    const tampered = Buffer.from(raw);
    tampered[15] = (tampered[15] ?? 0) ^ 1;
    const version = Buffer.from(raw);
    version[0] = 2;
    const attempts: (() => string)[] = [
      () => cipher.decrypt(tampered.toString("base64"), "user-1"),
      () => cipher.decrypt(version.toString("base64"), "user-1"),
      () => cipher.decrypt("AQ==", "user-1"),
      () => cipher.decrypt("", "user-1"),
      () => new KeyCipher(Buffer.alloc(32, 8)).decrypt(stored, "user-1"),
      () => new KeyCipher(null).decrypt(stored, "user-1"),
      () => new KeyCipher(null).encrypt("x", "user-1"),
    ];
    for (const attempt of attempts) {
      let message = "";
      try {
        attempt();
      } catch (error) {
        expect(error).toBeInstanceOf(KeyCipherError);
        message = (error as Error).message;
      }
      expect(message).not.toBe("");
      expect(message).not.toContain("secret");
    }
    expect(new KeyCipher(null).available).toBe(false);
    expect(cipher.available).toBe(true);
  });
});

describe("쿠키", () => {
  it("AP-14: HttpOnly, SameSite=Lax, 도메인 지정 없음. 운영 환경에서는 Secure", () => {
    expect(serializeCookie("s", "v", { maxAgeMs: 604_800_000, secure: true })).toBe(
      "s=v; Path=/; Max-Age=604800; HttpOnly; SameSite=Lax; Secure",
    );
    expect(serializeCookie("s", "", { maxAgeMs: 0, secure: false, path: "/api/auth" })).toBe(
      "s=; Path=/api/auth; Max-Age=0; HttpOnly; SameSite=Lax",
    );
    expect(testConfig({ NODE_ENV: "development" }).cookie.secure).toBe(false);
  });

  it("AP-14: 쿠키 헤더를 읽는다. 같은 이름이 여럿이면 처음 것이다", () => {
    expect(parseCookies("a=1; b=x=y;  c = 3 ; a=2; =bad; novalue")).toEqual({
      a: "1",
      b: "x=y",
      c: "3",
    });
    expect(parseCookies(undefined)).toEqual({});
    expect(parseCookies("")).toEqual({});
  });
});

describe("카카오와의 통신", () => {
  const config = { clientId: "client-id", clientSecret: "client-secret" };
  type Call = { url: string; init: RequestInit | undefined };

  function client(responses: (Response | Error)[]): { kakao: HttpKakaoClient; calls: Call[] } {
    const calls: Call[] = [];
    const fake = ((input: string | URL | Request, init?: RequestInit) => {
      calls.push({
        url: typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
        init,
      });
      const next = responses.shift();
      if (next === undefined || next instanceof Error)
        return Promise.reject(next ?? new Error("no response"));
      return Promise.resolve(next);
    }) as typeof fetch;
    return { kakao: new HttpKakaoClient(config, fake), calls };
  }
  const json = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), { status });

  it("A-AUTH-4: 인가 주소에 state와 돌아올 주소를 담는다", () => {
    const url = new URL(
      client([]).kakao.authorizeUrl("st at/e", "http://localhost:5173/api/auth/kakao/callback"),
    );
    expect(`${url.origin}${url.pathname}`).toBe("https://kauth.kakao.com/oauth/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: "client-id",
      redirect_uri: "http://localhost:5173/api/auth/kakao/callback",
      response_type: "code",
      state: "st at/e",
    });
    expect(url.toString()).not.toContain("client-secret");
  });

  it("A-AUTH-4: 코드를 토큰으로 바꾸고 사용자를 읽는다", async () => {
    const { kakao, calls } = client([
      json({ access_token: "tok" }),
      json({ id: 4242, kakao_account: { profile: { nickname: "가람" } } }),
    ]);
    expect(await kakao.fetchUser("the-code", "http://cb")).toEqual({
      id: "4242",
      nickname: "가람",
    });
    expect(calls[0]?.url).toBe("https://kauth.kakao.com/oauth/token");
    const form = Object.fromEntries(calls[0]?.init?.body as URLSearchParams);
    expect(form).toEqual({
      grant_type: "authorization_code",
      client_id: "client-id",
      client_secret: "client-secret",
      redirect_uri: "http://cb",
      code: "the-code",
    });
    expect(calls[1]?.url).toBe("https://kapi.kakao.com/v2/user/me");
    expect((calls[1]?.init?.headers as Record<string, string>)["authorization"]).toBe("Bearer tok");
  });

  it("A-AUTH-4: 별명이 없으면 기본 이름을 쓰고, 옛 응답의 별명도 읽는다", async () => {
    expect(
      await client([json({ access_token: "t" }), json({ id: "7" })]).kakao.fetchUser("c", "r"),
    ).toEqual({ id: "7", nickname: "모험가" });
    expect(
      await client([
        json({ access_token: "t" }),
        json({ id: 7, properties: { nickname: "나래" } }),
      ]).kakao.fetchUser("c", "r"),
    ).toEqual({ id: "7", nickname: "나래" });
  });

  it("A-AUTH-4: 어느 단계든 실패하면 사용자가 없는 것이다", async () => {
    const failures: (Response | Error)[][] = [
      [json({ error: "invalid_grant" }, 400)],
      [json({ token_type: "bearer" })],
      [json({ access_token: "t" }), json({}, 401)],
      [json({ access_token: "t" }), json({ kakao_account: {} })],
      [json({ access_token: "t" }), json(null)],
      [new Error("network down")],
      [json({ access_token: "t" }), new Error("timeout")],
      [new Response("not json")],
    ];
    for (const responses of failures) {
      expect(await client(responses).kakao.fetchUser("c", "r")).toBeNull();
    }
  });
});

describe("로그의 가림", () => {
  it("AP-22: 비밀이 들 수 있는 필드는 가리고, 오류는 종류와 메시지만 찍는다", () => {
    const lines: string[] = [];
    const logger = createLogger(
      { ...testConfig(), logLevel: "info" },
      { write: (line: string) => void lines.push(line) },
    );
    logger.info({
      apiKey: "SENTINEL_1",
      token: "SENTINEL_2",
      secret: "SENTINEL_3",
      lockToken: "SENTINEL_4",
      nested: {
        apiKey: "SENTINEL_5",
        authorization: "SENTINEL_6",
        cookie: "SENTINEL_7",
        token: "SENTINEL_8",
      },
      req: {
        headers: {
          authorization: "SENTINEL_9",
          cookie: "SENTINEL_10",
          "x-api-key": "SENTINEL_11",
          accept: "kept",
        },
      },
      res: { headers: { "set-cookie": ["SENTINEL_12"] } },
    });
    const error = Object.assign(new Error("실패했다"), {
      headers: { "x-api-key": "SENTINEL_13" },
      stack: "SENTINEL_14",
    });
    logger.error({ event: "turn_error", err: error });
    const text = lines.join("");
    expect(text).not.toContain("SENTINEL");
    expect(text).toContain("kept");
    expect(text).toContain("[가림]");
    expect(JSON.parse(lines[1] ?? "{}")).toMatchObject({
      err: { type: "Error", message: "실패했다" },
    });
    logger.error({ err: "문자열 오류" });
    expect(JSON.parse(lines[2] ?? "{}")).toMatchObject({ err: { type: "unknown" } });
  });

  it("AP-22: 테스트 환경의 기본 로그 수준은 조용함이다", () => {
    const lines: string[] = [];
    createLogger(testConfig(), { write: (line: string) => void lines.push(line) }).error("x");
    expect(lines).toEqual([]);
  });
});

describe("작은 도우미", () => {
  it("A-CHR-3: 제어 문자와 줄바꿈을 공백으로 바꾼다", () => {
    expect(singleLine("  가\n나\r\n다\t라\u0000마 바\u0085사  ")).toBe("가 나 다 라 마 바 사");
    expect(singleLine("\n\t")).toBe("");
    expect(singleLine("그대로 ⓧ <b>")).toBe("그대로 ⓧ <b>");
  });

  it("AP-4: 이벤트는 종류와 JSON 한 줄로 보낸다", () => {
    expect(formatEvent({ type: "narration_delta", text: "문이\n열린다" })).toBe(
      'event: narration_delta\ndata: {"type":"narration_delta","text":"문이\\n열린다"}\n\n',
    );
  });
});
