import { toCarriedCharacter } from "@aidlc-dungeon/engine";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AuthSessionRepository } from "../../src/persistence/auth-session.repository.js";
import { CharacterRepository } from "../../src/persistence/character.repository.js";
import { ContentVersionRepository } from "../../src/persistence/content-version.repository.js";
import { CredentialRepository } from "../../src/persistence/credential.repository.js";
import { StoredDataError } from "../../src/persistence/json-columns.js";
import type { NewSession, TurnCommit } from "../../src/persistence/records.js";
import { SessionRepository } from "../../src/persistence/session.repository.js";
import { UserRepository } from "../../src/persistence/user.repository.js";
import { loadBundle } from "../helpers/content.js";
import { createTestDb, type TestDb } from "../helpers/db.js";
import { initialState, makeCharacter } from "../helpers/game.js";
import { sampleRecord } from "../helpers/records.js";

const bundle = loadBundle();
const T0 = new Date("2026-12-16T00:00:00Z");
const later = (minutes: number): Date => new Date(T0.getTime() + minutes * 60_000);

let db: TestDb;
let users: UserRepository;
let authSessions: AuthSessionRepository;
let credentials: CredentialRepository;
let characters: CharacterRepository;
let sessions: SessionRepository;
let contents: ContentVersionRepository;

beforeEach(async () => {
  db = await createTestDb();
  users = new UserRepository(db.prisma);
  authSessions = new AuthSessionRepository(db.prisma);
  credentials = new CredentialRepository(db.prisma);
  characters = new CharacterRepository(db.prisma);
  sessions = new SessionRepository(db.prisma);
  contents = new ContentVersionRepository(db.prisma);
  await users.upsertByProvider({
    newId: "u1",
    provider: "kakao",
    providerUserId: "100",
    displayName: "하나",
    now: T0,
  });
  await users.upsertByProvider({
    newId: "u2",
    provider: "kakao",
    providerUserId: "200",
    displayName: "둘",
    now: T0,
  });
});

afterEach(async () => {
  await db.close();
});

async function addCharacter(id: string, ownerId: string): Promise<void> {
  await characters.create({ id, ownerId, ...makeCharacter(bundle), now: T0 });
}

function newSession(id: string, ownerId: string, characterId: string): NewSession {
  return {
    id,
    ownerId,
    characterId,
    characterName: "브란",
    contentVersionId: bundle.id,
    scenarioTitle: bundle.scenarioFile.title,
    opening: "방앗간 앞에 선다.",
    state: initialState(bundle),
    revealedSceneIds: ["mill"],
  };
}

function commit(
  sessionId: string,
  lockToken: string,
  seq: number,
  overrides: Partial<TurnCommit> = {},
): TurnCommit {
  return {
    sessionId,
    lockToken,
    turn: {
      id: `${sessionId}-t${seq}`,
      seq,
      playerText: "문을 살핀다",
      narrationHint: "문은 낡았다.",
      attempts: 1,
      record: sampleRecord(),
      revealedSceneIds: ["mill"],
    },
    session: {
      state: initialState(bundle),
      revealedSceneIds: ["mill"],
      status: "active",
      endingId: null,
      endingTitle: null,
    },
    character: null,
    ...overrides,
  };
}

describe("PrismaService", () => {
  it("AP-19: WAL, 외래 키 검사, 잠금 대기를 켠다", async () => {
    const journal =
      await db.prisma.$queryRawUnsafe<{ journal_mode: string }[]>("PRAGMA journal_mode");
    const foreign =
      await db.prisma.$queryRawUnsafe<{ foreign_keys: bigint | number }[]>("PRAGMA foreign_keys");
    const busy =
      await db.prisma.$queryRawUnsafe<{ timeout: bigint | number }[]>("PRAGMA busy_timeout");
    expect(journal[0]?.journal_mode).toBe("wal");
    expect(Number(foreign[0]?.foreign_keys)).toBe(1);
    expect(Number(busy[0]?.timeout)).toBe(5000);
    expect(await db.prisma.ping()).toBe(true);
  });
});

