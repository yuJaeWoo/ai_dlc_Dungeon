// 플레이 화면의 상태를 바꾸는 한 곳 (WP-1). 순수하다: 시계, 통신, 난수, 그림을 모른다.
// 사건 하나와 지금의 상태를 받아 다음 상태와 "밖에서 할 일"의 목록을 낸다.
import type {
  PublicRoll,
  SessionDetail,
  TurnEvent,
  TurnFailureReason,
} from "@aidlc-dungeon/shared";
import { rollSentence } from "@/features/sheet/rollText";
import { SETTINGS } from "@/lib/settings";
import { FAILURE_REASON_TEXT, STAGE_TEXT } from "@/lib/text";
import { errorText, type UiError } from "@/lib/ui-error";
import { fitsBudget, planRoll } from "../dice/rollPlan";
import { changeLines, spokenChanges } from "./changeLines";
import { entriesFromTranscript, hasTurn, latestRollsOf, turnCountOf } from "./transcript";
import type {
  ChatEntry,
  Command,
  DiceStatus,
  LoadReason,
  PlayEvent,
  PlayState,
  RollCardState,
  Step,
  TurnPhase,
} from "./types";

/** 화면의 조건. 세션을 처음 열 때 넣어 준다 */
export interface PlayEnvironment {
  dice: DiceStatus;
  visible: boolean;
  narrow: boolean;
  /** 끊긴 서술을 자동으로 한 번 다시 받는가. 키 설정에서 돌아왔으면 거짓이다 (W-RESUME-3) */
  allowAutoResume: boolean;
}

const none = (state: PlayState): Step => ({ state, commands: [] });
const say = (text: string, urgency: "polite" | "assertive" = "polite"): Command => ({
  type: "announce",
  text,
  urgency,
});

// ---------------------------------------------------------------------------
// 읽기 전용의 판단
// ---------------------------------------------------------------------------

/** 행동을 보낼 수 있는 단계인가 (W-PLAY-1) */
export function canAct(phase: TurnPhase): boolean {
  return (
    phase.kind === "idle" ||
    phase.kind === "failed" ||
    (phase.kind === "needs_key" && phase.then === "resend")
  );
}

/** 다듬은 글이 보낼 수 있는 길이인가 (W-PLAY-2) */
export function validAction(text: string): boolean {
  const length = text.trim().length;
  return length >= 1 && length <= SETTINGS.actionMaxLength;
}

export function canSubmit(state: PlayState): boolean {
  return state.summary.status === "active" && canAct(state.phase) && validAction(state.draft);
}

/** 서버가 턴을 처리하는 중인가. 떠나기 전에 묻는 데 쓴다 (W-PLAY-10) */
export function isTurnBusy(state: PlayState): boolean {
  const kind = state.phase.kind;
  return (
    kind === "submitting" ||
    kind === "adjudicating" ||
    kind === "rolling" ||
    kind === "narrating" ||
    (state.phase.kind === "interrupted" && state.phase.resuming)
  );
}

/** 입력창이 막힌 까닭. 열려 있으면 null (W-PLAY-4, W-RESUME-1) */
export function inputBlockedReason(state: PlayState): string | null {
  if (canAct(state.phase)) return null;
  switch (state.phase.kind) {
    case "interrupted":
      return "서술을 마저 받은 뒤에 다음 행동을 보낼 수 있습니다.";
    case "needs_key":
      return "API 키를 고친 뒤에 서술을 이어 받을 수 있습니다.";
    case "reconnecting":
    case "disconnected":
      return "연결이 돌아오면 다음 행동을 보낼 수 있습니다.";
    case "ended":
      return "모험이 끝났습니다.";
    default:
      return "GM이 답하고 있습니다.";
  }
}

/** 대화 기록 끝에 보이는 단계의 글. 없으면 null (W-PLAY-4) */
export function stageText(state: PlayState): string | null {
  const phase = state.phase;
  switch (phase.kind) {
    case "submitting":
      return STAGE_TEXT.submitting;
    case "adjudicating":
      return phase.retrying ? STAGE_TEXT.retrying : STAGE_TEXT.adjudicating;
    case "narrating": {
      // 첫 글이 오면 치운다
      const last = state.entries.at(-1);
      return last?.kind === "gm" && last.status === "streaming" && last.text !== ""
        ? null
        : STAGE_TEXT.narrating;
    }
    case "interrupted":
      return phase.resuming ? STAGE_TEXT.resuming : null;
    case "reconnecting":
      return STAGE_TEXT.reconnecting;
    default:
      return null;
  }
}

