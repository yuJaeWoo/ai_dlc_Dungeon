import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, luminance } from "./contrast";
import { buildCsp, createNonce, SECURITY_HEADERS } from "./csp";
import { formatDateTime, particle, signed, withParticle } from "./korean";
import { safeReturnPath } from "./safeReturnPath";
import { FAILURE_REASON_TEXT, KEY_GUIDE, SUGGESTIONS } from "./text";
import { COLORS, DICE_COLORS, HIGHLIGHT_MIX, mixColors, SURFACES, TEXT_COLORS } from "./theme";
import { errorText, isRetryable, isUiError, networkError, toUiError, UiFailure } from "./ui-error";

describe("safeReturnPath", () => {
  it("W-NAV-6: 이 서비스 안의 화면 주소는 그대로 받는다", () => {
    for (const path of [
      "/home",
      "/play/abc",
      "/characters/x1",
      "/settings/key",
      "/adventures?a=1",
    ]) {
      expect(safeReturnPath(path)).toBe(path);
    }
  });

  it("W-NAV-6: 다른 사이트로 읽힐 수 있는 값은 버린다", () => {
    const bad = [
      null,
      undefined,
      "",
      "/",
      "https://evil.example/play/1",
      "//evil.example/play/1",
      "/\\evil.example",
      "play/1",
      "/play/1\\x",
      "/play/\n1",
      "/unknown",
      "/homepage",
      "/api/auth/logout",
      `/play/${"a".repeat(300)}`,
    ];
    for (const value of bad) expect(safeReturnPath(value)).toBeNull();
  });
});

describe("csp", () => {
  it("WP-17: 운영의 정책은 nonce와 strict-dynamic만 허용하고 인라인과 eval을 막는다", () => {
    const csp = buildCsp("abc123", "production");
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("style-src-elem 'self' 'nonce-abc123'");
    expect(csp).not.toMatch(/style-src-elem[^;]*unsafe-inline/);
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'none'");
  });

  it("WP-17: 개발의 정책만 eval과 웹소켓을 허용한다", () => {
    const csp = buildCsp("n", "development");
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("ws:");
    // 개발 도구의 스타일이 막히지 않게 스타일에는 nonce를 두지 않는다 (nonce가 있으면 unsafe-inline이 무시된다)
    expect(csp).toContain("style-src-elem 'self' 'unsafe-inline';");
    expect(buildCsp("n", "production")).toContain("style-src-elem 'self' 'nonce-n';");
  });

  it("WP-17: nonce는 부를 때마다 다르고, 보안 머리말이 정해져 있다", () => {
    expect(createNonce()).not.toBe(createNonce());
    expect(createNonce().length).toBeGreaterThanOrEqual(16);
    const headers = new Map(SECURITY_HEADERS);
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("X-Frame-Options")).toBe("DENY");
  });
});

