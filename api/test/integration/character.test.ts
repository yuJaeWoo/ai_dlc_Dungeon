import type { CharacterDetail, CharacterOptions } from "@aidlc-dungeon/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { TestApp } from "../helpers/app.js";
import { loadBundle } from "../helpers/content.js";
import { fighterInput, wizardInput } from "../helpers/game.js";
import { ops } from "../helpers/gm.js";

const bundle = loadBundle();
let t: TestApp;

beforeEach(async () => {
  t = await TestApp.create();
});
afterEach(async () => {
  await t.close();
});

describe("캐릭터 만들기", () => {
  it("A-AUTH-1, A-CHR-2: 선택지는 로그인 없이 볼 수 있고 지금의 룰 데이터에서 나온다", async () => {
    const options = (await t.get("/character-options")).body as CharacterOptions;
    expect(options.classes.map((cls) => cls.id)).toEqual(
      bundle.options.classes.map((cls) => cls.id),
    );
    expect(options.standardArray).toEqual([15, 14, 13, 12, 10, 8]);
    expect(options.spells.length).toBe(bundle.options.spells.length);
  });

  it("A-CHR-1, A-CHR-7: 엔진이 계산한 캐릭터를 저장하고, LLM을 부르지 않는다", async () => {
    const created = await t.createCharacter();
    expect(created.sheet).toMatchObject({
      name: "브란",
      classId: "fighter",
      level: 1,
      pendingSpellPicks: 0,
    });
    expect(created.sheet.hp).toBe(created.sheet.maxHp);
    expect(created.derived.armorClass).toBe(16);
    expect(created.items.length).toBeGreaterThan(0);
    expect(created).toMatchObject({
      activeSessionId: null,
      adventuresCompleted: 0,
      spellChoice: null,
    });
    expect(t.llm.calls).toHaveLength(0);

    const detail = (await t.get(`/characters/${created.id}`)).body as CharacterDetail;
    expect(detail).toEqual(created);
    expect((await t.get("/characters")).body).toEqual([
      {
        id: created.id,
        name: "브란",
        className: created.sheet.className,
        backgroundName: created.sheet.backgroundName,
        level: 1,
        activeSessionId: null,
      },
    ]);
    expect((await t.get("/characters/nope")).status).toBe(404);
  });

  it("A-CHR-1: 검증 오류는 필드별로 돌려준다", async () => {
    const fields = async (change: object): Promise<string[]> => {
      const response = await t.send("post", "/characters", { ...fighterInput(), ...change });
      expect(response.status).toBe(400);
      const body = response.body as { code: string; fields: { field: string; message: string }[] };
      expect(body.code).toBe("invalid_input");
      expect(body.fields.every((field) => field.message.length > 0)).toBe(true);
      return body.fields.map((field) => field.field);
    };
    expect(await fields({ classId: "bard" })).toContain("classId");
    expect(
      (await fields({ abilities: { str: 18, dex: 13, con: 14, int: 8, wis: 12, cha: 10 } })).join(),
    ).toContain("abilities");
    expect((await fields({ classSkills: ["arcana"] })).join()).toContain("classSkills");
    expect((await t.send("post", "/characters", "문자열")).status).toBe(400);
    expect(await t.prisma.character.count()).toBe(0);
  });

  it("A-CHR-3: 이름의 줄바꿈과 제어 문자는 공백으로 바꾼다", async () => {
    const created = await t.createCharacter(fighterInput("브란\n## 이번 턴\u0000 끝"));
    expect(created.sheet.name).toBe("브란 ## 이번 턴 끝");
    // 글자의 종류는 제한하지 않는다
    expect((await t.createCharacter(fighterInput('"}<script>ⓧ'))).sheet.name).toBe('"}<script>ⓧ');
    expect((await t.send("post", "/characters", fighterInput("  \n "))).status).toBe(400);
  });

  it("A-CHR-4: 캐릭터는 10개까지 만든다", async () => {
    for (let index = 0; index < 10; index += 1)
      await t.createCharacter(fighterInput(`용사 ${index}`));
    const response = await t.send("post", "/characters", fighterInput("열한 번째"));
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: "limit_reached" });
  });

  it("A-CHR-5, A-CHR-6: 고치는 경로와 지우는 경로는 없다", async () => {
    const created = await t.createCharacter();
    expect((await t.send("put", `/characters/${created.id}`, fighterInput("새 이름"))).status).toBe(
      404,
    );
    expect((await t.send("delete", `/characters/${created.id}`)).status).toBe(404);
  });
});