/** 주문 고르기의 띠를 누를 수 있는가 (W-PLAY-13) */
export function canChooseSpells(state: PlayState): boolean {
  return state.spellChoiceAvailable && canAct(state.phase) && state.summary.status === "active";
}

function currentCards(state: PlayState): RollCardState[] {
  const turnId = state.run?.turnId;
  if (turnId === undefined || turnId === null) return [];
  const entry = state.entries.findLast((item) => item.kind === "rolls" && item.turnId === turnId);
  return entry?.kind === "rolls" ? entry.rolls : [];
}

/** 연출이 끝나지 않은 굴림이 있는가 (W-ROLL-3) */
export function revealBusy(state: PlayState): boolean {
  return currentCards(state).some((card) => card.display !== "shown");
}

// ---------------------------------------------------------------------------
// 세션을 받아 상태를 만든다
// ---------------------------------------------------------------------------

type Carry = Pick<
  PlayState,
  | "draft"
  | "inputNotice"
  | "dice"
  | "visible"
  | "narrow"
  | "narrowTab"
  | "chatUnread"
  | "runId"
  | "autoResumed"
  | "highlightToken"
  | "lost"
>;

function build(
  detail: SessionDetail,
  carry: Carry,
  allowAutoResume: boolean,
  reason: LoadReason,
): Step {
  const commands: Command[] = [];
  const completed = detail.summary.status === "completed";
  const pending = detail.pendingTurnId;
  let entries = entriesFromTranscript(detail.transcript);
  let phase: TurnPhase =
    pending !== null
      ? { kind: "interrupted", reason: null, resuming: false, note: null }
      : completed
        ? { kind: "ended" }
        : { kind: "idle" };
  let runId = carry.runId + 1;
  let run: PlayState["run"] = null;
  let autoResumed = carry.autoResumed;

  // 끊긴 스트림 뒤에 받은 것이면, 보내던 글이 서버에 닿았는지 본다 (WP-6)
  const lost = reason === "reconcile" ? carry.lost : null;
  let lostTurnMissing = false;
  if (lost !== null) {
    const arrived =
      lost.turnId !== null
        ? hasTurn(detail.transcript, lost.turnId)
        : turnCountOf(detail.transcript) > lost.knownTurns;
    if (!arrived && !completed && pending === null) {
      lostTurnMissing = true;
      entries = [...entries, { kind: "player", turnId: null, text: lost.text, delivery: "failed" }];
      phase = { kind: "failed", reason: "gm_unavailable" };
      commands.push(say(FAILURE_REASON_TEXT.gm_unavailable, "assertive"));
    }
  }

  // 끊긴 서술은 자동으로 한 번만 다시 받는다 (W-RESUME-2, W-RESUME-6)
  if (pending !== null && allowAutoResume && autoResumed !== pending) {
    autoResumed = pending;
    phase = { kind: "interrupted", reason: null, resuming: true, note: null };
    runId += 1;
    run = {
      kind: "resume",
      turnId: pending,
      text: null,
      terminal: false,
      committed: true,
      started: false,
    };
    commands.push({ type: "resumeNarration", runId, turnId: pending });
  }

  const offer = reason === "spell_offer" ? detail.spellChoice : null;
  const state: PlayState = {
    sessionId: detail.summary.id,
    summary: detail.summary,
    entries,
    state: detail.state,
    highlights: [],
    highlightToken: carry.highlightToken + 1,
    latestRolls: latestRollsOf(detail.transcript),
    phase,
    pendingTurnId: pending,
    autoResumed,
    spellChoiceAvailable:
      !completed && (detail.spellChoice !== null || detail.state.character.pendingSpellPicks > 0),
    spellDialog:
      offer === null
        ? { status: "closed", offer: null, error: null }
        : { status: "open", offer, error: null },
    draft: carry.draft,
    inputNotice: carry.inputNotice,
    showSuggestions:
      !completed && pending === null && !lostTurnMissing && turnCountOf(detail.transcript) === 0,
    reveal: { spentMs: 0, held: [] },
    dice: carry.dice,
    visible: carry.visible,
    narrow: carry.narrow,
    narrowTab: carry.narrowTab,
    chatUnread: carry.chatUnread,
    runId,
    run,
    lost: null,
  };
  return { state, commands };
}

