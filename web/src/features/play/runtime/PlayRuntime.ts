// 일꾼: 상태를 바꾸는 함수가 낸 명령을 실행하고, 밖에서 일어난 일을 사건으로 돌려준다 (WP-1).
// 통신, 시계, 화면의 조건을 아는 곳은 여기뿐이다. 판단은 하지 않는다.
import type { SessionDetail } from "@aidlc-dungeon/shared";
import { chooseSessionSpells, getSession, narrationPath, turnPath } from "@/api/endpoints";
import { openTurnStream } from "@/api/turnStream";
import { takeAutoResumeHold, takeSessionHandoff } from "@/lib/sessionHandoff";
import { toUiError, type UiError } from "@/lib/ui-error";
import type { Announcement } from "@/ui/LiveRegion";
import type { RollPlan } from "../dice/rollPlan";
import { openSession, step } from "../state/playReducer";
import type { Command, LoadReason, PlayEvent, PlayState } from "../state/types";
import { NARROW_QUERY, REDUCED_MOTION_QUERY, matches, watchMedia } from "./media";

export interface ActiveRoll {
  /** 굴림마다 다른 번호. 굴림판이 새 굴림을 알아본다 */
  key: number;
  plan: RollPlan;
}

export interface PlaySnapshot {
  status: "loading" | "failed" | "ready";
  error: UiError | null;
  state: PlayState | null;
  polite: Announcement | null;
  assertive: Announcement | null;
  roll: ActiveRoll | null;
  /** 입력창에 초점을 옮기라는 신호. 값이 늘면 옮긴다 */
  focusToken: number;
}

export const INITIAL_SNAPSHOT: PlaySnapshot = {
  status: "loading",
  error: null,
  state: null,
  polite: null,
  assertive: null,
  roll: null,
  focusToken: 0,
};

interface Options {
  onChange: (snapshot: PlaySnapshot) => void;
  /** 세션의 목록이 낡았다 (WP-7) */
  onSessionChanged: () => void;
}

type Reload = Extract<Command, { type: "reloadSession" }>;

export class PlayRuntime {
  private snapshot: PlaySnapshot = INITIAL_SNAPSHOT;
  private disposed = false;
  private stream: AbortController | null = null;
  private readonly loads = new AbortController();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private rollTimer: ReturnType<typeof setTimeout> | null = null;
  private deferred: Reload | null = null;
  private counter = 0;
  private readonly unwatch: (() => void)[] = [];

  constructor(
    private readonly sessionId: string,
    private readonly options: Options,
  ) {}

  start(): void {
    const onVisibility = (): void => {
      this.dispatch({ type: "visibility", visible: !document.hidden });
      this.runDeferred();
    };
    const onOnline = (): void => {
      this.runDeferred();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onOnline);
    this.unwatch.push(
      () => {
        document.removeEventListener("visibilitychange", onVisibility);
      },
      () => {
        window.removeEventListener("online", onOnline);
      },
      watchMedia(NARROW_QUERY, () => {
        this.dispatch({ type: "layout", narrow: matches(NARROW_QUERY) });
      }),
    );
    const handed = takeSessionHandoff(this.sessionId);
    if (handed !== null) this.open(handed);
    else this.load();
  }

  /** 처음 받기. 실패하면 화면이 "다시 시도"를 보여 준다 */
  load(): void {
    this.update({ status: "loading", error: null });
    getSession(this.sessionId, this.loads.signal).then(
      (detail) => {
        if (!this.disposed) this.open(detail);
      },
      (error: unknown) => {
        if (!this.disposed) this.update({ status: "failed", error: toUiError(error) });
      },
    );
  }

  dispatch(event: PlayEvent): void {
    const state = this.snapshot.state;
    if (this.disposed || state === null) return;
    const next = step(state, event);
    if (next.state !== state) this.update({ state: next.state });
    for (const command of next.commands) this.execute(command);
  }

  dispose(): void {
    this.disposed = true;
    this.stream?.abort();
    this.loads.abort();
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    if (this.rollTimer !== null) clearTimeout(this.rollTimer);
    for (const stop of this.unwatch) stop();
  }

