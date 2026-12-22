// 턴 처리 중 서버가 흘려보내는 이벤트.
import type { PlayerVisibleState, PublicRoll } from "./visible.js";

export type SessionStatus = "active" | "completed";
export type TurnFailureReason =
  | "key_missing"
  | "key_invalid"
  | "key_limit"
  | "gm_unavailable"
  /** GM이 응답을 거절했다 */
  | "gm_declined"
  /** 판정이 두 번 모두 검증을 통과하지 못했다 */
  | "ruling_rejected"
  | "internal";
export type RetryKind = "resend_action" | "resume_narration" | "fix_key";

/** 턴이 지금 어느 단계에 있는가. 화면이 "판정 중", "서술 중"을 보여 주는 데 쓴다. */
export type TurnStage = "adjudicating" | "retrying" | "narrating";

export type TurnEvent =
  | { type: "turn_started"; turnId: string }
  | { type: "stage"; stage: TurnStage }
  | { type: "roll"; roll: PublicRoll }
  | { type: "narration_delta"; text: string }
  | { type: "state_updated"; state: PlayerVisibleState }
  | { type: "turn_completed"; turnId: string; sessionStatus: SessionStatus }
  | { type: "turn_failed"; reason: TurnFailureReason; retry: RetryKind };