/** 세션을 처음 열 때 (business-logic-model.md 4.1절) */
export function openSession(detail: SessionDetail, environment: PlayEnvironment): Step {
  return build(
    detail,
    {
      draft: "",
      inputNotice: null,
      dice: environment.dice,
      visible: environment.visible,
      narrow: environment.narrow,
      narrowTab: "chat",
      chatUnread: false,
      runId: 0,
      autoResumed: null,
      highlightToken: 0,
      lost: null,
    },
    environment.allowAutoResume,
    "open",
  );
}

/** 세션을 다시 받아 서버의 것으로 덮는다. 굴림을 연출하지 않고 변화 줄을 만들지 않는다 (W-BOUND-5, W-CHANGE-4). */
function reload(state: PlayState, detail: SessionDetail, reason: LoadReason): Step {
  const next = build(detail, state, true, reason);
  const commands = [...next.commands];
  // 다시 받기 전에 연출이 남아 있었으면 굴림판을 내린다
  if (revealBusy(state)) commands.unshift({ type: "skipRolls" });
  if (next.state.phase.kind === "ended" && state.summary.endingTitle === null) {
    const title = detail.summary.endingTitle;
    commands.push(say(title === null ? "모험이 끝났습니다." : `모험이 끝났습니다. 결말: ${title}`));
  }
  return { state: markUnread(next.state, state.phase.kind !== next.state.phase.kind), commands };
}

// ---------------------------------------------------------------------------
// 작은 도구들
// ---------------------------------------------------------------------------

/** 캐릭터 탭을 보는 동안 대화에 새 것이 왔다 (WP-13) */
function markUnread(state: PlayState, changed = true): PlayState {
  return changed && state.narrow && state.narrowTab === "sheet"
    ? { ...state, chatUnread: true }
    : state;
}

function mapEntries(state: PlayState, change: (entry: ChatEntry) => ChatEntry): PlayState {
  return { ...state, entries: state.entries.map(change) };
}

function mapCards(
  state: PlayState,
  turnId: string,
  change: (cards: RollCardState[]) => RollCardState[],
): PlayState {
  return mapEntries(state, (entry) =>
    entry.kind === "rolls" && entry.turnId === turnId
      ? { ...entry, rolls: change(entry.rolls) }
      : entry,
  );
}

/** 보인 굴림을 패널의 "최근 굴림"에 올린다 (W-ROLL-1) */
function syncLatestRolls(state: PlayState): PlayState {
  const shown = currentCards(state)
    .filter((card) => card.display === "shown")
    .map((card) => card.roll);
  return shown.length === 0 ? state : { ...state, latestRolls: shown };
}

function gmText(state: PlayState, turnId: string): string {
  const entry = state.entries.findLast((item) => item.kind === "gm" && item.turnId === turnId);
  return entry?.kind === "gm" ? entry.text : "";
}

/** 그 턴의 GM 항목을 고친다. 없으면 끝에 만든다. */
function upsertGm(
  state: PlayState,
  turnId: string,
  change: (entry: Extract<ChatEntry, { kind: "gm" }>) => Extract<ChatEntry, { kind: "gm" }>,
): PlayState {
  const index = state.entries.findLastIndex((item) => item.kind === "gm" && item.turnId === turnId);
  if (index === -1) {
    const created = change({ kind: "gm", turnId, text: "", status: "streaming" });
    return { ...state, entries: [...state.entries, created] };
  }
  return mapEntries(state, (entry) =>
    entry === state.entries[index] && entry.kind === "gm" ? change(entry) : entry,
  );
}

const withoutFailed = (entries: ChatEntry[]): ChatEntry[] =>
  entries.filter((entry) => !(entry.kind === "player" && entry.delivery === "failed"));

const failedText = (state: PlayState): string | null => {
  const entry = state.entries.find((item) => item.kind === "player" && item.delivery === "failed");
  return entry?.kind === "player" ? entry.text : null;
};

// ---------------------------------------------------------------------------
// 굴림 연출의 줄 (domain-entities.md 7장)
// ---------------------------------------------------------------------------

