import type { SessionDetail, SessionSummary } from "@aidlc-dungeon/shared";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { requestText } from "../fakes/fake-llm-client.js";
import { gate, TestApp, until } from "../helpers/app.js";
import { CONTENT_DIR } from "../helpers/content.js";
import { fighterInput } from "../helpers/game.js";
import { ops, output } from "../helpers/gm.js";

let t: TestApp;
let characterId: string;

beforeEach(async () => {
  t = await TestApp.create();
  characterId = (await t.createCharacter()).id;
});
afterEach(async () => {
  await t.close();
});

const start = (body: unknown) => t.send("post", "/sessions", body);
const MILL = "abandoned_mill";

describe("모험 시작", () => {
  it("A-SESS-1: 내 캐릭터와 있는 시나리오여야 한다", async () => {
    for (const body of [
      { characterId: "nope", scenarioId: MILL },
      { characterId, scenarioId: "nope" },
    ]) {
      const response = await start(body);
      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({ code: "not_found" });
    }
    for (const body of [{}, { characterId }, { characterId, scenarioId: MILL, extra: 1 }, "x"]) {
      expect((await start(body)).status).toBe(400);
    }
    expect(t.llm.calls).toHaveLength(0);
    expect(await t.prisma.session.count()).toBe(0);
  });

  it("A-SESS-1: 이미 모험 중인 캐릭터로는 시작할 수 없다", async () => {
    const first = await t.startSession(characterId);
    const response = await start({ characterId, scenarioId: MILL });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: "character_busy" });
    expect(t.llm.callsOf("narrate")).toHaveLength(1);

    const characters = (await t.get("/characters")).body as { activeSessionId: string | null }[];
    expect(characters[0]?.activeSessionId).toBe(first.summary.id);
  });

  it("A-SESS-2: 지금의 룰과 맞지 않는 캐릭터로는 시작할 수 없다", async () => {
    const row = await t.prisma.character.findUniqueOrThrow({ where: { id: characterId } });
    for (const change of [
      { classId: "bard" },
      { level: 9 },
      { spells: [{ id: "wish", name: "소원", level: 9 }] },
    ]) {
      await t.prisma.character.update({
        where: { id: characterId },
        data: { sheet: { ...(row.sheet as object), ...change } },
      });
      const response = await start({ characterId, scenarioId: MILL });
      expect(response.status, JSON.stringify(change)).toBe(409);
      expect(response.body).toMatchObject({ code: "character_incompatible" });
    }
    expect(t.llm.calls).toHaveLength(0);
  });

  it("A-SESS-3, A-SESS-5: 첫 상태는 엔진이 만들고, 첫 장면은 판정자를 거치지 않는다", async () => {
    const session = await t.startSession(characterId);
    expect(session.state.location).toEqual({ id: "mill_yard", name: "방앗간 앞마당" });
    expect(session.state.character.hp).toBe(session.state.character.maxHp);
    expect(session.state.inventory.length).toBeGreaterThan(0);
    expect(session.summary).toMatchObject({
      status: "active",
      turnCount: 0,
      endingTitle: null,
      characterName: "브란",
    });
    expect(session.pendingTurnId).toBeNull();
    expect(session.spellChoice).toBeNull();

    expect(t.llm.callsOf("adjudicate")).toHaveLength(0);
    const opening = requestText(t.llm.callsOf("narrate")[0]!.request);
    expect(opening).toContain('{"opening":true}');
    expect(opening).toContain("# 장면: 방앗간");
    expect(opening).not.toContain("## 비밀");
    expect(t.llm.calls[0]?.apiKey).toBe("test-env-key-0000000000");

    const row = await t.prisma.session.findUniqueOrThrow({ where: { id: session.summary.id } });
    expect(row.revealedSceneIds).toEqual(["mill"]);
    expect(await t.prisma.contentVersion.count({ where: { id: row.contentVersionId } })).toBe(1);
  });

  it("A-SESS-4: 첫 장면의 서술이 실패하면 세션은 만들어지지 않는다", async () => {
    const cases = [
      [{ failure: "gm_unavailable" as const, after: "방앗간" }, 503, "gm_unavailable"],
      [{ failure: "key_invalid" as const }, 400, "key_invalid"],
      [{ failure: "key_limit" as const }, 503, "gm_unavailable"],
      [{ failure: "gm_declined" as const }, 503, "gm_unavailable"],
      [{ failure: "internal" as const }, 500, "internal"],
      ["", 503, "gm_unavailable"],
    ] as const;
    for (const [step, status, code] of cases) {
      t.llm.say(step);
      const response = await start({ characterId, scenarioId: MILL });
      expect(response.status).toBe(status);
      expect(response.body).toMatchObject({ code });
    }
    expect(await t.prisma.session.count()).toBe(0);
    // 실패한 뒤에 다시 시작할 수 있다
    expect((await t.startSession(characterId)).summary.status).toBe("active");
  });

  it("A-SESS-1: 서술을 받는 사이에 같은 캐릭터로 시작된 세션이 있으면 하나만 남는다", async () => {
    const door = gate();
    t.llm.say({ text: "첫 번째 시작.", gate: door.promise }, "두 번째 시작.");
    const first = start({ characterId, scenarioId: MILL }).then((response) => response);
    await until(() => t.llm.callsOf("narrate").length === 1);
    const second = await start({ characterId, scenarioId: MILL });
    expect(second.status).toBe(201);
    door.open();
    const late = await first;
    expect(late.status).toBe(409);
    expect(late.body).toMatchObject({ code: "character_busy" });
    expect(await t.prisma.session.count()).toBe(1);
  });

  it("A-SESS-11: 세션은 완료된 것을 포함해 50개까지다", async () => {
    const session = await t.startSession(characterId);
    const row = await t.prisma.session.findUniqueOrThrow({ where: { id: session.summary.id } });
    await t.prisma.session.update({ where: { id: row.id }, data: { status: "completed" } });
    for (let index = 0; index < 49; index += 1) {
      await t.prisma.session.create({
        data: { ...row, id: `copy-${index}`, status: "completed" } as never,
      });
    }
    const response = await start({ characterId, scenarioId: MILL });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: "limit_reached" });

    expect((await t.send("delete", "/sessions/copy-0")).status).toBe(204);
    expect((await t.startSession(characterId)).summary.status).toBe("active");
  });
});

