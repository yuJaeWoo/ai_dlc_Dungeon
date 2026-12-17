// 턴 처리 (A4, A-TURN).
//
// 한 턴은 두 번 저장한다: 판정의 확정, 그리고 서술. LLM 호출은 트랜잭션 밖에 있다 (AP-2).
// 확정 전의 실패는 아무것도 남기지 않고, 확정 뒤에는 받는 쪽이 없어도 끝까지 간다 (AP-3).

import {
  resolveRuling,
  toCarriedCharacter,
  toPublicRolls,
  type ResolvedRuling,
} from "@aidlc-dungeon/engine";
import type {
  PlayerVisibleState,
  RetryKind,
  SessionStatus,
  TurnEvent,
  TurnFailureReason,
} from "@aidlc-dungeon/shared";
import { Inject, Injectable, type BeforeApplicationShutdown } from "@nestjs/common";
import { z } from "zod";

import { ApiException } from "../common/api-exception.js";
import { CLOCK, type Clock } from "../common/clock.js";
import { DICE_FACTORY, type DiceFactory } from "../common/dice.js";
import { ID_GENERATOR, type IdGenerator } from "../common/ids.js";
import { APP_LOGGER, type AppLogger } from "../common/logger.js";
import { stableJson } from "../common/stable-json.js";
import { parseInput } from "../common/validate.js";
import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import type { ContentBundle } from "../content/bundle.js";
import { ContentStore } from "../content/content.store.js";
import { CredentialService } from "../credential/credential.service.js";
import { Adjudicator } from "../gm/adjudicator.js";
import type { AdjudicatorContext } from "../gm/context/adjudicator-request.js";
import type { HistoryTurn } from "../gm/context/history.js";
import { buildBrief, summaryLines } from "../gm/narration-brief.js";
import { Narrator } from "../gm/narrator.js";
import { closedSceneViolations, revealScenes } from "../gm/scene-tracker.js";
import type { AdjudicatorOutput } from "../gm/schema/adjudicator-output.js";
import type { NarrationBrief, TurnRecord } from "../gm/turn-record.js";
import { visibleState } from "../gm/visible-state.js";
import type { LlmFailureKind } from "../llm/llm-client.js";
import type { SessionNote, SessionRecord, TurnRow } from "../persistence/records.js";
import { SessionRepository } from "../persistence/session.repository.js";
import { addUsage, newTurnLog, type TurnLog } from "./turn-log.js";

export type Emit = (event: TurnEvent) => void;
/** 준비가 끝난 턴. 이벤트를 받을 곳과 연결이 끊겼다는 신호를 주면 끝까지 처리한다. */
export type TurnRun = (emit: Emit, signal: AbortSignal) => Promise<void>;

const actionSchema = z.strictObject({ text: z.string().trim().min(1).max(500) });

/** 통과하지 못한 판정을 로그에 남길 때의 상한 */
const REJECTED_LOG_BYTES = 4096;

export interface LockedSession {
  session: SessionRecord;
  turns: TurnRow[];
  bundle: ContentBundle;
  lockToken: string;
}

type Stage = "adjudication" | "narration";

function reasonOf(failure: LlmFailureKind): TurnFailureReason {
  switch (failure) {
    case "key_invalid":
    case "key_limit":
    case "gm_unavailable":
    case "gm_declined":
      return failure;
    default:
      return "internal";
  }
}

/** 판정 단계의 실패는 다시 보내기, 서술 단계의 실패는 서술 다시 받기, 키의 문제는 키 고치기 (3.1절) */
function retryOf(reason: TurnFailureReason, stage: Stage): RetryKind {
  if (reason === "key_missing" || reason === "key_invalid") return "fix_key";
  return stage === "adjudication" ? "resend_action" : "resume_narration";
}

function historyOf(turns: readonly TurnRow[], audience: "adjudicator" | "narrator"): HistoryTurn[] {
  return turns.map((turn) => ({
    seq: turn.seq,
    turnId: turn.id,
    playerText: turn.playerText,
    summary: audience === "adjudicator" ? turn.record.adjudicatorLine : turn.record.narratorLine,
    narration: turn.narration,
  }));
}

