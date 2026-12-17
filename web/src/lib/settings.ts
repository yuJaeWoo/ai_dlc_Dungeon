// 값의 한곳 (WP-5, WP-6, WP-9). 시간은 밀리초다.

export const SETTINGS = {
  /** 보통의 요청을 끊는 시간 (WEB-NFR-57) */
  requestTimeoutMs: 20_000,
  /** 세션 시작과 키 등록은 LLM을 기다린다 */
  longRequestTimeoutMs: 120_000,
  /** 스트림에 이만큼 아무것도 오지 않으면 끊긴 것으로 본다. 서버의 ping은 15초마다 온다 (WEB-NFR-56) */
  streamStallMs: 30_000,
  /** 끊긴 스트림 뒤에 세션을 다시 받기까지 기다리는 시간. 차례대로 쓴다 (WP-6) */
  reloadDelaysMs: [1000, 1000, 2000, 4000],
  /** 굴림 연출의 길이 (W-ROLL-2) */
  testRollMs: 1500,
  amountRollMs: 1000,
  /** 한 턴의 연출의 상한 (W-ROLL-4) */
  revealCapMs: 6000,
  /** 값이 바뀐 자리를 강조하는 시간 (W-STATE-3) */
  highlightMs: 2000,
  /** 행동의 글자 수 (W-PLAY-2) */
  actionMaxLength: 500,
  /** 좁은 화면과 넓은 화면의 경계 (WP-12) */
  wideMinWidthPx: 1024,
} as const;
