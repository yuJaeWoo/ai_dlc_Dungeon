import type { GameState } from "@aidlc-dungeon/engine";
import type { SessionStatus } from "@aidlc-dungeon/shared";
import { Inject, Injectable } from "@nestjs/common";

import { Prisma } from "../generated/prisma/client.js";
import { readNotes, readSceneIds, readState, readTurnRecord } from "./json-columns.js";
import { PrismaService, toJson } from "./prisma.service.js";
import type {
  NewSession,
  SessionListRow,
  SessionNote,
  SessionRecord,
  TurnCommit,
  TurnRow,
} from "./records.js";

const LIST_COLUMNS = {
  id: true,
  characterId: true,
  characterName: true,
  scenarioTitle: true,
  status: true,
  endingTitle: true,
  turnCount: true,
  updatedAt: true,
} as const;

function statusOf(value: string): SessionStatus {
  return value === "completed" ? "completed" : "active";
}

/** 트랜잭션을 되돌리려고 던지는 표시 */
class LockLost extends Error {}

@Injectable()
export class SessionRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  countByOwner(ownerId: string): Promise<number> {
    return this.prisma.session.count({ where: { ownerId } });
  }

  /** 주인의 캐릭터마다 진행 중인 세션의 id. 캐릭터 목록이 쓴다. */
  async activeByCharacter(ownerId: string): Promise<Map<string, string>> {
    const rows = await this.prisma.session.findMany({
      where: { ownerId, status: "active" },
      select: { id: true, characterId: true },
    });
    return new Map(rows.map((row) => [row.characterId, row.id]));
  }

  /**
   * 세션을 넣는다. 그 캐릭터에 진행 중인 세션이 이미 있으면 넣지 않고 false를 돌려준다.
   * 막는 것은 데이터베이스의 유일 색인이다 (AP-2).
   */
  async create(session: NewSession, now: Date): Promise<boolean> {
    try {
      await this.prisma.session.create({
        data: {
          id: session.id,
          ownerId: session.ownerId,
          characterId: session.characterId,
          characterName: session.characterName,
          contentVersionId: session.contentVersionId,
          scenarioTitle: session.scenarioTitle,
          status: "active",
          turnCount: 0,
          opening: session.opening,
          state: toJson(session.state),
          revealedSceneIds: toJson(session.revealedSceneIds),
          notes: toJson([]),
          createdAt: now,
          updatedAt: now,
        },
      });
      return true;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return false;
      }
      throw error;
    }
  }

  async listByOwner(ownerId: string): Promise<SessionListRow[]> {
    const rows = await this.prisma.session.findMany({
      where: { ownerId },
      orderBy: { updatedAt: "desc" },
      select: LIST_COLUMNS,
    });
    return rows.map((row) => ({ ...row, status: statusOf(row.status) }));
  }

  /** 주인의 것만 찾는다. 남의 것은 없는 것과 같다 (A-AUTH-3). */
  async findOwned(ownerId: string, id: string): Promise<SessionRecord | null> {
    const row = await this.prisma.session.findFirst({ where: { id, ownerId } });
    if (row === null) return null;
    return {
      id: row.id,
      ownerId: row.ownerId,
      characterId: row.characterId,
      characterName: row.characterName,
      contentVersionId: row.contentVersionId,
      scenarioTitle: row.scenarioTitle,
      status: statusOf(row.status),
      endingId: row.endingId,
      endingTitle: row.endingTitle,
      turnCount: row.turnCount,
      opening: row.opening,
      state: readState(row.state),
      revealedSceneIds: readSceneIds(row.revealedSceneIds),
      notes: readNotes(row.notes),
      updatedAt: row.updatedAt,
    };
  }

  async listTurns(sessionId: string): Promise<TurnRow[]> {
    const rows = await this.prisma.turn.findMany({
      where: { sessionId },
      orderBy: { seq: "asc" },
    });
    return rows.map((row) => ({
      id: row.id,
      seq: row.seq,
      playerText: row.playerText,
      narrationHint: row.narrationHint,
      narration: row.narration,
      status: row.status === "narrated" ? "narrated" : "resolved",
      attempts: row.attempts,
      record: readTurnRecord(row.resolved),
      revealedSceneIds: readSceneIds(row.revealedSceneIds),
    }));
  }

  /**
   * 턴 잠금을 잡는다 (AP-1). 조건이 붙은 갱신 한 번이므로 동시에 온 요청 가운데 하나만 성공한다.
   */
  async acquireLock(id: string, token: string, now: Date, expiresAt: Date): Promise<boolean> {
    const result = await this.prisma.session.updateMany({
      where: { id, OR: [{ lockToken: null }, { lockExpiresAt: { lte: now } }] },
      data: { lockToken: token, lockExpiresAt: expiresAt },
    });
    return result.count === 1;
  }

  async releaseLock(id: string, token: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id, lockToken: token },
      data: { lockToken: null, lockExpiresAt: null },
    });
  }

  /**
   * 턴을 확정한다 (A-TURN-7). 턴 기록, 세션, (결말이면) 캐릭터가 모두 저장되거나 모두 저장되지 않는다.
   * 잠금이 내 것이 아니면 아무것도 쓰지 않고 false를 돌려준다.
   */
  async commitTurn(commit: TurnCommit, now: Date): Promise<boolean> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.session.updateMany({
          where: { id: commit.sessionId, lockToken: commit.lockToken },
          data: {
            state: toJson(commit.session.state),
            revealedSceneIds: toJson(commit.session.revealedSceneIds),
            status: commit.session.status,
            endingId: commit.session.endingId,
            endingTitle: commit.session.endingTitle,
            turnCount: commit.turn.seq,
            updatedAt: now,
          },
        });
        if (updated.count !== 1) throw new LockLost();

        await tx.turn.create({
          data: {
            id: commit.turn.id,
            sessionId: commit.sessionId,
            seq: commit.turn.seq,
            playerText: commit.turn.playerText,
            narrationHint: commit.turn.narrationHint,
            narration: null,
            status: "resolved",
            attempts: commit.turn.attempts,
            resolved: toJson(commit.turn.record),
            revealedSceneIds: toJson(commit.turn.revealedSceneIds),
            createdAt: now,
          },
        });

        if (commit.character !== null) {
          await tx.character.update({
            where: { id: commit.character.id },
            data: {
              sheet: toJson(commit.character.sheet),
              items: toJson(commit.character.items),
              level: commit.character.sheet.level,
              adventuresCompleted: { increment: 1 },
              updatedAt: now,
            },
          });
        }
      });
      return true;
    } catch (error) {
      if (error instanceof LockLost) return false;
      throw error;
    }
  }

  /** 서술을 붙인다. 턴은 narrated가 된다. */
  async attachNarration(
    turnId: string,
    narration: string,
    sessionId: string,
    now: Date,
  ): Promise<void> {
    await this.prisma.turn.update({
      where: { id: turnId },
      data: { narration, status: "narrated" },
    });
    await this.prisma.session.update({ where: { id: sessionId }, data: { updatedAt: now } });
  }

  /** 모험 중에 주문을 골랐을 때. 잠금이 내 것일 때만 쓴다 (A-SPELL-4). */
  async saveSpellChoice(input: {
    id: string;
    lockToken: string;
    state: GameState;
    notes: SessionNote[];
    now: Date;
  }): Promise<boolean> {
    const result = await this.prisma.session.updateMany({
      where: { id: input.id, lockToken: input.lockToken },
      data: { state: toJson(input.state), notes: toJson(input.notes), updatedAt: input.now },
    });
    return result.count === 1;
  }

  /** 세션을 지운다. 턴 기록이 함께 지워진다 (A-SESS-9). 잠금이 내 것일 때만 지운다. */
  async deleteLocked(id: string, lockToken: string): Promise<boolean> {
    const result = await this.prisma.session.deleteMany({ where: { id, lockToken } });
    return result.count === 1;
  }
}
