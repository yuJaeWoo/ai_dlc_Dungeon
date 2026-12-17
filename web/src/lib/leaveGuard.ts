// 떠나기 전에 한 번 묻는 문 (business-logic-model.md 4.10절).
// 플레이 화면이 "턴을 처리하는 중"일 때 물을 글을 걸어 두고, 메뉴가 떠나기 전에 묻는다.

let question: string | null = null;

/** 물을 글을 건다. null이면 묻지 않는다. */
export function setLeaveQuestion(value: string | null): void {
  question = value;
}

/** 떠나도 되는가. 걸린 글이 없으면 묻지 않고 참이다. */
export function mayLeave(ask: (question: string) => boolean): boolean {
  if (question === null) return true;
  const allowed = ask(question);
  if (allowed) question = null;
  return allowed;
}