/** 연출을 하는가. 따로 두는 값이 아니라 굴림을 받은 때의 상태에서 계산한다 (W-ROLL-5, WP-10, WP-13). */
function animates(state: PlayState, roll: PublicRoll): RollCardState["plan"] {
  if (state.dice !== "ready" || !state.visible) return null;
  if (state.narrow && state.narrowTab !== "chat") return null;
  const plan = planRoll(roll);
  return plan !== null && fitsBudget(state.reveal.spentMs, plan) ? plan : null;
}

function onRoll(state: PlayState, roll: PublicRoll): Step {
  const run = state.run;
  // 서술 다시 받기에서는 굴림을 다시 연출하지 않는다 (W-RESUME-4)
  if (run === null || run.kind !== "action" || run.turnId === null) return none(state);
  const turnId = run.turnId;
  const busy = revealBusy(state);
  const plan = animates(state, roll);
  const card: RollCardState = { roll, plan, display: plan !== null || busy ? "waiting" : "shown" };
  const exists = state.entries.some((entry) => entry.kind === "rolls" && entry.turnId === turnId);
  let next: PlayState = exists
    ? mapCards(state, turnId, (cards) => [...cards, card])
    : { ...state, entries: [...state.entries, { kind: "rolls", turnId, rolls: [card] }] };
  if (plan !== null) {
    next = { ...next, reveal: { ...next.reveal, spentMs: next.reveal.spentMs + plan.durationMs } };
  }
  next = markUnread(next);
  if (busy) return none(next);
  if (plan === null) return { state: syncLatestRolls(next), commands: [say(rollSentence(roll))] };
  return advance(next, []);
}

/** 줄의 맨 앞을 굴리기 시작하거나, 연출하지 않는 것은 곧바로 보인다. 줄이 비면 붙잡아 둔 것을 반영한다. */
function advance(state: PlayState, commands: Command[]): Step {
  const run = state.run;
  if (run === null || run.turnId === null) return { state, commands };
  const turnId = run.turnId;
  let next = state;
  for (;;) {
    const cards = currentCards(next);
    if (cards.some((card) => card.display === "rolling")) return { state: next, commands };
    const index = cards.findIndex((card) => card.display === "waiting");
    if (index === -1) break;
    const card = cards[index];
    if (card === undefined) break;
    if (card.plan !== null) {
      next = mapCards(next, turnId, (list) =>
        list.map((item, position) => (position === index ? { ...item, display: "rolling" } : item)),
      );
      commands.push({ type: "startRoll", runId: next.runId, plan: card.plan });
      return { state: { ...next, phase: { kind: "rolling" } }, commands };
    }
    next = mapCards(next, turnId, (list) =>
      list.map((item, position) => (position === index ? { ...item, display: "shown" } : item)),
    );
    commands.push(say(rollSentence(card.roll)));
  }
  next = syncLatestRolls(next);
  return flushHeld(next, commands);
}

/** 붙잡아 둔 이벤트를 받은 차례대로 반영한다 (W-PLAY-5). */
function flushHeld(state: PlayState, commands: Command[]): Step {
  const held = state.reveal.held;
  let next: PlayState = { ...state, reveal: { ...state.reveal, held: [] } };
  if (next.phase.kind === "rolling")
    next = { ...next, phase: { kind: "adjudicating", retrying: false } };
  for (const event of held) {
    const result = applyNow(next, event);
    next = result.state;
    commands.push(...result.commands);
  }
  return { state: next, commands };
}

function finishRolling(state: PlayState): Step {
  const run = state.run;
  if (run === null || run.turnId === null) return none(state);
  const rolling = currentCards(state).find((card) => card.display === "rolling");
  if (rolling === undefined) return none(state);
  const next = mapCards(state, run.turnId, (cards) =>
    cards.map((card) => (card.display === "rolling" ? { ...card, display: "shown" } : card)),
  );
  return advance(syncLatestRolls(next), [say(rollSentence(rolling.roll))]);
}

/** 그 턴의 남은 연출을 건너뛰고 결과를 보여 준다 (W-ROLL-6). */
function skipRolls(state: PlayState): Step {
  const run = state.run;
  if (run === null || run.turnId === null || !revealBusy(state)) return none(state);
  const commands: Command[] = [{ type: "skipRolls" }];
  for (const card of currentCards(state)) {
    if (card.display !== "shown") commands.push(say(rollSentence(card.roll)));
  }
  const next = mapCards(state, run.turnId, (cards) =>
    cards.map((card) => ({ ...card, display: "shown" })),
  );
  return flushHeld(syncLatestRolls(next), commands);
}