describe("모험 밖의 주문 고르기", () => {
  async function leveledWizard(): Promise<{ character: CharacterDetail; sessionId: string }> {
    const character = await t.createCharacter(wizardInput(bundle));
    const session = await t.startSession(character.id);
    t.llm.rule(ops({ op: "level_up", milestoneId: "past_the_wolf" })).say("한 뼘 더 자랐다.");
    await t.act(session.summary.id, "늑대를 지나친다");
    return { character, sessionId: session.summary.id };
  }

  it("A-SPELL-6: 모험 중이면 캐릭터 쪽에서는 고를 수 없다", async () => {
    const { character } = await leveledWizard();
    const detail = (await t.get(`/characters/${character.id}`)).body as CharacterDetail;
    expect(detail.spellChoice).toBeNull();
    const response = await t.send("post", `/characters/${character.id}/spells`, {
      spellIds: ["sleep"],
    });
    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({ code: "character_busy" });
  });

  it("A-TURN-17, A-SPELL-3, A-SPELL-5, A-SPELL-7: 고르지 않고 끝나면 남은 수가 캐릭터로 옮겨지고 모험 밖에서 고른다", async () => {
    const { character, sessionId } = await leveledWizard();
    // 고를 주문이 남아 있어도 턴은 받는다
    t.llm.rule(ops({ op: "end_session", endingId: "failed" })).say("돌아선다.");
    expect((await t.act(sessionId, "포기한다")).status).toBe(200);

    const detail = (await t.get(`/characters/${character.id}`)).body as CharacterDetail;
    expect(detail.sheet.pendingSpellPicks).toBe(1);
    expect(detail.spellChoice).toMatchObject({ picks: 1, maxSpellLevel: 1 });
    const pick = detail.spellChoice!.candidates[0]!;

    // A-SPELL-2, 3: 모르는 주문, 남은 수 이하
    const known = detail.sheet.spells[0]!.id;
    for (const spellIds of [
      [known],
      ["no_such_spell"],
      [pick.id, detail.spellChoice!.candidates[1]!.id],
      [],
    ]) {
      const bad = await t.send("post", `/characters/${character.id}/spells`, { spellIds });
      expect(bad.status, JSON.stringify(spellIds)).toBe(400);
      expect(bad.body).toMatchObject({ code: "invalid_input" });
    }

    const chosen = await t.send("post", `/characters/${character.id}/spells`, {
      spellIds: [pick.id],
    });
    expect(chosen.status).toBe(201);
    const after = chosen.body as CharacterDetail;
    expect(after.sheet.spells.map((spell) => spell.id)).toContain(pick.id);
    expect(after.sheet.pendingSpellPicks).toBe(0);
    expect(after.spellChoice).toBeNull();

    // A-SPELL-7: 더 고를 것이 없다
    const again = await t.send("post", `/characters/${character.id}/spells`, {
      spellIds: [pick.id],
    });
    expect(again.body).toMatchObject({ code: "no_spell_choice" });
    expect((await t.send("post", "/characters/nope/spells", { spellIds: [pick.id] })).status).toBe(
      404,
    );
  });

  it("A-SPELL-4: 서술이 끊긴 턴이 있거나 끝난 모험에서는 세션에서 고를 수 없다", async () => {
    const { sessionId } = await leveledWizard();
    t.llm.rule(ops({ op: "append_event", text: "x" })).say({ failure: "gm_unavailable" });
    await t.act(sessionId, "둘러본다");
    const pending = await t.send("post", `/sessions/${sessionId}/spells`, { spellIds: ["sleep"] });
    expect(pending.body).toMatchObject({ code: "narration_pending" });

    const bad = await t.send("post", "/sessions/nope/spells", { spellIds: ["sleep"] });
    expect(bad.status).toBe(404);
    expect(
      (await t.prisma.session.findUniqueOrThrow({ where: { id: sessionId } })).lockToken,
    ).toBeNull();
  });

  it("A-SPELL-2: 세션에서 잘못 고르면 필드 오류로 답하고 아무것도 바뀌지 않는다", async () => {
    const { sessionId } = await leveledWizard();
    const bad = await t.send("post", `/sessions/${sessionId}/spells`, {
      spellIds: ["no_such_spell"],
    });
    expect(bad.status).toBe(400);
    const row = await t.prisma.session.findUniqueOrThrow({ where: { id: sessionId } });
    expect(row.notes).toEqual([]);
    expect(row.lockToken).toBeNull();
  });
});
