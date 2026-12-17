// 서버의 대화 기록을 화면의 항목으로 바꾼다 (domain-entities.md 6.2절).
import type { PublicRoll, TranscriptEntry } from "@aidlc-dungeon/shared";
import type { ChatEntry } from "./types";

/** 지난 턴의 굴림은 연출 없이 결과만 보인다. 변화 줄은 없다 (W-CHANGE-1). */
export function entriesFromTranscript(transcript: TranscriptEntry[]): ChatEntry[] {
  const entries: ChatEntry[] = [];
  for (const entry of transcript) {
    switch (entry.role) {
      case "opening":
        entries.push({ kind: "opening", text: entry.text });
        break;
      case "player":
        entries.push({ kind: "player", turnId: entry.turnId, text: entry.text, delivery: "sent" });
        break;
      case "gm":
        if (entry.rolls.length > 0) {
          entries.push({
            kind: "rolls",
            turnId: entry.turnId,
            rolls: entry.rolls.map((roll) => ({ roll, display: "shown", plan: null })),
          });
        }
        entries.push({
          kind: "gm",
          turnId: entry.turnId,
          text: entry.text,
          status: entry.complete ? "complete" : "interrupted",
        });
        break;
      case "note":
        entries.push({ kind: "note", text: entry.text });
        break;
    }
  }
  return entries;
}

/** 굴림이 있었던 가장 최근 턴의 굴림 (W-ROLL-1) */
export function latestRollsOf(transcript: TranscriptEntry[]): PublicRoll[] {
  for (let index = transcript.length - 1; index >= 0; index -= 1) {
    const entry = transcript[index];
    if (entry?.role === "gm" && entry.rolls.length > 0) return entry.rolls;
  }
  return [];
}

/** 서버가 아는 턴의 수 */
export function turnCountOf(transcript: TranscriptEntry[]): number {
  return transcript.filter((entry) => entry.role === "player").length;
}

export function hasTurn(transcript: TranscriptEntry[], turnId: string): boolean {
  return transcript.some((entry) => entry.role === "player" && entry.turnId === turnId);
}
