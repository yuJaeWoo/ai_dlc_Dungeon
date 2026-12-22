// 가짜 판정자가 낼 출력을 짧게 쓰기 위한 도우미.

import type { Ruling } from "@aidlc-dungeon/engine";

type Operation = Ruling["operations"][number];
type Check = Ruling["checks"][number];

export function output(
  ruling: Partial<Ruling> = {},
  narrationHint = "그렇게 된다.",
): { value: unknown } {
  return {
    value: {
      ruling: { kind: "allowed", rationale: "그럴 만하다.", operations: [], checks: [], ...ruling },
      narrationHint,
    },
  };
}

export function ops(...operations: Operation[]): { value: unknown } {
  return output({ operations });
}

export function checks(...list: Check[]): { value: unknown } {
  return output({ checks: list });
}

/** 엔진이 거절하는 판정: 시나리오에 없는 NPC */
export const INVALID = ops({ op: "meet_npc", npcId: "dragon" });
