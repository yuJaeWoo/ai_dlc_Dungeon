import { describe, expect, it } from "vitest";
import { createCryptoDice } from "../src/dice/crypto-dice.js";
import { createFixedDice } from "../src/dice/dice.js";
import {
  checkDiceExpression,
  formatDiceExpression,
  maxOfExpression,
  parseDiceExpression,
  rollExpression,
} from "../src/dice/expression.js";
import { DEFAULT_LIMITS, HARD_LIMITS, mergeLimits } from "../src/limits.js";
import { RULE_IDS, RULES } from "../src/rules.js";
import { rule } from "./helpers.js";

describe("안전 상한의 합치기", () => {
  it("조정이 없으면 기본값을 쓴다", () => {
    const merged = mergeLimits(undefined);
    expect(merged.ok && merged.value).toBe(DEFAULT_LIMITS);
  });

  it("조정한 항목만 바뀐다", () => {
    const merged = mergeLimits({ maxAmount: 120 });
    expect(merged.ok).toBe(true);
    if (!merged.ok) return;
    expect(merged.value.maxAmount).toBe(120);
    expect(merged.value.maxOperations).toBe(DEFAULT_LIMITS.maxOperations);
  });

  it("절대 한계를 넘거나 1보다 작은 조정은 거부한다", () => {
    const tooBig = mergeLimits({ maxAmount: HARD_LIMITS.maxAmount + 1 });
    const tooSmall = mergeLimits({ maxChecks: 0 });
    const notInteger = mergeLimits({ maxChecks: 2.5 });
    expect(tooBig.ok).toBe(false);
    expect(tooSmall.ok).toBe(false);
    expect(notInteger.ok).toBe(false);
    if (!tooBig.ok) expect(tooBig.errors[0]?.code).toBe("limit_exceeded");
  });
});

describe("규칙 목록", () => {
  it("번호마다 설명이 있다", () => {
    expect(RULE_IDS.length).toBeGreaterThan(80);
    for (const id of RULE_IDS) expect(RULES[id].length).toBeGreaterThan(0);
  });
});

describe("주사위", () => {
  it(rule("DICE-1", "고정 주사위는 정한 눈을 차례로 낸다"), () => {
    const dice = createFixedDice([3, 20, 1]);
    expect([dice.roll(6), dice.roll(20), dice.roll(4)]).toEqual([3, 20, 1]);
    expect(dice.remaining()).toBe(0);
  });

  it("고정 주사위는 눈이 떨어지거나 면 수에 맞지 않으면 오류를 낸다", () => {
    expect(() => createFixedDice([]).roll(20)).toThrow(/떨어졌다/);
    expect(() => createFixedDice([7]).roll(6)).toThrow(/나올 수 없다/);
    expect(() => createFixedDice([0]).roll(6)).toThrow(/나올 수 없다/);
  });

  it("실제 주사위는 1 이상 면 수 이하의 정수를 낸다", () => {
    const dice = createCryptoDice();
    const seen = new Set<number>();
    for (let i = 0; i < 600; i += 1) {
      const value = dice.roll(6);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(6);
      seen.add(value);
    }
    expect(seen.size).toBe(6);
    expect(() => dice.roll(0)).toThrow();
    expect(() => dice.roll(2.5)).toThrow();
  });
});

describe("주사위 식", () => {
  it(rule("DICE-9", "NdS, NdS+K, NdS-K만 해석한다"), () => {
    expect(parseDiceExpression("1d8")).toEqual({ count: 1, sides: 8, bonus: 0 });
    expect(parseDiceExpression("2d6+3")).toEqual({ count: 2, sides: 6, bonus: 3 });
    expect(parseDiceExpression("1d4-1")).toEqual({ count: 1, sides: 4, bonus: -1 });
    for (const bad of ["d8", "1d", "1d8+", "1d8 + 2", "1d8+2+1", "-1d8", "1D8", "8", ""]) {
      expect(parseDiceExpression(bad)).toBeNull();
    }
  });

  it(rule("DICE-9", "면 수는 4, 6, 8, 10, 12, 20만 허용한다"), () => {
    expect(checkDiceExpression({ count: 1, sides: 8, bonus: 0 }, DEFAULT_LIMITS)).toBeNull();
    expect(checkDiceExpression({ count: 1, sides: 7, bonus: 0 }, DEFAULT_LIMITS)?.rule).toBe(
      "DICE-9",
    );
    expect(checkDiceExpression({ count: 1, sides: 100, bonus: 0 }, DEFAULT_LIMITS)?.rule).toBe(
      "DICE-9",
    );
  });

  it(rule("LIMIT-4", "주사위 개수는 1 이상 10 이하"), () => {
    expect(checkDiceExpression({ count: 10, sides: 6, bonus: 0 }, DEFAULT_LIMITS)).toBeNull();
    expect(checkDiceExpression({ count: 11, sides: 6, bonus: 0 }, DEFAULT_LIMITS)?.rule).toBe(
      "LIMIT-4",
    );
    expect(checkDiceExpression({ count: 0, sides: 6, bonus: 0 }, DEFAULT_LIMITS)?.rule).toBe(
      "LIMIT-4",
    );
  });

  it(rule("LIMIT-5", "더하는 값은 -5 이상 +10 이하"), () => {
    expect(checkDiceExpression({ count: 1, sides: 6, bonus: 10 }, DEFAULT_LIMITS)).toBeNull();
    expect(checkDiceExpression({ count: 1, sides: 6, bonus: -5 }, DEFAULT_LIMITS)).toBeNull();
    expect(checkDiceExpression({ count: 1, sides: 6, bonus: 11 }, DEFAULT_LIMITS)?.rule).toBe(
      "LIMIT-5",
    );
    expect(checkDiceExpression({ count: 1, sides: 6, bonus: -6 }, DEFAULT_LIMITS)?.rule).toBe(
      "LIMIT-5",
    );
  });

  it("식의 최댓값과 표기", () => {
    expect(maxOfExpression({ count: 2, sides: 6, bonus: 3 })).toBe(15);
    expect(formatDiceExpression({ count: 2, sides: 6, bonus: 3 })).toBe("2d6+3");
    expect(formatDiceExpression({ count: 1, sides: 4, bonus: -1 })).toBe("1d4-1");
    expect(formatDiceExpression({ count: 1, sides: 8, bonus: 0 })).toBe("1d8");
  });

  it(rule("DICE-8", "치명타는 주사위 개수만 두 배로 하고 더하는 값은 그대로 둔다"), () => {
    const normal = rollExpression(createFixedDice([5]), { count: 1, sides: 8, bonus: 2 }, false);
    expect(normal).toEqual({ expression: "1d8+2", dice: [5], bonus: 2, total: 7 });
    const critical = rollExpression(
      createFixedDice([5, 6]),
      { count: 1, sides: 8, bonus: 2 },
      true,
    );
    expect(critical).toEqual({ expression: "2d8+2", dice: [5, 6], bonus: 2, total: 13 });
  });
});