// ---------------------------------------------------------------------------
// 턴의 이벤트 (business-logic-model.md 4.2절)
// ---------------------------------------------------------------------------

function onTurnEvent(state: PlayState, runId: number, event: TurnEvent): Step {
  if (runId !== state.runId || state.run === null) return none(state);
  const terminal = event.type === "turn_completed" || event.type === "turn_failed";
  const committed =
    event.type === "state_updated" || (event.type === "stage" && event.stage === "narrating");
  const next: PlayState = {
    ...state,
    run: {
      ...state.run,
      started: true,
      terminal: state.run.terminal || terminal,
      committed: state.run.committed || committed,
    },
  };
  if (event.type === "roll") return onRoll(next, event.roll);
  if (revealBusy(next)) {
    // 연출이 끝나기 전에는 보여 주지 않는다 (W-ROLL-3)
    return none({ ...next, reveal: { ...next.reveal, held: [...next.reveal.held, event] } });
  }
  return applyNow(next, event);
}

function applyNow(state: PlayState, event: TurnEvent): Step {
  const run = state.run;
  if (run === null) return none(state);
  switch (event.type) {
    case "turn_started": {
      const withRun: PlayState = { ...state, run: { ...run, turnId: event.turnId } };
      if (run.kind === "resume") {
        // 끊겼던 글을 지우고 새로 오는 글로 채운다 (W-RESUME-4)
        return none(
          upsertGm(withRun, event.turnId, (entry) => ({ ...entry, text: "", status: "streaming" })),
        );
      }
      const next = mapEntries(withRun, (entry) =>
        entry.kind === "player" && entry.delivery === "sending"
          ? { ...entry, delivery: "sent", turnId: event.turnId }
          : entry,
      );
      return {
        state: { ...next, phase: { kind: "adjudicating", retrying: false } },
        commands: [say(STAGE_TEXT.adjudicating)],
      };
    }
    case "stage": {
      if (event.stage === "narrating") {
        return {
          state: { ...state, phase: { kind: "narrating" } },
          commands: [say(STAGE_TEXT.narrating)],
        };
      }
      return none({
        ...state,
        phase: { kind: "adjudicating", retrying: event.stage === "retrying" },
      });
    }
    case "roll":
      return onRoll(state, event.roll);
    case "state_updated": {
      // 서술 다시 받기에서는 다시 비교하지 않는다 (W-RESUME-4)
      if (run.kind === "resume" || run.turnId === null)
        return none({ ...state, state: event.state });
      const changes = changeLines(state.state, event.state);
      if (changes.lines.length === 0) return none({ ...state, state: event.state });
      const token = state.highlightToken + 1;
      const next: PlayState = {
        ...state,
        state: event.state,
        entries: [...state.entries, { kind: "changes", turnId: run.turnId, lines: changes.lines }],
        highlights: changes.highlights,
        highlightToken: token,
      };
      return {
        state: markUnread(next),
        commands: [
          { type: "clearHighlights", delayMs: SETTINGS.highlightMs, token },
          say(spokenChanges(changes.lines)),
        ],
      };
    }
    case "narration_delta": {
      if (run.turnId === null) return none(state);
      const wasEmpty = gmText(state, run.turnId) === "";
      const next = upsertGm(state, run.turnId, (entry) => ({
        ...entry,
        // 글을 고치거나 다듬지 않는다 (W-PLAY-6)
        text: entry.text + event.text,
        status: "streaming",
      }));
      return none(markUnread({ ...next, phase: { kind: "narrating" } }, wasEmpty));
    }
    case "turn_completed": {
      const turnId = run.turnId ?? event.turnId;
      let next = upsertGm(state, turnId, (entry) => ({ ...entry, status: "complete" }));
      const commands: Command[] = [];
      const narration = gmText(next, turnId);
      if (narration !== "") commands.push(say(narration));
      const completed = event.sessionStatus === "completed";
      next = {
        ...next,
        run: null,
        pendingTurnId: null,
        reveal: { spentMs: 0, held: [] },
        summary: {
          ...next.summary,
          status: event.sessionStatus,
          turnCount: next.summary.turnCount + (run.kind === "action" ? 1 : 0),
        },
        spellChoiceAvailable: !completed && next.state.character.pendingSpellPicks > 0,
        phase: completed ? { kind: "ended" } : { kind: "idle" },
      };
      if (completed) {
        // 결말의 이름은 세션을 다시 받아 얻는다 (business-logic-model.md 4.7절)
        commands.push({ type: "sessionChanged" });
        commands.push({ type: "reloadSession", delayMs: 0, reason: "refresh", attempt: 1 });
      } else {
        commands.push({ type: "focusInput" });
      }
      return { state: markUnread(next), commands };
    }
    case "turn_failed":
      return onTurnFailed(state, event.reason, event.retry);
  }
}