describe("색의 대비", () => {
  it("WP-11: 흰색과 검은색의 대비는 21이다", () => {
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(luminance("#000000")).toBe(0);
    expect(() => luminance("red")).toThrow();
  });

  it("WP-11: 글자색은 어느 면 위에서도 4.5:1을 넘는다", () => {
    for (const text of TEXT_COLORS) {
      for (const surface of SURFACES) {
        expect(
          contrastRatio(COLORS[text], COLORS[surface]),
          `${text} on ${surface}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrastRatio(COLORS["on-accent"], COLORS.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it("WP-11: 입력의 테두리와 초점 표시는 3:1을 넘는다", () => {
    for (const surface of SURFACES) {
      expect(contrastRatio(COLORS.edge, COLORS[surface])).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(COLORS.accent, COLORS[surface])).toBeGreaterThanOrEqual(3);
    }
  });

  it("WP-9: 주사위의 숫자는 주사위의 바탕 위에서 또렷하다", () => {
    expect(contrastRatio(DICE_COLORS.numeral, DICE_COLORS.face)).toBeGreaterThanOrEqual(7);
  });

  it("WP-11: 스타일 파일의 색은 색의 표와 같다", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles/globals.css"), "utf8");
    for (const [name, value] of Object.entries(COLORS)) {
      expect(css).toContain(`--color-${name}: ${value};`);
    }
  });
});

describe("강조의 바탕", () => {
  it("W-STATE-3, WEB-NFR-23: 값이 바뀐 자리를 강조하는 동안에도 그 위의 글자가 4.5:1을 넘는다", () => {
    const css = readFileSync(resolve(process.cwd(), "src/styles/globals.css"), "utf8");
    expect(css).toContain(`var(--color-accent) ${HIGHLIGHT_MIX * 100}%`);
    // 강조되는 자리는 패널(surface)과 그 위의 줄이다
    for (const surface of ["bg", "surface"] as const) {
      const tinted = mixColors(COLORS[surface], COLORS.accent, HIGHLIGHT_MIX);
      for (const text of ["ink", "muted"] as const) {
        expect(contrastRatio(COLORS[text], tinted)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

describe("한국어 표기", () => {
  it("W-CHANGE-2: 받침에 따라 조사를 고른다", () => {
    expect(withParticle("횃불", "을를")).toBe("횃불을");
    expect(withParticle("약초", "을를")).toBe("약초를");
    expect(withParticle("동굴", "으로")).toBe("동굴로");
    expect(withParticle("숲", "으로")).toBe("숲으로");
    expect(withParticle("마을 어귀", "으로")).toBe("마을 어귀로");
    expect(particle("늑대", "이가")).toBe("가");
    expect(particle("촌장", "은는")).toBe("은");
  });

  it("W-CHANGE-2: 한글로 끝나지 않으면 두 가지를 함께 적는다", () => {
    expect(withParticle("Potion", "을를")).toBe("Potion을(를)");
    expect(withParticle("3", "으로")).toBe("3(으)로");
    expect(particle("", "이가")).toBe("이(가)");
  });

  it("W-ROLL-1: 수정치에는 부호를 붙인다", () => {
    expect(signed(3)).toBe("+3");
    expect(signed(0)).toBe("+0");
    expect(signed(-2)).toBe("−2");
  });

  it("W-TEXT-1: 날짜는 한국어로 적고, 읽을 수 없으면 비운다", () => {
    expect(formatDateTime("2026-12-17T06:05:00Z")).toMatch(/12월 1[78]일/);
    expect(formatDateTime("엉터리")).toBe("");
  });
});

describe("오류의 글", () => {
  it("W-ERR-3: 서버에 닿지 못했으면 연결을 확인하라고 덧붙인다", () => {
    const error = networkError();
    expect(error.network).toBe(true);
    expect(errorText(error)).toContain("연결을 확인해 주세요");
    expect(isRetryable(error)).toBe(true);
  });

  it("W-ERR-2: 정해 둔 코드는 화면의 글로, 그 밖은 서버의 글로 보여 준다", () => {
    const of = (code: string, message = "서버의 글") =>
      errorText({ code: code as never, message, fields: [], network: false });
    expect(of("rate_limited")).toBe("잠시 뒤에 다시 해 주세요.");
    expect(of("turn_in_progress")).toBe("앞의 행동을 처리하고 있습니다.");
    expect(of("character_busy")).toBe("이 캐릭터는 다른 모험을 하고 있습니다.");
    expect(of("key_missing")).toBe("API 키를 먼저 등록해 주세요.");
    expect(of("internal")).toBe("문제가 생겼습니다. 다시 시도해 주세요.");
    expect(of("limit_reached")).toBe("서버의 글");
    expect(of("limit_reached", "")).toBe("문제가 생겼습니다. 다시 시도해 주세요.");
  });

  it("W-ERR-1: 무엇이 던져졌든 화면의 오류로 바꾼다", () => {
    const failure = new UiFailure({
      code: "not_found",
      message: "없다",
      fields: [],
      network: false,
    });
    expect(isUiError(failure)).toBe(true);
    expect(toUiError(failure)).toEqual({
      code: "not_found",
      message: "없다",
      fields: [],
      network: false,
    });
    expect(toUiError(new Error("x")).code).toBe("internal");
    expect(toUiError(null).network).toBe(false);
    expect(isUiError({ code: "x" })).toBe(false);
    expect(isRetryable(toUiError(failure))).toBe(false);
  });
});

describe("고정 문구", () => {
  it("W-FAIL-6: 실패 까닭 일곱 가지에 모두 글이 있다", () => {
    expect(Object.keys(FAILURE_REASON_TEXT)).toHaveLength(7);
    for (const text of Object.values(FAILURE_REASON_TEXT)) expect(text.length).toBeGreaterThan(5);
  });

  it("W-KEY-1, W-PLAY-11: 키 안내는 네 항목이고 제안 예시의 마지막은 안내다", () => {
    expect(KEY_GUIDE).toHaveLength(4);
    expect(SUGGESTIONS).toHaveLength(4);
    expect(SUGGESTIONS.map((entry) => entry.hintOnly)).toEqual([false, false, false, true]);
  });
});
