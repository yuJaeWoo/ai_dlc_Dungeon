// 세션 (A3, A-SESS).

import {
  buildInitialState,
  chooseSpells,
  spellChoiceOffer,
  type GameState,
} from "@aidlc-dungeon/engine";
import type {
  ScenarioSummary,
  SessionDetail,
  SessionSummary,
  SpellChoiceOffer,
  TranscriptEntry,
} from "@aidlc-dungeon/shared";
import { Inject, Injectable } from "@nestjs/common";
import { z } from "zod";

import { ApiException } from "../common/api-exception.js";
import { CLOCK, type Clock } from "../common/clock.js";
import { ID_GENERATOR, type IdGenerator } from "../common/ids.js";
import { parseInput } from "../common/validate.js";
import type { ContentBundle } from "../content/bundle.js";
import { ContentStore } from "../content/content.store.js";
import { CredentialService } from "../credential/credential.service.js";
import { Narrator } from "../gm/narrator.js";
import { revealScenes } from "../gm/scene-tracker.js";
import { visibleState } from "../gm/visible-state.js";
import type { LlmFailureKind } from "../llm/llm-client.js";
import { CharacterRepository } from "../persistence/character.repository.js";
import type {
  CharacterRecord,
  SessionListRow,
  SessionRecord,
  TurnRow,
} from "../persistence/records.js";
import { SessionRepository } from "../persistence/session.repository.js";
import { TurnService } from "./turn.service.js";

/** 사용자 한 명의 세션 수 (A-SESS-11) */
export const MAX_SESSIONS = 50;

const startSchema = z.strictObject({
  characterId: z.string().min(1).max(100),
  scenarioId: z.string().min(1).max(100),
});