  private open(detail: SessionDetail): void {
    const first = openSession(detail, {
      dice: matches(REDUCED_MOTION_QUERY) ? "off" : "loading",
      visible: !document.hidden,
      narrow: matches(NARROW_QUERY),
      allowAutoResume: !takeAutoResumeHold(this.sessionId),
    });
    this.update({ status: "ready", error: null, state: first.state });
    for (const command of first.commands) this.execute(command);
  }

  private update(change: Partial<PlaySnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    this.options.onChange(this.snapshot);
  }

  private later(delayMs: number, run: () => void): void {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      if (!this.disposed) run();
    }, delayMs);
    this.timers.add(timer);
  }

  private execute(command: Command): void {
    switch (command.type) {
      case "submitAction":
        this.openStream(command.runId, {
          path: turnPath(this.sessionId),
          body: { text: command.text },
        });
        break;
      case "resumeNarration":
        this.openStream(command.runId, { path: narrationPath(this.sessionId, command.turnId) });
        break;
      case "reloadSession":
        if (command.delayMs === 0) this.reload(command);
        else {
          this.later(command.delayMs, () => {
            this.reload(command);
          });
        }
        break;
      case "startRoll":
        this.startRoll(command.runId, command.plan);
        break;
      case "skipRolls":
        if (this.rollTimer !== null) clearTimeout(this.rollTimer);
        this.rollTimer = null;
        this.update({ roll: null });
        break;
      case "chooseSpells":
        this.chooseSpells(command.spellIds);
        break;
      case "announce": {
        this.counter += 1;
        const announcement = { id: this.counter, text: command.text };
        this.update(
          command.urgency === "assertive" ? { assertive: announcement } : { polite: announcement },
        );
        break;
      }
      case "clearHighlights":
        this.later(command.delayMs, () => {
          this.dispatch({ type: "highlights_expired", token: command.token });
        });
        break;
      case "focusInput":
        this.update({ focusToken: this.snapshot.focusToken + 1 });
        break;
      case "sessionChanged":
        this.options.onSessionChanged();
        break;
    }
  }

  private openStream(runId: number, request: { path: string; body?: unknown }): void {
    // 스트림은 한 번에 하나다. 앞의 것은 끊는다
    this.stream?.abort();
    const controller = new AbortController();
    this.stream = controller;
    void openTurnStream(
      request,
      {
        rejected: (error) => {
          this.dispatch({ type: "stream_rejected", runId, error });
        },
        event: (event) => {
          this.dispatch({ type: "turn_event", runId, event });
        },
        ended: () => {
          this.dispatch({ type: "stream_ended", runId });
        },
      },
      controller.signal,
    );
  }

  /** 끊긴 스트림 뒤의 다시 받기는 망이 없거나 화면이 가려져 있으면 미룬다. 횟수로 세지 않는다 (WP-6). */
  private reload(command: Reload): void {
    if (command.reason === "reconcile" && (document.hidden || !navigator.onLine)) {
      this.deferred = command;
      return;
    }
    const reason: LoadReason = command.reason;
    getSession(this.sessionId, this.loads.signal).then(
      (detail) => {
        this.dispatch({ type: "session_loaded", detail, reason });
      },
      (error: unknown) => {
        this.dispatch({
          type: "session_load_failed",
          error: toUiError(error),
          reason,
          attempt: command.attempt,
        });
      },
    );
  }

  private runDeferred(): void {
    const command = this.deferred;
    if (command === null || document.hidden || !navigator.onLine) return;
    this.deferred = null;
    this.reload(command);
  }

  /** 굴림의 끝은 시계가 정한다. 그리기가 멈춰도 결과는 제때 나온다 (WP-9, WP-10). */
  private startRoll(runId: number, plan: RollPlan): void {
    if (this.rollTimer !== null) clearTimeout(this.rollTimer);
    this.counter += 1;
    this.update({ roll: { key: this.counter, plan } });
    this.rollTimer = setTimeout(() => {
      this.rollTimer = null;
      if (this.disposed) return;
      this.update({ roll: null });
      this.dispatch({ type: "roll_finished", runId });
    }, plan.durationMs);
  }

  private chooseSpells(spellIds: string[]): void {
    chooseSessionSpells(this.sessionId, spellIds).then(
      (detail) => {
        this.dispatch({ type: "session_loaded", detail, reason: "refresh" });
      },
      (error: unknown) => {
        this.dispatch({ type: "spells_failed", error: toUiError(error) });
      },
    );
  }
}
