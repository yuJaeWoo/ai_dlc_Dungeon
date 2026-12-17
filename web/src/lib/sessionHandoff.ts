// 모험 시작의 응답을 플레이 화면에 넘긴다 (W-ADV-4). 한 번 꺼내면 사라진다.
// 화면 사이에서만 잠깐 들고 있고, 브라우저의 저장소에 두지 않는다.
import type { SessionDetail } from "@aidlc-dungeon/shared";

let held: SessionDetail | null = null;

export function putSessionHandoff(detail: SessionDetail): void {
  held = detail;
}

export function takeSessionHandoff(sessionId: string): SessionDetail | null {
  const detail = held !== null && held.summary.id === sessionId ? held : null;
  held = null;
  return detail;
}

// 키 설정에 다녀오는 동안, 끊긴 서술을 자동으로 다시 받지 않게 잡아 둔다 (W-FAIL-5, W-RESUME-3).
let autoResumeHold: string | null = null;

export function holdAutoResume(sessionId: string): void {
  autoResumeHold = sessionId;
}

/** 잡아 둔 것이 이 세션이면 참. 한 번 꺼내면 사라진다. */
export function takeAutoResumeHold(sessionId: string): boolean {
  const held = autoResumeHold === sessionId;
  autoResumeHold = null;
  return held;
}
