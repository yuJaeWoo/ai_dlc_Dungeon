import type { NarrationBrief, TurnRecord } from "../../src/gm/turn-record.js";

export function sampleBrief(overrides: Partial<NarrationBrief> = {}): NarrationBrief {
  return {
    kind: "allowed",
    playerText: "문을 살핀다",
    hint: "문은 낡았지만 자물쇠는 새것이다.",
    condition: null,
    revised: false,
    rolls: [],
    effects: [],
    characterDown: false,
    ending: null,
    leveledUp: null,
    ...overrides,
  };
}

export function sampleRecord(overrides: Partial<TurnRecord> = {}): TurnRecord {
  return {
    ruling: { kind: "allowed", rationale: "살피는 데는 위험이 없다.", operations: [], checks: [] },
    publicRolls: [],
    brief: sampleBrief(),
    adjudicatorLine: "허용. 굴림 없음. 변화 없음.",
    narratorLine: "허용.",
    ...overrides,
  };
}