describe("목록, 열기, 지우기", () => {
  it("A-SESS-7: 목록은 최근에 바뀐 것부터다", async () => {
    const other = await t.createCharacter(fighterInput("도르"));
    const a = await t.startSession(characterId);
    t.clock.advance(1000);
    const b = await t.startSession(other.id);
    const list = (await t.get("/sessions")).body as SessionSummary[];
    expect(list.map((item) => item.id)).toEqual([b.summary.id, a.summary.id]);
    expect(list[0]).toMatchObject({
      characterName: "도르",
      scenarioTitle: "버려진 방앗간",
      status: "active",
    });
    expect((await t.get("/sessions/nope")).status).toBe(404);
  });

  it("A-SESS-8: 처리 중인 턴이 있으면 지울 수 없다", async () => {
    const id = (await t.startSession(characterId)).summary.id;
    const door = gate();
    t.llm.rule(output()).say({ text: "문이 열린다.", gate: door.promise });
    const turn = t.act(id, "문을 연다");
    void turn.catch(() => undefined);
    await until(() => t.llm.callsOf("narrate").length === 2);

    const blocked = await t.send("delete", `/sessions/${id}`);
    expect(blocked.status).toBe(409);
    expect(blocked.body).toMatchObject({ code: "turn_in_progress" });
    door.open();
    await turn;

    expect((await t.send("delete", `/sessions/${id}`)).status).toBe(204);
    expect((await t.get(`/sessions/${id}`)).status).toBe(404);
    expect(await t.prisma.turn.count()).toBe(0);
    expect((await t.send("delete", `/sessions/${id}`)).status).toBe(404);
    // 캐릭터는 다시 모험을 시작할 수 있다
    expect((await t.startSession(characterId)).summary.status).toBe("active");
  });

  it("A-CONTENT-9: 콘텐츠를 읽지 못하는 세션은 이어 할 수 없지만 지울 수는 있다", async () => {
    const id = (await t.startSession(characterId)).summary.id;
    await t.prisma.session
      .update({ where: { id }, data: { contentVersionId: "gone" } })
      .catch(async () => {
        // 참조 제약이 있으면 묶음의 내용을 망가뜨린다
        const row = await t.prisma.session.findUniqueOrThrow({ where: { id } });
        await t.prisma.contentVersion.update({
          where: { id: row.contentVersionId },
          data: { scenario: { broken: true } },
        });
      });
    // 메모리에 둔 묶음을 쓰지 않는 새 앱이라고 치고, 저장소에서 다시 읽게 한다
    const store = t.app.get((await import("../../src/content/content.store.js")).ContentStore);
    (store as unknown as { cache: Map<string, unknown> }).cache.clear();

    const turn = await t.act(id, "문을 연다");
    expect(turn.status).toBe(500);
    expect((await t.get(`/sessions/${id}`)).status).toBe(500);
    expect((await t.send("delete", `/sessions/${id}`)).status).toBe(204);
  });

  it("A-TURN-17: 지난 턴의 서술이 다음 판정자의 맥락에 들어간다", async () => {
    const id = (await t.startSession(characterId)).summary.id;
    t.llm
      .rule(ops({ op: "append_event", text: "늑대와 눈이 마주쳤다." }))
      .say("늑대가 고개를 든다.");
    await t.act(id, "휘파람을 분다");
    t.llm.rule(output()).say("늑대가 으르렁댄다.");
    await t.act(id, "한 발 다가선다");
    const text = requestText(t.llm.callsOf("adjudicate")[1]!.request);
    expect(text).toContain("늑대가 고개를 든다.");
    expect(text).toContain("휘파람을 분다");
    expect(text).toContain("늑대와 눈이 마주쳤다.");
    const detail = (await t.get(`/sessions/${id}`)).body as SessionDetail;
    expect(detail.summary.turnCount).toBe(2);
  });
});