interface NarrationJob {
  sessionId: string;
  turnId: string;
  sessionStatus: SessionStatus;
  bundle: ContentBundle;
  revealedSceneIds: readonly string[];
  history: readonly HistoryTurn[];
  notes: readonly SessionNote[];
  visible: PlayerVisibleState;
  brief: NarrationBrief;
  apiKey: string;
}

@Injectable()
export class TurnService implements BeforeApplicationShutdown {
  private readonly running = new Set<Promise<void>>();
  private draining = false;

  constructor(
    @Inject(SessionRepository) private readonly sessions: SessionRepository,
    @Inject(ContentStore) private readonly content: ContentStore,
    @Inject(CredentialService) private readonly credentials: CredentialService,
    @Inject(Adjudicator) private readonly adjudicator: Adjudicator,
    @Inject(Narrator) private readonly narrator: Narrator,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(DICE_FACTORY) private readonly dice: DiceFactory,
    @Inject(APP_LOGGER) private readonly logger: AppLogger,
  ) {}

  /** 서버가 꺼질 때: 새 턴을 받지 않고, 진행 중인 턴을 정해진 시간까지 기다린다 (AP-21). */
  async beforeApplicationShutdown(): Promise<void> {
    this.draining = true;
    if (this.running.size === 0) return;
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, this.config.shutdownGraceMs);
    });
    await Promise.race([Promise.allSettled([...this.running]), timeout]);
    clearTimeout(timer);
  }

  /**
   * 세션의 턴 잠금을 잡고, 잡은 뒤의 세션과 턴 기록을 읽는다 (AP-1).
   * 남의 세션은 없는 것으로 답한다 (AP-15). 부른 쪽이 잠금을 풀어야 한다.
   */
  async lock(userId: string, sessionId: string): Promise<LockedSession> {
    if (this.draining)
      throw new ApiException(
        "gm_unavailable",
        "서버가 곧 다시 시작됩니다. 잠시 뒤 다시 시도해 주세요.",
      );
    if ((await this.sessions.findOwned(userId, sessionId)) === null)
      throw new ApiException("not_found");

    const lockToken = this.ids.secret();
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + this.config.turnLockMs);
    if (!(await this.sessions.acquireLock(sessionId, lockToken, now, expiresAt))) {
      throw new ApiException("turn_in_progress");
    }
    try {
      // 잠금을 잡은 뒤에 다시 읽는다. 잡기 전에 읽은 것은 앞선 턴이 바꿨을 수 있다
      const session = await this.sessions.findOwned(userId, sessionId);
      if (session === null) throw new ApiException("not_found");
      const bundle = await this.content.get(session.contentVersionId);
      if (bundle === null) {
        throw new ApiException("internal", "이 모험의 콘텐츠를 읽지 못해 이어 할 수 없습니다.");
      }
      const turns = await this.sessions.listTurns(sessionId);
      return { session, turns, bundle, lockToken };
    } catch (error) {
      await this.sessions.releaseLock(sessionId, lockToken);
      throw error;
    }
  }

  unlock(locked: LockedSession): Promise<void> {
    return this.sessions.releaseLock(locked.session.id, locked.lockToken);
  }

  /** 행동을 받는다 (A-TURN-1, 3). 받을 수 없으면 여기서 거절하고, 받았으면 처리할 턴을 돌려준다. */
  async submitAction(userId: string, sessionId: string, body: unknown): Promise<TurnRun> {
    const { text } = parseInput(actionSchema, body);
    const locked = await this.lock(userId, sessionId);
    try {
      if (locked.session.status !== "active") throw new ApiException("session_completed");
      if (locked.turns.at(-1)?.status === "resolved") throw new ApiException("narration_pending");
    } catch (error) {
      await this.unlock(locked);
      throw error;
    }
    const log = newTurnLog("turn", userId, sessionId);
    return (emit, signal) =>
      this.run(locked, log, emit, "adjudication", (send) =>
        this.processAction(userId, locked, text, log, send, signal),
      );
  }

  /** 끊긴 서술을 다시 받는다 (A-TURN-11, 14). 판정자와 엔진은 부르지 않는다. */
  async resumeNarration(userId: string, sessionId: string, turnId: string): Promise<TurnRun> {
    const locked = await this.lock(userId, sessionId);
    const last = locked.turns.at(-1);
    try {
      if (!locked.turns.some((turn) => turn.id === turnId)) throw new ApiException("not_found");
      if (last === undefined || last.id !== turnId || last.status !== "resolved") {
        throw new ApiException("nothing_to_resume");
      }
    } catch (error) {
      await this.unlock(locked);
      throw error;
    }
    const log = newTurnLog("narration_resume", userId, sessionId);
    log.turnId = last.id;
    log.seq = last.seq;
    log.committed = true;
    const { session, bundle, turns } = locked;
    return (emit) =>
      this.run(locked, log, emit, "narration", async (send) => {
        send({ type: "turn_started", turnId: last.id });
        await this.withKey(userId, log, send, "narration", (apiKey) =>
          this.narrate(
            {
              sessionId: session.id,
              turnId: last.id,
              sessionStatus: session.status,
              bundle,
              revealedSceneIds: last.revealedSceneIds,
              history: historyOf(turns.slice(0, -1), "narrator"),
              notes: session.notes,
              visible: visibleState(session.state, bundle, session.revealedSceneIds),
              brief: last.record.brief,
              apiKey,
            },
            log,
            send,
          ),
        );
      });
  }

  /** 턴 하나를 끝까지 돌린다. 어떻게 끝나든 잠금을 풀고 요약 한 줄을 남긴다. */
  private run(
    locked: LockedSession,
    log: TurnLog,
    emit: Emit,
    stage: Stage,
    body: (send: Emit) => Promise<void>,
  ): Promise<void> {
    // 받는 쪽이 사라졌어도 턴은 계속된다. 보내다 실패하는 것은 무시한다 (AP-3)
    const send: Emit = (event) => {
      try {
        emit(event);
      } catch {
        // 연결이 끊겼다
      }
    };
    const work = (async () => {
      try {
        await body(send);
      } catch (error) {
        this.logger.error({ event: "turn_error", sessionId: locked.session.id, err: error });
        this.fail(log, send, "internal", log.committed ? "narration" : stage);
      } finally {
        await this.unlock(locked).catch((error: unknown) => {
          this.logger.error({ event: "unlock_failed", sessionId: locked.session.id, err: error });
        });
        this.logger.info(log);
      }
    })();
    this.running.add(work);
    void work.finally(() => this.running.delete(work));
    return work;
  }

  private fail(log: TurnLog, send: Emit, reason: TurnFailureReason, stage: Stage): void {
    log.outcome = "failed";
    log.failure = reason;
    send({ type: "turn_failed", reason, retry: retryOf(reason, stage) });
  }

  private async withKey(
    userId: string,
    log: TurnLog,
    send: Emit,
    stage: Stage,
    use: (apiKey: string) => Promise<void>,
  ): Promise<void> {
    try {
      await this.credentials.withKey(userId, use);
    } catch (error) {
      if (error instanceof ApiException && error.code === "key_missing") {
        this.fail(log, send, "key_missing", stage);
        return;
      }
      throw error;
    }
  }

  /**
   * 판정이 통과하는지 본다 (A-TURN-5). 통과하면 엔진이 굴리고 적용한 결과를 돌려준다.
   * 이름 검사에서 걸린 판정으로는 주사위를 굴리지 않는다.
   */
  private check(
    output: AdjudicatorOutput,
    locked: LockedSession,
  ): { ok: true; resolved: ResolvedRuling } | { ok: false; problems: string[] } {
    const { session, turns, bundle } = locked;
    const ruling = output.ruling;
    const problems: string[] = [];
    if (
      ruling.revisesTurnId !== undefined &&
      !turns.some((turn) => turn.id === ruling.revisesTurnId)
    ) {
      // A-TURN-16: 다시 보는 턴은 같은 세션의 턴이어야 한다
      problems.push(
        `revisesTurnId: 이 모험에 없는 턴이다 (${ruling.revisesTurnId}). 지난 턴의 turn_id를 쓴다.`,
      );
    }
    for (const violation of closedSceneViolations(
      ruling,
      bundle.scenarioFile,
      session.revealedSceneIds,
    )) {
      problems.push(`${violation.path}: ${violation.message}`);
    }
    if (problems.length > 0) return { ok: false, problems };

    const result = resolveRuling(session.state, ruling, {
      scenario: bundle.scenario,
      rules: bundle.rules,
      dice: this.dice(),
    });
    if (!result.ok) {
      return {
        ok: false,
        problems: result.errors.map((error) => `${error.path}: ${error.message}`),
      };
    }
    return { ok: true, resolved: result.value };
  }

  private async processAction(
    userId: string,
    locked: LockedSession,
    text: string,
    log: TurnLog,
    send: Emit,
    signal: AbortSignal,
  ): Promise<void> {
    const { session, turns, bundle } = locked;
    const turnId = this.ids.id();
    const seq = session.turnCount + 1;
    log.turnId = turnId;
    log.seq = seq;
    send({ type: "turn_started", turnId });
    send({ type: "stage", stage: "adjudicating" });

    await this.withKey(userId, log, send, "adjudication", async (apiKey) => {
      // 1. 판정. 통과하지 못하면 위반을 붙여 한 번 다시 요청한다 (A-TURN-4)
      const base: AdjudicatorContext = {
        bundle,
        revealedSceneIds: session.revealedSceneIds,
        history: historyOf(turns, "adjudicator"),
        notes: session.notes,
        state: session.state,
        turnSeq: seq,
        playerText: text,
      };
      let retry: AdjudicatorContext["retry"];
      let accepted: { resolved: ResolvedRuling; hint: string } | null = null;
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        const started = Date.now();
        const result = await this.adjudicator.adjudicate(
          retry === undefined ? base : { ...base, retry },
          { apiKey, signal },
        );
        log.stagesMs.adjudicate += Date.now() - started;
        log.adjudicator = addUsage(log.adjudicator, result.usage);

        if (result.kind === "failed") {
          if (result.failure === "aborted" || signal.aborted) {
            log.outcome = "cancelled";
            return;
          }
          this.fail(log, send, reasonOf(result.failure), "adjudication");
          return;
        }

        let problems: string[];
        let raw: unknown;
        if (result.kind === "rejected") {
          problems = result.problems;
          raw = result.raw;
        } else {
          raw = result.output;
          const resolveStarted = Date.now();
          const checked = this.check(result.output, locked);
          log.stagesMs.resolve += Date.now() - resolveStarted;
          if (checked.ok) {
            accepted = { resolved: checked.resolved, hint: result.output.narrationHint };
            break;
          }
          problems = checked.problems;
        }

        // 통과하지 못한 판정은 따로 남긴다. 지시문을 고칠 재료다 (AP-22)
        this.logger.warn({
          event: "ruling_rejected",
          sessionId: session.id,
          turnId,
          attempt,
          output: stableJson(raw).slice(0, REJECTED_LOG_BYTES),
          violations: problems,
        });
        if (attempt === 2) {
          this.fail(log, send, "ruling_rejected", "adjudication");
          return;
        }
        retry = { previousOutput: raw, violations: problems };
        log.retried = true;
        send({ type: "stage", stage: "retrying" });
      }
      if (accepted === null) return;

      // 2. 확정. 시작하기 직전에 취소를 마지막으로 한 번 본다. 그 뒤로는 보지 않는다 (AP-3)
      if (signal.aborted) {
        log.outcome = "cancelled";
        return;
      }
      const { resolved, hint } = accepted;
      const next = resolved.nextState;
      const revealed = revealScenes(bundle.scenarioFile, next, session.revealedSceneIds);
      const brief = buildBrief({
        playerText: text,
        narrationHint: hint,
        resolved,
        before: session.state,
        bundle,
      });
      const publicRolls = toPublicRolls(resolved.rolls, bundle.scenario);
      const record: TurnRecord = {
        ruling: resolved.ruling,
        publicRolls,
        brief,
        ...summaryLines(resolved, brief),
      };
      const ending = bundle.scenarioFile.endings.find((entry) => entry.id === next.world.ending);
      const status: SessionStatus = next.world.ending === null ? "active" : "completed";

      const commitStarted = Date.now();
      const committed = await this.sessions.commitTurn(
        {
          sessionId: session.id,
          lockToken: locked.lockToken,
          turn: {
            id: turnId,
            seq,
            playerText: text,
            narrationHint: hint,
            attempts: retry === undefined ? 1 : 2,
            record,
            revealedSceneIds: revealed,
          },
          session: {
            state: next,
            revealedSceneIds: revealed,
            status,
            endingId: next.world.ending,
            endingTitle: ending?.title ?? null,
          },
          // 결말이면 마지막 상태를 캐릭터에 반영한다. 같은 트랜잭션이다 (A-CARRY-5)
          character:
            status === "completed"
              ? { id: session.characterId, ...toCarriedCharacter(next) }
              : null,
        },
        this.clock.now(),
      );
      log.stagesMs.commit = Date.now() - commitStarted;
      if (!committed) {
        // 잠금의 시한이 지나 다른 요청이 가져갔다. 아무것도 쓰지 않았다
        this.fail(log, send, "internal", "adjudication");
        return;
      }
      log.committed = true;
      log.scenesRevealed = revealed.length - session.revealedSceneIds.length;
      log.sessionCompleted = status === "completed";

      // 3. 굴림과 상태는 확정된 뒤에만 보낸다 (A-TURN-9)
      const visible = visibleState(next, bundle, revealed);
      for (const roll of publicRolls) send({ type: "roll", roll });
      send({ type: "state_updated", state: visible });

      // 4. 서술. 취소 신호를 넘기지 않는다
      await this.narrate(
        {
          sessionId: session.id,
          turnId,
          sessionStatus: status,
          bundle,
          revealedSceneIds: revealed,
          history: historyOf(turns, "narrator"),
          notes: session.notes,
          visible,
          brief,
          apiKey,
        },
        log,
        send,
      );
    });
  }

  /** 서술을 받아 조각마다 흘려보내고, 끝나면 저장한다. 실패하면 턴은 resolved에 머문다 (A-TURN-10). */
  private async narrate(job: NarrationJob, log: TurnLog, send: Emit): Promise<void> {
    send({ type: "stage", stage: "narrating" });
    const started = Date.now();
    let text = "";
    // 반복문 안에서 바뀌는 값이다. 객체에 담아 두어야 타입이 좁혀진 채로 굳지 않는다
    const outcome: { failure: LlmFailureKind | null } = { failure: null };
    const chunks = this.narrator.narrateTurn(
      {
        bundle: job.bundle,
        revealedSceneIds: job.revealedSceneIds,
        history: job.history,
        notes: job.notes,
        visible: job.visible,
        brief: job.brief,
      },
      { apiKey: job.apiKey },
    );
    for await (const chunk of chunks) {
      if (chunk.type === "text") {
        text += chunk.text;
        send({ type: "narration_delta", text: chunk.text });
      } else {
        log.narrator = addUsage(log.narrator, chunk.usage);
        if (chunk.type === "failed") outcome.failure = chunk.failure;
      }
    }
    log.stagesMs.narrate = Date.now() - started;

    if (outcome.failure !== null) {
      this.fail(log, send, reasonOf(outcome.failure), "narration");
      return;
    }
    if (text.trim() === "") {
      this.fail(log, send, "gm_unavailable", "narration");
      return;
    }
    await this.sessions.attachNarration(job.turnId, text, job.sessionId, this.clock.now());
    log.outcome = "completed";
    send({ type: "turn_completed", turnId: job.turnId, sessionStatus: job.sessionStatus });
  }
}
