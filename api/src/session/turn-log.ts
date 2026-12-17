// 턴마다 한 줄인 요약 로그 (AP-22). 플레이어의 글, GM의 글, 판정의 내용은 담지 않는다.

import type { TurnFailureReason } from "@aidlc-dungeon/shared";

import type { LlmUsage } from "../llm/llm-client.js";

interface UsageLine {
  model: string;
  in: number;
  out: number;
  cacheRead: number;
  cacheWrite: number;
}

export interface TurnLog {
  event: "turn" | "narration_resume";
  userId: string;
  sessionId: string;
  turnId: string | null;
  seq: number | null;
  outcome: "completed" | "failed" | "cancelled";
  failure: TurnFailureReason | null;
  retried: boolean;
  /** 확정이 끝났는가. 실패했을 때 무엇이 남았는지를 가른다 */
  committed: boolean;
  stagesMs: { adjudicate: number; resolve: number; commit: number; narrate: number };
  adjudicator: UsageLine | null;
  narrator: UsageLine | null;
  scenesRevealed: number;
  sessionCompleted: boolean;
}

export function newTurnLog(event: TurnLog["event"], userId: string, sessionId: string): TurnLog {
  return {
    event,
    userId,
    sessionId,
    turnId: null,
    seq: null,
    outcome: "failed",
    failure: null,
    retried: false,
    committed: false,
    stagesMs: { adjudicate: 0, resolve: 0, commit: 0, narrate: 0 },
    adjudicator: null,
    narrator: null,
    scenesRevealed: 0,
    sessionCompleted: false,
  };
}

/** 같은 역할의 호출이 여러 번이면 더한다 (재요청). */
export function addUsage(current: UsageLine | null, usage: LlmUsage | null): UsageLine | null {
  if (usage === null) return current;
  return {
    model: usage.model,
    in: (current?.in ?? 0) + usage.inputTokens,
    out: (current?.out ?? 0) + usage.outputTokens,
    cacheRead: (current?.cacheRead ?? 0) + usage.cacheReadTokens,
    cacheWrite: (current?.cacheWrite ?? 0) + usage.cacheWriteTokens,
  };
}
