// 안전 상한 (business-rules.md 6장, NFR 설계 패턴 6).
//
// 기본값, 시나리오가 조정할 수 있는 항목, 누구도 넘을 수 없는 절대 한계를 한곳에 둔다.
import { fail, ok, violation, type Result, type Violation } from "./result.js";

export interface Limits {
  /** LIMIT-1 */
  readonly maxOperations: number;
  /** LIMIT-2 */
  readonly maxChecks: number;
  /** LIMIT-3 */
  readonly maxBranchOperations: number;
  /** LIMIT-4 */
  readonly maxDiceCount: number;
  /** LIMIT-5 */
  readonly minDiceBonus: number;
  readonly maxDiceBonus: number;
  /** LIMIT-6 */
  readonly maxAmount: number;
  /** LIMIT-7 */
  readonly maxEventLength: number;
  readonly maxEventsPerRuling: number;
  /** LIMIT-8 */
  readonly maxAddItemCount: number;
  readonly maxAddItemQuantity: number;
  /** LIMIT-9 */
  readonly maxAdhocWeaponDamage: number;
  /** LIMIT-10 */
  readonly minAdhocArmorAc: number;
  readonly maxAdhocArmorAc: number;
  /** LIMIT-11 */
  readonly minAdhocShieldBonus: number;
  readonly maxAdhocShieldBonus: number;
  /** LIMIT-12 */
  readonly minNpcBonus: number;
  readonly maxNpcBonus: number;
}

export const DEFAULT_LIMITS: Limits = Object.freeze({
  maxOperations: 6,
  maxChecks: 4,
  maxBranchOperations: 4,
  maxDiceCount: 10,
  minDiceBonus: -5,
  maxDiceBonus: 10,
  maxAmount: 60,
  maxEventLength: 200,
  maxEventsPerRuling: 2,
  maxAddItemCount: 3,
  maxAddItemQuantity: 100,
  maxAdhocWeaponDamage: 24,
  minAdhocArmorAc: 10,
  maxAdhocArmorAc: 18,
  minAdhocShieldBonus: 1,
  maxAdhocShieldBonus: 2,
  minNpcBonus: -5,
  maxNpcBonus: 12,
});

/** 시나리오가 조정할 수 있는 항목. 나머지는 조정할 수 없다. */
export const ADJUSTABLE_LIMITS = [
  "maxOperations",
  "maxChecks",
  "maxBranchOperations",
  "maxAmount",
  "maxAddItemCount",
  "maxAddItemQuantity",
  "maxAdhocWeaponDamage",
  "maxNpcBonus",
] as const;

export type AdjustableLimit = (typeof ADJUSTABLE_LIMITS)[number];
export type LimitOverrides = Partial<Record<AdjustableLimit, number>>;

/** 절대 한계. 어떤 시나리오도 이 값을 넘는 조정을 할 수 없다. */
export const HARD_LIMITS: Readonly<Record<AdjustableLimit, number>> = Object.freeze({
  maxOperations: 12,
  maxChecks: 8,
  maxBranchOperations: 8,
  maxAmount: 200,
  maxAddItemCount: 6,
  maxAddItemQuantity: 1000,
  maxAdhocWeaponDamage: 40,
  maxNpcBonus: 20,
});

/** 조정값의 최솟값. 상한을 0으로 만들어 게임을 막는 조정을 받지 않는다. */
const MIN_OVERRIDE = 1;

/** 글 필드의 길이 상한. 조정할 수 없다 (LIMIT-14, ITEM-1). */
export const TEXT_LIMITS = Object.freeze({
  label: 40,
  rationale: 1000,
  condition: 300,
  itemName: 30,
  itemDescription: 200,
});

/** 기본값에 시나리오의 조정을 합친다. 절대 한계를 벗어나면 거부한다. */
export function mergeLimits(
  overrides: LimitOverrides | undefined,
  path = "limits",
): Result<Limits, Violation> {
  if (overrides === undefined) return ok(DEFAULT_LIMITS);
  const errors: Violation[] = [];
  const merged: Record<string, number> = { ...DEFAULT_LIMITS };
  for (const key of ADJUSTABLE_LIMITS) {
    const value = overrides[key];
    if (value === undefined) continue;
    const hard = HARD_LIMITS[key];
    if (!Number.isInteger(value) || value < MIN_OVERRIDE || value > hard) {
      errors.push(
        violation(
          "limit_exceeded",
          null,
          `${path}.${key}`,
          `조정값은 ${MIN_OVERRIDE} 이상 ${hard} 이하의 정수여야 한다 (받은 값: ${value}).`,
        ),
      );
      continue;
    }
    merged[key] = value;
  }
  if (errors.length > 0) return fail(errors);
  return ok(Object.freeze(merged) as unknown as Limits);
}