describe("시나리오 목록", () => {
  it("A-AUTH-1: 로그인 없이 볼 수 있다", async () => {
    const response = await t.get("/scenarios");
    expect(response.status).toBe(200);
    expect(response.body).toEqual([expect.objectContaining({ id: MILL, title: "버려진 방앗간" })]);
  });
});

describe("콘텐츠가 바뀐 뒤", () => {
  it("A-CONTENT-6, A-CONTENT-7: 진행 중인 세션은 시작할 때의 묶음으로, 새 세션은 가장 최근의 묶음으로 간다", async () => {
    const old = await t.startSession(characterId);

    // 시나리오 파일을 고치고 서버를 다시 띄운다
    const dir = mkdtempSync(join(tmpdir(), "aidlc-dungeon-content-"));
    cpSync(CONTENT_DIR, dir, { recursive: true });
    const file = join(dir, "scenarios", "abandoned-mill.yaml");
    writeFileSync(file, readFileSync(file, "utf8").replace("늦가을, 산자락의", "초겨울, 산자락의"));
    const restarted = await TestApp.create({ sameDatabaseAs: t, env: { CONTENT_DIR: dir } });
    try {
      expect(await restarted.prisma.contentVersion.count()).toBe(2);

      // 진행 중인 세션: 옛 글로 판정한다
      restarted.llm.rule(output()).say("바람이 분다.");
      await restarted.act(old.summary.id, "둘러본다");
      const oldRequest = requestText(restarted.llm.callsOf("adjudicate")[0]!.request);
      expect(oldRequest).toContain("늦가을, 산자락의");
      expect(oldRequest).not.toContain("초겨울, 산자락의");

      // 새 세션: 새 글로 시작한다
      const other = await restarted.createCharacter(fighterInput("도윤"));
      const fresh = await restarted.startSession(other.id);
      expect(requestText(restarted.llm.callsOf("narrate").at(-1)!.request)).toContain(
        "초겨울, 산자락의",
      );
      restarted.llm.rule(output()).say("눈발이 날린다.");
      await restarted.act(fresh.summary.id, "둘러본다");
      expect(requestText(restarted.llm.callsOf("adjudicate").at(-1)!.request)).toContain(
        "초겨울, 산자락의",
      );

      const rows = await restarted.prisma.session.findMany({ orderBy: { createdAt: "asc" } });
      expect(rows).toHaveLength(2);
      expect(rows[0]?.contentVersionId).not.toBe(rows[1]?.contentVersionId);
    } finally {
      await restarted.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