function onTurnFailed(
  state: PlayState,
  reason: TurnFailureReason,
  retry: "resend_action" | "resume_narration" | "fix_key",
): Step {
  const run = state.run;
  if (run === null) return none(state);
  const base: PlayState = { ...state, run: null, reveal: { spentMs: 0, held: [] } };
  const alert = say(FAILURE_REASON_TEXT[reason], "assertive");
  const committed = retry === "resume_narration" || (retry === "fix_key" && run.committed);

  if (!committed) {
    // 서버에는 아무것도 남지 않았다. 글을 "보내지 못함"으로 표시한다 (W-FAIL-2)
    const turnId = run.turnId;
    const entries = base.entries
      .filter(
        (entry) => !((entry.kind === "rolls" || entry.kind === "gm") && entry.turnId === turnId),
      )
      .map((entry): ChatEntry =>
        entry.kind === "player" && (entry.delivery === "sending" || entry.turnId === turnId)
          ? { ...entry, delivery: "failed", turnId: null }
          : entry,
      );
    const phase: TurnPhase =
      retry === "fix_key"
        ? { kind: "needs_key", reason, then: "resend" }
        : { kind: "failed", reason };
    return { state: markUnread({ ...base, entries, phase }), commands: [alert] };
  }

  // 결과는 확정됐고 서술만 모자란다 (business-logic-model.md 4.5절)
  const turnId = run.turnId ?? state.pendingTurnId;
  if (turnId === null)
    return { state: { ...base, phase: { kind: "failed", reason } }, commands: [alert] };
  let next = upsertGm(base, turnId, (entry) => ({ ...entry, status: "interrupted" }));
  next = {
    ...next,
    pendingTurnId: turnId,
    // 서술만 모자랄 뿐 턴은 서버에 남았다
    summary: {
      ...next.summary,
      turnCount: next.summary.turnCount + (run.kind === "action" ? 1 : 0),
    },
  };
  if (retry === "fix_key") {
    // 키 문제면 자동으로 부르지 않는다 (W-RESUME-3)
    return {
      state: markUnread({
        ...next,
        autoResumed: turnId,
        phase: { kind: "needs_key", reason, then: "resume" },
      }),
      commands: [alert],
    };
  }
  if (run.kind === "action" && next.autoResumed !== turnId) {
    // 자동으로 한 번 (W-RESUME-2)
    const runId = next.runId + 1;
    return {
      state: {
        ...next,
        autoResumed: turnId,
        runId,
        run: {
          kind: "resume",
          turnId,
          text: null,
          terminal: false,
          committed: true,
          started: false,
        },
        phase: { kind: "interrupted", reason, resuming: true, note: null },
      },
      commands: [{ type: "resumeNarration", runId, turnId }],
    };
  }
  return {
    state: markUnread({
      ...next,
      phase: { kind: "interrupted", reason, resuming: false, note: null },
    }),
    commands: [alert],
  };
}

// ---------------------------------------------------------------------------
// 스트림 전의 거절과 끊긴 스트림
// ---------------------------------------------------------------------------

const RELOAD_CODES = [
  "turn_in_progress",
  "narration_pending",
  "session_completed",
  "nothing_to_resume",
];
const SILENT_CODES = ["narration_pending", "session_completed", "nothing_to_resume"];