describe("사용자와 로그인 세션", () => {
  it("A-AUTH-4: 같은 제공자의 사용자는 한 번만 만들어지고 이름은 맞춰진다", async () => {
    const again = await users.upsertByProvider({
      newId: "other",
      provider: "kakao",
      providerUserId: "100",
      displayName: "하나둘",
      now: later(1),
    });
    expect(again).toEqual({ id: "u1", displayName: "하나둘" });
    expect(await users.findById("u1")).toEqual({ id: "u1", displayName: "하나둘" });
    expect(await users.findById("none")).toBeNull();
  });

  it("AP-14: 살아 있는 세션만 사용자를 돌려주고, 만료된 세션은 지운다", async () => {
    await authSessions.create({ tokenHash: "h1", userId: "u1", expiresAt: later(10), now: T0 });
    expect(await authSessions.findUser("h1", later(5))).toEqual({ id: "u1", displayName: "하나" });
    expect(await authSessions.findUser("nope", later(5))).toBeNull();
    expect(await authSessions.findUser("h1", later(10))).toBeNull();
    expect(await db.prisma.authSession.count()).toBe(0);
  });

  it("AP-14: 로그아웃과 만료 정리", async () => {
    await authSessions.create({ tokenHash: "h1", userId: "u1", expiresAt: later(10), now: T0 });
    await authSessions.create({ tokenHash: "h2", userId: "u1", expiresAt: later(1), now: T0 });
    await authSessions.deleteExpired(later(5));
    expect(await db.prisma.authSession.count()).toBe(1);
    await authSessions.delete("h1");
    await authSessions.delete("h1");
    expect(await db.prisma.authSession.count()).toBe(0);
  });
});

describe("API 키의 저장", () => {
  it("A-CRED-5: 사용자마다 하나를 두고, 바꾸고, 지운다", async () => {
    expect(await credentials.find("u1")).toBeNull();
    await credentials.save("u1", { ciphertext: "c1", last4: "ab12" }, T0);
    await credentials.save("u1", { ciphertext: "c2", last4: "cd34" }, later(1));
    expect(await credentials.find("u1")).toEqual({ ciphertext: "c2", last4: "cd34" });
    expect(await credentials.find("u2")).toBeNull();
    await credentials.delete("u1");
    expect(await credentials.find("u1")).toBeNull();
  });
});

describe("캐릭터", () => {
  it("A-AUTH-2, A-AUTH-3: 주인의 것만 찾는다", async () => {
    await addCharacter("c1", "u1");
    expect((await characters.findOwned("u1", "c1"))?.sheet.name).toBe("브란");
    expect(await characters.findOwned("u2", "c1")).toBeNull();
    expect(await characters.listByOwner("u2")).toEqual([]);
    expect(await characters.listByOwner("u1")).toEqual([
      { id: "c1", name: "브란", className: "전사", backgroundName: "병사", level: 1 },
    ]);
    expect(await characters.countByOwner("u1")).toBe(1);
  });

  it("AP-19: 저장한 시트와 소지품이 그대로 돌아온다", async () => {
    const made = makeCharacter(bundle);
    await addCharacter("c1", "u1");
    const read = await characters.findOwned("u1", "c1");
    expect(read?.sheet).toEqual(made.sheet);
    expect(read?.items).toEqual(made.items);
    expect(read?.adventuresCompleted).toBe(0);
  });

  it("AP-19: 모양이 틀린 JSON은 저장소 밖으로 나가지 않는다", async () => {
    await addCharacter("c1", "u1");
    await db.prisma.character.update({ where: { id: "c1" }, data: { sheet: { name: "깨진 값" } } });
    await expect(characters.findOwned("u1", "c1")).rejects.toBeInstanceOf(StoredDataError);
  });
});

describe("콘텐츠 묶음", () => {
  it("A-CONTENT-5: 저장된 묶음은 다시 넣어도 바뀌지 않는다", async () => {
    const record = {
      id: "v1",
      scenarioId: "s",
      scenarioTitle: "제목",
      ruleText: "처음",
      rulesData: { a: 1 },
      scenario: { b: 2 },
    };
    await contents.saveIfAbsent(record, T0);
    await contents.saveIfAbsent({ ...record, ruleText: "나중" }, later(1));
    expect(await contents.find("v1")).toEqual({
      id: "v1",
      scenarioId: "s",
      ruleText: "처음",
      rulesData: { a: 1 },
      scenario: { b: 2 },
    });
    expect(await contents.find("v2")).toBeNull();
  });
});

