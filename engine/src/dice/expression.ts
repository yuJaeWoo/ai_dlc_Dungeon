// 주사위 식의 해석과 굴림 (DICE-9, LIMIT-4, LIMIT-5).
import type { Limits } from "../limits.js";
import type { RuleId } from "../rules.js";
import type { Dice } from "./dice.js";

export interface DiceExpression {
  readonly count: number;
  readonly sides: number;
  readonly bonus: number;
}

export const ALLOWED_SIDES: readonly number[] = [4, 6, 8, 10, 12, 20];

const PATTERN = /^(\d{1,3})d(\d{1,3})(?:([+-])(\d{1,3}))?$/;

/** "NdS", "NdS+K", "NdS-K"를 해석한다. 형식이 틀리면 null. */
export function parseDiceExpression(text: string): DiceExpression | null {
  const match = PATTERN.exec(text);
  if (match === null) return null;
  const count = Number(match[1]);
  const sides = Number(match[2]);
  const magnitude = match[4] === undefined ? 0 : Number(match[4]);
  const bonus = match[3] === "-" ? -magnitude : magnitude;
  return { count, sides, bonus };
}

export function formatDiceExpression(expr: DiceExpression): string {
  const base = `${expr.count}d${expr.sides}`;
  if (expr.bonus === 0) return base;
  return expr.bonus > 0 ? `${base}+${expr.bonus}` : `${base}${expr.bonus}`;
}

export interface ExpressionProblem {
  readonly rule: RuleId;
  readonly message: string;
}

/** 식이 허용 범위 안인지 본다. 문제가 없으면 null. */
export function checkDiceExpression(
  expr: DiceExpression,
  limits: Limits,
): ExpressionProblem | null {
  if (!ALLOWED_SIDES.includes(expr.sides)) {
    return {
      rule: "DICE-9",
      message: `주사위의 면 수는 ${ALLOWED_SIDES.join(", ")} 가운데 하나여야 한다 (받은 값: d${expr.sides}).`,
    };
  }
  if (expr.count < 1 || expr.count > limits.maxDiceCount) {
    return {
      rule: "LIMIT-4",
      message: `주사위 개수는 1 이상 ${limits.maxDiceCount} 이하여야 한다 (받은 값: ${expr.count}).`,
    };
  }
  if (expr.bonus < limits.minDiceBonus || expr.bonus > limits.maxDiceBonus) {
    return {
      rule: "LIMIT-5",
      message: `더하는 값은 ${limits.minDiceBonus} 이상 ${limits.maxDiceBonus} 이하여야 한다 (받은 값: ${expr.bonus}).`,
    };
  }
  return null;
}

/** 식이 낼 수 있는 가장 큰 값. */
export function maxOfExpression(expr: DiceExpression): number {
  return expr.count * expr.sides + expr.bonus;
}

export interface ExpressionRoll {
  /** 실제로 굴린 식. 치명타면 주사위 수가 두 배다 */
  readonly expression: string;
  readonly dice: number[];
  readonly bonus: number;
  readonly total: number;
}

/** 식을 굴린다. critical이면 주사위 개수만 두 배로 한다 (DICE-8). */
export function rollExpression(
  dice: Dice,
  expr: DiceExpression,
  critical: boolean,
): ExpressionRoll {
  const actual: DiceExpression = critical ? { ...expr, count: expr.count * 2 } : expr;
  const rolled: number[] = [];
  for (let i = 0; i < actual.count; i += 1) {
    rolled.push(dice.roll(actual.sides));
  }
  const sum = rolled.reduce((acc, value) => acc + value, 0);
  return {
    expression: formatDiceExpression(actual),
    dice: rolled,
    bonus: actual.bonus,
    total: sum + actual.bonus,
  };
}
