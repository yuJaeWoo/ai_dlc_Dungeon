// 굴림 하나를 "어떤 주사위 몇 개를, 어느 눈에서 멈추게, 몇 밀리초 동안"으로 바꾼다 (WP-8).
// 순수한 함수다. 그리기와 시계를 모른다.
import type { DieSides, PublicRoll } from "@aidlc-dungeon/shared";
import { rollTitle } from "@/features/sheet/rollText";
import { SETTINGS } from "@/lib/settings";

export type DieShape = "d4" | "d6" | "d8" | "d10" | "d12" | "d20";

export interface PlannedDie {
  shape: DieShape;
  /** 멈출 눈. 서버가 준 값이다 */
  face: number;
  /** 유리함·불리함에서 쓰지 않은 주사위. 멈춘 뒤 흐려진다 */
  dimmed: boolean;
}

export interface RollPlan {
  dice: PlannedDie[];
  durationMs: number;
  /** 굴림판 위에 적는 글. 누가 무엇을 굴렸는가 */
  caption: string;
}

const SHAPES: Record<DieSides, DieShape> = {
  4: "d4",
  6: "d6",
  8: "d8",
  10: "d10",
  12: "d12",
  20: "d20",
};
const SIDES: Record<DieShape, number> = { d4: 4, d6: 6, d8: 8, d10: 10, d12: 12, d20: 20 };

/** 한 번에 굴림판에 올리는 주사위의 수. 넘으면 연출하지 않는다 */
export const MAX_DICE = 8;

/**
 * 굴림의 계획. 연출할 수 없으면 null이다:
 * 면 수를 모르는 굴림(예전에 저장된 것), 눈이 모양에 맞지 않는 굴림, 주사위가 너무 많은 굴림.
 */
export function planRoll(roll: PublicRoll): RollPlan | null {
  const shape: DieShape | null =
    roll.kind === "test" ? "d20" : roll.sides === undefined ? null : SHAPES[roll.sides];
  if (shape === null) return null;
  if (roll.dice.length === 0 || roll.dice.length > MAX_DICE) return null;
  if (!roll.dice.every((face) => Number.isInteger(face) && face >= 1 && face <= SIDES[shape])) {
    return null;
  }
  // 유리함·불리함이면 쓴 주사위 하나만 또렷하게 둔다. 같은 눈이 둘이면 앞의 것이다
  const keptIndex =
    roll.kind === "test" && roll.mode !== "normal" ? roll.dice.indexOf(roll.kept) : -1;
  return {
    dice: roll.dice.map((face, index) => ({
      shape,
      face,
      dimmed: keptIndex !== -1 && index !== keptIndex,
    })),
    durationMs: roll.kind === "test" ? SETTINGS.testRollMs : SETTINGS.amountRollMs,
    caption: rollTitle(roll),
  };
}

/** 이 턴에서 이미 쓴 시간에 이 굴림을 더해도 상한을 넘지 않는가 (W-ROLL-4) */
export function fitsBudget(spentMs: number, plan: RollPlan): boolean {
  return spentMs + plan.durationMs <= SETTINGS.revealCapMs;
}