describe("세션", () => {
  beforeEach(async () => {
    await addCharacter("c1", "u1");
    await addCharacter("c2", "u1");
  });

  it("A-SESS-1: 캐릭터 하나에 진행 중인 세션은 하나다", async () => {
    expect(await sessions.create(newSession("s1", "u1", "c1"), T0)).toBe(true);
    expect(await sessions.create(newSession("s2", "u1", "c1"), T0)).toBe(false);
    expect(await sessions.create(newSession("s3", "u1", "c2"), T0)).toBe(true);
    expect(await sessions.countByOwner("u1")).toBe(2);
    expect(await sessions.activeByCharacter("u1")).toEqual(
      new Map([
        ["c1", "s1"],
        ["c2", "s3"],
      ]),
    );
  });

  it("A-SESS-1: 완료된 세션이 있어도 새 세션을 시작할 수 있다", async () => {
    await sessions.create(newSession("s1", "u1", "c1"), T0);
    await sessions.acquireLock("s1", "k", T0, later(3));
    await sessions.commitTurn(
      commit("s1", "k", 1, {
        session: {
          state: initialState(bundle),
          revealedSceneIds: ["mill"],
          status: "completed",
          endingId: "failed",
          endingTitle: "실패",
        },
      }),
      later(1),
    );
    expect(await sessions.create(newSession("s2", "u1", "c1"), later(2))).toBe(true);
  });

  it("A-AUTH-2, A-AUTH-3: 주인의 것만 찾는다", async () => {
    await sessions.create(newSession("s1", "u1", "c1"), T0);
    const found = await sessions.findOwned("u1", "s1");
    expect(found).toMatchObject({
      id: "s1",
      status: "active",
      turnCount: 0,
      opening: "방앗간 앞에 선다.",
      revealedSceneIds: ["mill"],
      notes: [],
    });
    expect(found?.state).toEqual(initialState(bundle));
    expect(await sessions.findOwned("u2", "s1")).toBeNull();
    expect(await sessions.listByOwner("u2")).toEqual([]);
    expect((await sessions.listByOwner("u1")).map((row) => row.id)).toEqual(["s1"]);
  });

  it("AP-1: 잠금은 하나만 잡고, 풀리거나 만료돼야 다시 잡힌다", async () => {
    await sessions.create(newSession("s1", "u1", "c1"), T0);
    const both = await Promise.all([
      sessions.acquireLock("s1", "a", T0, later(3)),
      sessions.acquireLock("s1", "b", T0, later(3)),
    ]);
    expect(both.filter(Boolean)).toHaveLength(1);
    const holder = both[0] ? "a" : "b";
    const other = both[0] ? "b" : "a";

    // 남의 토큰으로는 풀리지 않는다
    await sessions.releaseLock("s1", other);
    expect(await sessions.acquireLock("s1", "c", later(1), later(4))).toBe(false);
    // 3분이 지나면 다음 요청이 가져간다
    expect(await sessions.acquireLock("s1", "c", later(3), later(6))).toBe(true);
    // 가져간 뒤에는 앞선 주인이 풀 수 없다
    await sessions.releaseLock("s1", holder);
    expect(await sessions.acquireLock("s1", "d", later(4), later(7))).toBe(false);
    await sessions.releaseLock("s1", "c");
    expect(await sessions.acquireLock("s1", "d", later(4), later(7))).toBe(true);
    expect(await sessions.acquireLock("missing", "x", T0, later(3))).toBe(false);
  });

  it("A-TURN-7: 확정은 턴 기록과 세션을 한 번에 저장한다", async () => {
    await sessions.create(newSession("s1", "u1", "c1"), T0);
    await sessions.acquireLock("s1", "k", T0, later(3));
    const next = initialState(bundle);
    next.world.locationId = "mill_ground";
    expect(
      await sessions.commitTurn(
        commit("s1", "k", 1, {
          session: {
            state: next,
            revealedSceneIds: ["mill"],
            status: "active",
            endingId: null,
            endingTitle: null,
          },
        }),
        later(1),
      ),
    ).toBe(true);

    const session = await sessions.findOwned("u1", "s1");
    expect(session?.turnCount).toBe(1);
    expect(session?.state.world.locationId).toBe("mill_ground");
    expect(session?.updatedAt).toEqual(later(1));
    const turns = await sessions.listTurns("s1");
    expect(turns).toHaveLength(1);
    expect(turns[0]).toMatchObject({
      seq: 1,
      status: "resolved",
      narration: null,
      attempts: 1,
      record: sampleRecord(),
    });
  });

  it("AP-1, A-TURN-7: 잠금이 내 것이 아니면 아무것도 쓰지 않는다", async () => {
    await sessions.create(newSession("s1", "u1", "c1"), T0);
    await sessions.acquireLock("s1", "k", T0, later(3));
    expect(await sessions.commitTurn(commit("s1", "stale", 1), later(1))).toBe(false);
    expect(await sessions.listTurns("s1")).toEqual([]);
    expect((await sessions.findOwned("u1", "s1"))?.turnCount).toBe(0);
  });

  it("A-TURN-7: 도중에 실패하면 세션의 갱신도 되돌린다", async () => {
    await sessions.create(newSession("s1", "u1", "c1"), T0);
    await sessions.acquireLock("s1", "k", T0, later(3));
    await sessions.commitTurn(commit("s1", "k", 1), later(1));
    // 같은 번호의 턴을 다시 넣으면 유일 제약에 걸린다
    const moved = initialState(bundle);
    moved.world.locationId = "mill_ground";
    const duplicate = commit("s1", "k", 1, {
      session: {
        state: moved,
        revealedSceneIds: ["mill"],
        status: "completed",
        endingId: "failed",
        endingTitle: "실패",
      },
    });
    duplicate.turn.id = "another";
    await expect(sessions.commitTurn(duplicate, later(2))).rejects.toThrow();
    const session = await sessions.findOwned("u1", "s1");
    expect(session).toMatchObject({ status: "active", endingId: null });
    expect(session?.state.world.locationId).toBe("mill_yard");
  });

  it("A-CARRY-5: 결말의 확정은 캐릭터의 반영까지 한 번에 저장한다", async () => {
    await sessions.create(newSession("s1", "u1", "c1"), T0);
    await sessions.acquireLock("s1", "k", T0, later(3));
    const state = initialState(bundle);
    state.character.level = 2;
    state.character.hp = 3;
    const carried = toCarriedCharacter(state);
    await sessions.commitTurn(
      commit("s1", "k", 1, {
        session: {
          state,
          revealedSceneIds: ["mill"],
          status: "completed",
          endingId: "rescued",
          endingTitle: "구출",
        },
        character: { id: "c1", sheet: carried.sheet, items: carried.items },
      }),
      later(1),
    );
    const character = await characters.findOwned("u1", "c1");
    expect(character).toMatchObject({ adventuresCompleted: 1, sheet: { level: 2 } });
    expect(character?.sheet.hp).toBe(character?.sheet.maxHp);
    expect((await characters.listByOwner("u1"))[0]?.level).toBe(2);
    expect(await sessions.findOwned("u1", "s1")).toMatchObject({
      status: "completed",
      endingId: "rescued",
      endingTitle: "구출",
    });
    expect(await sessions.activeByCharacter("u1")).toEqual(new Map());
  });

  it("A-TURN-10: 서술을 붙이면 턴이 narrated가 된다", async () => {
    await sessions.create(newSession("s1", "u1", "c1"), T0);
    await sessions.acquireLock("s1", "k", T0, later(3));
    await sessions.commitTurn(commit("s1", "k", 1), later(1));
    await sessions.attachNarration("s1-t1", "문은 꿈쩍도 하지 않는다.", "s1", later(2));
    expect((await sessions.listTurns("s1"))[0]).toMatchObject({
      status: "narrated",
      narration: "문은 꿈쩍도 하지 않는다.",
    });
  });

  it("A-SPELL-4: 주문 고르기의 저장도 잠금이 내 것일 때만 된다", async () => {
    await sessions.create(newSession("s1", "u1", "c1"), T0);
    await sessions.acquireLock("s1", "k", T0, later(3));
    const state = initialState(bundle);
    const notes = [{ afterSeq: 0, text: "새 주문을 배웠다." }];
    expect(
      await sessions.saveSpellChoice({ id: "s1", lockToken: "x", state, notes, now: later(1) }),
    ).toBe(false);
    expect(
      await sessions.saveSpellChoice({ id: "s1", lockToken: "k", state, notes, now: later(1) }),
    ).toBe(true);
    expect((await sessions.findOwned("u1", "s1"))?.notes).toEqual(notes);
  });

  it("A-SESS-8, A-SESS-9: 세션을 지우면 턴 기록이 함께 사라지고, 잠금이 없으면 지우지 못한다", async () => {
    await sessions.create(newSession("s1", "u1", "c1"), T0);
    await sessions.acquireLock("s1", "k", T0, later(3));
    await sessions.commitTurn(commit("s1", "k", 1), later(1));
    expect(await sessions.deleteLocked("s1", "other")).toBe(false);
    expect(await sessions.deleteLocked("s1", "k")).toBe(true);
    expect(await db.prisma.turn.count()).toBe(0);
    expect(await sessions.findOwned("u1", "s1")).toBeNull();
    // 캐릭터는 그대로다
    expect(await characters.findOwned("u1", "c1")).not.toBeNull();
  });

  it("AP-19: 모양이 틀린 상태와 턴 기록은 저장소 밖으로 나가지 않는다", async () => {
    await sessions.create(newSession("s1", "u1", "c1"), T0);
    await sessions.acquireLock("s1", "k", T0, later(3));
    await sessions.commitTurn(commit("s1", "k", 1), later(1));
    await db.prisma.turn.updateMany({ data: { resolved: { broken: true } } });
    await expect(sessions.listTurns("s1")).rejects.toBeInstanceOf(StoredDataError);
    await db.prisma.session.updateMany({ data: { state: { broken: true } } });
    await expect(sessions.findOwned("u1", "s1")).rejects.toBeInstanceOf(StoredDataError);
  });
});