function onRejected(state: PlayState, runId: number, error: UiError): Step {
  const run = state.run;
  if (runId !== state.runId || run === null) return none(state);
  const commands: Command[] = [];
  // 서버의 상태와 어긋났으면 다시 받아 덮는다 (W-BOUND-5)
  if (RELOAD_CODES.includes(error.code)) {
    commands.push({ type: "reloadSession", delayMs: 0, reason: "refresh", attempt: 1 });
  }
  const notice = SILENT_CODES.includes(error.code) ? null : errorText(error);
  if (run.kind === "resume") {
    if (notice !== null) commands.push(say(notice, "assertive"));
    return {
      state: {
        ...state,
        run: null,
        phase: { kind: "interrupted", reason: null, resuming: false, note: notice },
      },
      commands,
    };
  }
  // 보낸 글을 대화 기록에서 빼고 입력창에 되돌려 놓는다 (W-FAIL-1)
  const entries = state.entries.filter(
    (entry) => !(entry.kind === "player" && entry.delivery === "sending"),
  );
  // 까닭은 입력창 위의 안내가 스스로 알린다
  commands.push({ type: "focusInput" });
  return {
    state: {
      ...state,
      entries,
      run: null,
      draft: state.draft === "" ? (run.text ?? "") : state.draft,
      inputNotice: notice,
      phase: { kind: "idle" },
      showSuggestions:
        state.summary.turnCount === 0 && !entries.some((entry) => entry.kind === "player"),
    },
    commands,
  };
}

/** 스트림이 완료도 실패도 없이 끝났다. 세션을 다시 받는다 (W-FAIL-7, WP-6). */
function onStreamEnded(state: PlayState, runId: number): Step {
  const run = state.run;
  if (runId !== state.runId || run === null || run.terminal) return none(state);
  const commands: Command[] = [];
  if (revealBusy(state)) commands.push({ type: "skipRolls" });
  const knownTurns = state.entries.filter(
    (entry) => entry.kind === "player" && entry.delivery === "sent" && entry.turnId !== run.turnId,
  ).length;
  commands.push(
    { type: "reloadSession", delayMs: SETTINGS.reloadDelaysMs[0], reason: "reconcile", attempt: 1 },
    say(STAGE_TEXT.reconnecting, "assertive"),
  );
  return {
    state: {
      ...state,
      run: null,
      runId: state.runId + 1,
      reveal: { spentMs: 0, held: [] },
      lost:
        run.kind === "action" && run.text !== null
          ? { text: run.text, turnId: run.turnId, knownTurns }
          : null,
      phase: { kind: "reconnecting", attempt: 1 },
    },
    commands,
  };
}

function onLoadFailed(state: PlayState, error: UiError, reason: LoadReason, attempt: number): Step {
  if (reason === "spell_offer") {
    return none({
      ...state,
      spellDialog: { status: "closed", offer: null, error: null },
      inputNotice: errorText(error),
    });
  }
  const delay = SETTINGS.reloadDelaysMs[attempt];
  if (delay !== undefined) {
    return {
      state: { ...state, phase: { kind: "reconnecting", attempt: attempt + 1 } },
      commands: [{ type: "reloadSession", delayMs: delay, reason, attempt: attempt + 1 }],
    };
  }
  return {
    state: { ...state, phase: { kind: "disconnected" } },
    commands: [say(STAGE_TEXT.disconnected, "assertive")],
  };
}

// ---------------------------------------------------------------------------
// 플레이어가 한 일
// ---------------------------------------------------------------------------

function send(state: PlayState, text: string, entries: ChatEntry[]): Step {
  const runId = state.runId + 1;
  return {
    state: {
      ...state,
      entries: [...entries, { kind: "player", turnId: null, text, delivery: "sending" }],
      draft: "",
      inputNotice: null,
      showSuggestions: false,
      phase: { kind: "submitting" },
      reveal: { spentMs: 0, held: [] },
      runId,
      run: {
        kind: "action",
        turnId: null,
        text,
        terminal: false,
        committed: false,
        started: false,
      },
      lost: null,
    },
    commands: [{ type: "submitAction", runId, text }],
  };
}

function onSubmit(state: PlayState): Step {
  if (!canSubmit(state)) return none(state);
  // "보내지 못함" 항목은 새 글을 보내면 사라진다 (W-FAIL-4)
  return send(state, state.draft.trim(), withoutFailed(state.entries));
}

function onResend(state: PlayState): Step {
  const text = failedText(state);
  if (text === null || !canAct(state.phase) || state.summary.status !== "active")
    return none(state);
  return send({ ...state, draft: state.draft }, text, withoutFailed(state.entries));
}

function onEditFailed(state: PlayState): Step {
  const text = failedText(state);
  if (text === null) return none(state);
  return {
    state: {
      ...state,
      entries: withoutFailed(state.entries),
      draft: text,
      phase: { kind: "idle" },
    },
    commands: [{ type: "focusInput" }],
  };
}