function summaryOf(row: SessionListRow): SessionSummary {
  return {
    id: row.id,
    scenarioTitle: row.scenarioTitle,
    characterId: row.characterId,
    characterName: row.characterName,
    status: row.status,
    endingTitle: row.endingTitle,
    turnCount: row.turnCount,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 고를 주문이 있으면 화면에 줄 모양으로 바꾼다. */
export function spellOffer(state: GameState, bundle: ContentBundle): SpellChoiceOffer | null {
  const offer = spellChoiceOffer(state.character, bundle.rules);
  if (offer === null) return null;
  const candidates = new Set(offer.candidateIds);
  return {
    picks: offer.picks,
    maxSpellLevel: offer.maxSpellLevel,
    candidates: bundle.rules.spells
      .filter((spell) => candidates.has(spell.id))
      .map((spell) => ({
        id: spell.id,
        name: spell.name,
        level: spell.level,
        description: bundle.spellDescriptions[spell.id] ?? "",
      })),
  };
}

/** 저장된 것만으로 대화 기록을 만든다 (A-SESS-7). */
export function transcriptOf(session: SessionRecord, turns: readonly TurnRow[]): TranscriptEntry[] {
  const notesAfter = (seq: number): TranscriptEntry[] =>
    session.notes
      .filter((note) => note.afterSeq === seq)
      .map((note) => ({ role: "note", text: note.text }));

  const entries: TranscriptEntry[] = [{ role: "opening", text: session.opening }, ...notesAfter(0)];
  for (const turn of turns) {
    entries.push(
      { role: "player", turnId: turn.id, text: turn.playerText },
      {
        role: "gm",
        turnId: turn.id,
        text: turn.narration ?? "",
        rolls: turn.record.publicRolls,
        complete: turn.status === "narrated",
      },
      ...notesAfter(turn.seq),
    );
  }
  return entries;
}

/** 첫 장면의 서술이 실패했을 때 요청을 거절할 오류 */
function openingFailure(failure: LlmFailureKind): ApiException {
  if (failure === "key_invalid") return new ApiException("key_invalid");
  if (failure === "key_limit") {
    return new ApiException(
      "gm_unavailable",
      "API 키의 사용량 한도에 걸렸습니다. 잠시 뒤 다시 시도해 주세요.",
    );
  }
  if (failure === "internal") return new ApiException("internal");
  return new ApiException("gm_unavailable");
}

/** 캐릭터가 지금의 룰 데이터와 맞는가 (A-SESS-2). */
function compatible(character: CharacterRecord, bundle: ContentBundle): boolean {
  const cls = bundle.rules.classes.find((candidate) => candidate.id === character.sheet.classId);
  if (cls === undefined) return false;
  if (character.sheet.level > cls.levels.length) return false;
  const spells = new Set(bundle.rules.spells.map((spell) => spell.id));
  return character.sheet.spells.every((spell) => spells.has(spell.id));
}

@Injectable()
export class SessionService {
  constructor(
    @Inject(SessionRepository) private readonly sessions: SessionRepository,
    @Inject(CharacterRepository) private readonly characters: CharacterRepository,
    @Inject(ContentStore) private readonly content: ContentStore,
    @Inject(CredentialService) private readonly credentials: CredentialService,
    @Inject(Narrator) private readonly narrator: Narrator,
    @Inject(TurnService) private readonly turns: TurnService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
  ) {}

  scenarios(): ScenarioSummary[] {
    return this.content.scenarios();
  }

  async list(userId: string): Promise<SessionSummary[]> {
    return (await this.sessions.listByOwner(userId)).map(summaryOf);
  }

  /** 세션을 연다. 저장된 것 그대로 돌려주며 LLM을 부르지 않는다 (A-SESS-7). */
  async open(userId: string, sessionId: string): Promise<SessionDetail> {
    const session = await this.sessions.findOwned(userId, sessionId);
    if (session === null) throw new ApiException("not_found");
    const bundle = await this.content.get(session.contentVersionId);
    if (bundle === null) {
      throw new ApiException("internal", "이 모험의 콘텐츠를 읽지 못했습니다.");
    }
    const turns = await this.sessions.listTurns(sessionId);
    return this.detail(session, turns, bundle);
  }

  private detail(
    session: SessionRecord,
    turns: readonly TurnRow[],
    bundle: ContentBundle,
  ): SessionDetail {
    const last = turns.at(-1);
    return {
      summary: summaryOf(session),
      transcript: transcriptOf(session, turns),
      state: visibleState(session.state, bundle, session.revealedSceneIds),
      pendingTurnId: last !== undefined && last.status === "resolved" ? last.id : null,
      // 끝난 모험에서 남은 선택은 캐릭터 쪽에서 고른다 (A-SPELL-2)
      spellChoice: session.status === "active" ? spellOffer(session.state, bundle) : null,
    };
  }

  /**
   * 모험을 시작한다 (A-SESS-1~6).
   * 첫 장면의 서술을 받은 뒤에 한 번에 저장한다. 서술이 실패하면 아무것도 남지 않는다.
   */
  async start(userId: string, body: unknown): Promise<SessionDetail> {
    const input = parseInput(startSchema, body);
    const character = await this.characters.findOwned(userId, input.characterId);
    if (character === null) throw new ApiException("not_found");
    const bundle = this.content.latest(input.scenarioId);
    if (bundle === null) throw new ApiException("not_found");

    if ((await this.sessions.countByOwner(userId)) >= MAX_SESSIONS) {
      throw new ApiException(
        "limit_reached",
        `모험은 ${MAX_SESSIONS}개까지 둘 수 있습니다. 끝난 모험을 지워 주세요.`,
      );
    }
    if ((await this.sessions.activeByCharacter(userId)).has(character.id)) {
      throw new ApiException("character_busy");
    }
    if (!compatible(character, bundle)) throw new ApiException("character_incompatible");

    // 세계는 언제나 처음 상태에서 시작한다. 캐릭터는 가득 찬 상태다 (A-SESS-3, 6)
    const state = buildInitialState(character.sheet, character.items, bundle.scenario);
    const revealed = revealScenes(bundle.scenarioFile, state, []);
    const visible = visibleState(state, bundle, revealed);

    const opening = await this.credentials.withKey(userId, async (apiKey) => {
      let text = "";
      for await (const chunk of this.narrator.narrateOpening(bundle, revealed, visible, {
        apiKey,
      })) {
        if (chunk.type === "text") text += chunk.text;
        else if (chunk.type === "failed") throw openingFailure(chunk.failure);
      }
      if (text.trim() === "") throw new ApiException("gm_unavailable");
      return text;
    });

    const now = this.clock.now();
    const id = this.ids.id();
    const created = await this.sessions.create(
      {
        id,
        ownerId: userId,
        characterId: character.id,
        characterName: character.sheet.name,
        contentVersionId: bundle.id,
        scenarioTitle: bundle.scenarioFile.title,
        opening,
        state,
        revealedSceneIds: revealed,
      },
      now,
    );
    // 서술을 받는 사이에 같은 캐릭터로 다른 세션이 시작됐다. 데이터베이스의 색인이 막았다
    if (!created) throw new ApiException("character_busy");
    return this.open(userId, id);
  }

  /**
   * 모험 중에 주문을 고른다 (A-SPELL-4, 8). 턴과 턴 사이에만 받는다.
   * 턴으로 세지 않고, 대화 기록에 한 줄로 남긴다.
   */
  async chooseSpells(userId: string, sessionId: string, body: unknown): Promise<SessionDetail> {
    const locked = await this.turns.lock(userId, sessionId);
    try {
      const { session, turns, bundle } = locked;
      if (session.status !== "active") throw new ApiException("session_completed");
      if (turns.at(-1)?.status === "resolved") throw new ApiException("narration_pending");
      if (session.state.character.pendingSpellPicks <= 0) throw new ApiException("no_spell_choice");
      const chosen = chooseSpells(session.state.character, body, { rules: bundle.rules });
      if (!chosen.ok) throw new ApiException("invalid_input", undefined, chosen.errors);

      const before = new Set(session.state.character.spells.map((spell) => spell.id));
      const learned = chosen.value.spells
        .filter((spell) => !before.has(spell.id))
        .map((spell) => spell.name);
      const saved = await this.sessions.saveSpellChoice({
        id: session.id,
        lockToken: locked.lockToken,
        state: { ...session.state, character: chosen.value },
        notes: [
          ...session.notes,
          { afterSeq: session.turnCount, text: `새 주문을 배웠다: ${learned.join(", ")}` },
        ],
        now: this.clock.now(),
      });
      if (!saved) throw new ApiException("turn_in_progress");
    } finally {
      await this.turns.unlock(locked);
    }
    return this.open(userId, sessionId);
  }

  /** 세션을 지운다 (A-SESS-8, 9). 처리 중인 턴이 있으면 지울 수 없다. */
  async remove(userId: string, sessionId: string): Promise<void> {
    const locked = await this.turns.lock(userId, sessionId).catch((error: unknown) => {
      // 콘텐츠를 읽지 못하는 세션도 지울 수는 있어야 한다
      if (error instanceof ApiException && error.code === "internal") return null;
      throw error;
    });
    if (locked === null) {
      await this.removeUnreadable(userId, sessionId);
      return;
    }
    const removed = await this.sessions.deleteLocked(sessionId, locked.lockToken);
    if (!removed) {
      await this.turns.unlock(locked);
      throw new ApiException("turn_in_progress");
    }
  }

  private async removeUnreadable(userId: string, sessionId: string): Promise<void> {
    if ((await this.sessions.findOwned(userId, sessionId)) === null)
      throw new ApiException("not_found");
    const token = this.ids.secret();
    const now = this.clock.now();
    if (
      !(await this.sessions.acquireLock(sessionId, token, now, new Date(now.getTime() + 60_000)))
    ) {
      throw new ApiException("turn_in_progress");
    }
    await this.sessions.deleteLocked(sessionId, token);
  }
}
