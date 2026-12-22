// 플레이 화면의 상태, 사건, 명령 (domain-entities.md 6~7장, WP-1).
import type {
  PlayerVisibleState,
  PublicRoll,
  SessionDetail,
  SessionSummary,
  SpellChoiceOffer,
  TurnEvent,
  TurnFailureReason,
} from "@aidlc-dungeon/shared";
import type { RollDisplay } from "@/features/sheet/RollCard";
import type { UiError } from "@/lib/ui-error";
import type { RollPlan } from "../dice/rollPlan";

export interface RollCardState {
  roll: PublicRoll;
  display: RollDisplay;
  /** 연출할 굴림이면 그 계획. 연출하지 않으면 null */
  plan: RollPlan | null;
}

export type ChatEntry =
  | { kind: "opening"; text: string }
  | { kind: "player"; turnId: string | null; text: string; delivery: "sending" | "sent" | "failed" }
  | { kind: "rolls"; turnId: string; rolls: RollCardState[] }
  | { kind: "changes"; turnId: string; lines: string[] }
  | { kind: "gm"; turnId: string; text: string; status: "streaming" | "complete" | "interrupted" }
  | { kind: "note"; text: string };

export type TurnPhase =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "adjudicating"; retrying: boolean }
  | { kind: "rolling" }
  | { kind: "narrating" }
  | { kind: "failed"; reason: TurnFailureReason }
  /** 서술 다시 받기. resuming이면 받는 중이다. note는 스트림 전에 거절된 까닭 */
  | {
      kind: "interrupted";
      reason: TurnFailureReason | null;
      resuming: boolean;
      note: string | null;
    }
  | { kind: "needs_key"; reason: TurnFailureReason; then: "resend" | "resume" }
  | { kind: "reconnecting"; attempt: number }
  | { kind: "disconnected" }
  | { kind: "ended" };

/** 지금 읽고 있는 스트림 */
export interface ActiveRun {
  kind: "action" | "resume";
  turnId: string | null;
  /** 보낸 글 (action만) */
  text: string | null;
  /** turn_completed나 turn_failed를 받았다 (붙잡아 둔 것 포함) */
  terminal: boolean;
  /** 서버에 결과가 확정됐다: state_updated나 서술 단계를 봤다 */
  committed: boolean;
  /** 첫 이벤트를 받았다 */
  started: boolean;
}

export interface RevealQueue {
  /** 이 턴에서 연출에 쓴 시간 (ms). 상한을 넘기지 않는다 (W-ROLL-4) */
  spentMs: number;
  /** 연출이 끝나기를 기다리는 이벤트. 받은 차례 그대로 */
  held: TurnEvent[];
}

export type DiceStatus = "off" | "loading" | "ready" | "unavailable";

export interface SpellDialogState {
  /** loading은 후보를 받으려고 세션을 다시 받는 중 */
  status: "closed" | "loading" | "open" | "submitting";
  offer: SpellChoiceOffer | null;
  error: UiError | null;
}

export interface PlayState {
  sessionId: string;
  summary: SessionSummary;
  entries: ChatEntry[];
  /** 패널이 그리는 상태. 연출이 끝난 뒤에 바뀐다 */
  state: PlayerVisibleState;
  highlights: string[];
  /** 강조를 지울 때 맞춰 보는 번호. 새 강조가 생기면 는다 */
  highlightToken: number;
  latestRolls: PublicRoll[];
  phase: TurnPhase;
  pendingTurnId: string | null;
  /** 그 턴에 대해 자동으로 다시 받기를 이미 불렀다 (W-RESUME-2) */
  autoResumed: string | null;
  spellChoiceAvailable: boolean;
  spellDialog: SpellDialogState;
  draft: string;
  inputNotice: string | null;
  showSuggestions: boolean;
  reveal: RevealQueue;
  dice: DiceStatus;
  visible: boolean;
  /** 좁은 화면인가. 연출 여부의 조건에 쓴다 (WP-13) */
  narrow: boolean;
  narrowTab: "chat" | "sheet";
  chatUnread: boolean;
  /** 턴마다 느는 번호. 지난 스트림에서 늦게 온 사건을 버린다 */
  runId: number;
  run: ActiveRun | null;
  /** 스트림이 끊겼을 때 보내던 글. 다시 받은 세션에 그 턴이 없으면 "보내지 못함"으로 되돌린다 */
  lost: { text: string; turnId: string | null; knownTurns: number } | null;
}

/** 세션을 받는 까닭 */
export type LoadReason = "open" | "refresh" | "reconcile" | "spell_offer";

export type PlayEvent =
  | { type: "session_loaded"; detail: SessionDetail; reason: LoadReason; allowAutoResume?: boolean }
  | { type: "session_load_failed"; error: UiError; reason: LoadReason; attempt: number }
  | { type: "draft_changed"; text: string }
  | { type: "suggestion_picked"; text: string }
  | { type: "submit" }
  | { type: "resend" }
  | { type: "edit_failed" }
  | { type: "resume_requested" }
  | { type: "reconnect_requested" }
  | { type: "stream_rejected"; runId: number; error: UiError }
  | { type: "turn_event"; runId: number; event: TurnEvent }
  | { type: "stream_ended"; runId: number }
  | { type: "roll_finished"; runId: number }
  | { type: "skip_rolls" }
  | { type: "dice_status"; status: DiceStatus }
  | { type: "visibility"; visible: boolean }
  | { type: "layout"; narrow: boolean }
  | { type: "tab_selected"; tab: "chat" | "sheet" }
  | { type: "highlights_expired"; token: number }
  | { type: "spell_choice_requested" }
  | { type: "spell_choice_closed" }
  | { type: "spells_submitted"; spellIds: string[] }
  | { type: "spells_failed"; error: UiError };

export type Command =
  | { type: "submitAction"; runId: number; text: string }
  | { type: "resumeNarration"; runId: number; turnId: string }
  | { type: "reloadSession"; delayMs: number; reason: LoadReason; attempt: number }
  | { type: "startRoll"; runId: number; plan: RollPlan }
  | { type: "skipRolls" }
  | { type: "chooseSpells"; spellIds: string[] }
  | { type: "announce"; text: string; urgency: "polite" | "assertive" }
  | { type: "clearHighlights"; delayMs: number; token: number }
  | { type: "focusInput" }
  /** 세션이 끝났다. 받아 둔 목록이 낡았다 (WP-7) */
  | { type: "sessionChanged" };

export interface Step {
  state: PlayState;
  commands: Command[];
}