function onResumeRequested(state: PlayState): Step {
  const turnId = state.pendingTurnId;
  if (turnId === null || state.phase.kind !== "interrupted" || state.phase.resuming)
    return none(state);
  const runId = state.runId + 1;
  return {
    state: {
      ...state,
      runId,
      run: { kind: "resume", turnId, text: null, terminal: false, committed: true, started: false },
      phase: { ...state.phase, resuming: true, note: null },
    },
    commands: [{ type: "resumeNarration", runId, turnId }],
  };
}

function onSpellsFailed(state: PlayState, error: UiError): Step {
  if (state.spellDialog.status !== "submitting") return none(state);
  const closed: PlayState = {
    ...state,
    spellDialog: { status: "closed", offer: null, error: null },
  };
  const reloadNow: Command = { type: "reloadSession", delayMs: 0, reason: "refresh", attempt: 1 };
  // 고를 것이 없다는 답이면 창을 닫고 다시 받는다. 안내하지 않는다
  if (error.code === "no_spell_choice" || SILENT_CODES.includes(error.code)) {
    return { state: closed, commands: [reloadNow] };
  }
  if (error.code === "turn_in_progress") {
    return { state: { ...closed, inputNotice: errorText(error) }, commands: [reloadNow] };
  }
  return none({ ...state, spellDialog: { ...state.spellDialog, status: "open", error } });
}

// ---------------------------------------------------------------------------
// 한 곳
// ---------------------------------------------------------------------------

export function step(state: PlayState, event: PlayEvent): Step {
  switch (event.type) {
    case "session_loaded":
      return reload(state, event.detail, event.reason);
    case "session_load_failed":
      return onLoadFailed(state, event.error, event.reason, event.attempt);
    case "draft_changed":
      return none({ ...state, draft: event.text });
    case "suggestion_picked":
      return { state: { ...state, draft: event.text }, commands: [{ type: "focusInput" }] };
    case "submit":
      return onSubmit(state);
    case "resend":
      return onResend(state);
    case "edit_failed":
      return onEditFailed(state);
    case "resume_requested":
      return onResumeRequested(state);
    case "reconnect_requested":
      if (state.phase.kind !== "disconnected") return none(state);
      return {
        state: { ...state, phase: { kind: "reconnecting", attempt: 1 } },
        commands: [{ type: "reloadSession", delayMs: 0, reason: "reconcile", attempt: 1 }],
      };
    case "stream_rejected":
      return onRejected(state, event.runId, event.error);
    case "turn_event":
      return onTurnEvent(state, event.runId, event.event);
    case "stream_ended":
      return onStreamEnded(state, event.runId);
    case "roll_finished":
      return event.runId === state.runId ? finishRolling(state) : none(state);
    case "skip_rolls":
      return skipRolls(state);
    case "dice_status":
      return none({ ...state, dice: event.status });
    case "visibility":
      return none({ ...state, visible: event.visible });
    case "layout":
      return none({ ...state, narrow: event.narrow });
    case "tab_selected":
      return none({
        ...state,
        narrowTab: event.tab,
        chatUnread: event.tab === "chat" ? false : state.chatUnread,
      });
    case "highlights_expired":
      return none(event.token === state.highlightToken ? { ...state, highlights: [] } : state);
    case "spell_choice_requested":
      if (!canChooseSpells(state) || state.spellDialog.status !== "closed") return none(state);
      return {
        state: { ...state, spellDialog: { status: "loading", offer: null, error: null } },
        commands: [{ type: "reloadSession", delayMs: 0, reason: "spell_offer", attempt: 1 }],
      };
    case "spell_choice_closed":
      if (state.spellDialog.status === "submitting") return none(state);
      return none({ ...state, spellDialog: { status: "closed", offer: null, error: null } });
    case "spells_submitted":
      if (state.spellDialog.status !== "open") return none(state);
      return {
        state: {
          ...state,
          spellDialog: { ...state.spellDialog, status: "submitting", error: null },
        },
        commands: [{ type: "chooseSpells", spellIds: event.spellIds }],
      };
    case "spells_failed":
      return onSpellsFailed(state, event.error);
  }
}

export const playReducer = (state: PlayState, event: PlayEvent): PlayState =>
  step(state, event).state;
export const playEffects = (state: PlayState, event: PlayEvent): Command[] =>
  step(state, event).commands;
