import { describe, expect, it } from "vitest";
import { toPublicRolls } from "../src/visible/rolls.js";
import { toPlayerVisible } from "../src/visible/state.js";
import type { GameState } from "../src/types.js";
import {
  attack,
  CHARACTER,
  newState,
  npcAttack,
  resolveOk,
  ruling,
  scenario,
  skillCheck,
  WOLF,
} from "./fixtures/index.js";
import { rule } from "./helpers.js";

const RATIONALE = "숨겨야-하는-근거-문장";
const SENTINEL = "새어-나가면-안-되는-값";

function fight(): ReturnType<typeof resolveOk> {
  return resolveOk(
    newState(),
    ruling({
      rationale: RATIONALE,
      operations: [{ op: "append_event", text: "늑대와 싸웠다." }],
      checks: [
        skillCheck({ difficulty: 20 }),
        attack({ onSuccess: [{ op: "damage", target: WOLF, amount: { weaponItemId: "item-1" } }] }),
        npcAttack({ onSuccess: [{ op: "damage", target: CHARACTER, amount: { dice: "2d4+2" } }] }),
      ],
    }),
    [12, 15, 5, 17, 3, 4],
  );
}

describe("화면용 굴림", () => {
  it(rule("HIDE-1", "난이도와 방어도는 화면용 굴림에 들어가지 않는다"), () => {
    const resolved = fight();
    const rolls = toPublicRolls(resolved.rolls, scenario);
    expect(rolls[0]).toEqual({
      kind: "test",
      label: "근력(운동) 판정",
      actor: "character",
      actorName: null,
      mode: "normal",
      dice: [12],
      kept: 12,
      modifier: 4,
      total: 16,
      outcome: "failure",
    });
    for (const roll of rolls) {
      expect(Object.keys(roll)).not.toContain("target");
      expect(Object.keys(roll)).not.toContain("checkType");
    }
    expect(rolls[2]).toEqual({
      kind: "amount",
      purpose: "damage",
      sides: 8,
      dice: [5],
      modifier: 2,
      total: 7,
      critical: false,
    });
  });

  it(rule("HIDE-10", "피해의 굴림에는 면 수가 들어가고 굴린 식은 들어가지 않는다"), () => {
    const rolls = toPublicRolls(fight().rolls, scenario);
    const amounts = rolls.filter((roll) => roll.kind === "amount");
    expect(amounts.map((roll) => roll.sides)).toEqual([8, 4]);
    for (const roll of amounts) {
      expect(Object.keys(roll)).not.toContain("expression");
      expect(Object.keys(roll)).not.toContain("operationRef");
    }
  });

  it(rule("HIDE-2", "NPC의 굴림은 눈과 결과만 보이고 수정치와 합계는 보이지 않는다"), () => {
    const rolls = toPublicRolls(fight().rolls, scenario);
    expect(rolls[3]).toEqual({
      kind: "test",
      label: "늑대의 물어뜯기",
      actor: "npc",
      actorName: "굶주린 늑대",
      mode: "normal",
      dice: [17],
      kept: 17,
      modifier: null,
      total: null,
      outcome: "success",
    });
  });

  it(rule("HIDE-3", "판정의 근거는 화면용 값 어디에도 들어가지 않는다"), () => {
    const resolved = fight();
    expect(JSON.stringify(resolved)).toContain(RATIONALE);
    const visible = JSON.stringify([
      toPublicRolls(resolved.rolls, scenario),
      toPlayerVisible(resolved.nextState, scenario),
    ]);
    expect(visible).not.toContain(RATIONALE);
  });

  it(rule("HIDE-8", "건너뛴 판정은 화면용 굴림으로 바꾸지 않는다"), () => {
    const resolved = resolveOk(
      newState(),
      ruling({
        checks: [attack({ onSuccess: [{ op: "damage", target: WOLF, amount: 11 }] }), npcAttack()],
      }),
      [15],
    );
    expect(resolved.rolls).toHaveLength(2);
    const rolls = toPublicRolls(resolved.rolls, scenario);
    expect(rolls).toHaveLength(1);
    expect(rolls[0]).toMatchObject({ label: "장검 공격" });
  });

  it("돌려준 값은 원본과 배열을 공유하지 않는다", () => {
    const resolved = fight();
    const rolls = toPublicRolls(resolved.rolls, scenario);
    rolls[0]!.dice.push(99);
    expect(resolved.rolls[0]).toMatchObject({ dice: [12] });
  });
});

describe("플레이어에게 보이는 상태", () => {
  it(rule("HIDE-4", "NPC의 HP와 방어도는 들어가지 않는다"), () => {
    const visible = toPlayerVisible(fight().nextState, scenario);
    expect(visible.npcs).toEqual([{ id: "wolf", name: "굶주린 늑대", attitude: "hostile" }]);
  });

  it(rule("HIDE-5", "만나지 않은 NPC는 들어가지 않는다"), () => {
    expect(toPlayerVisible(newState(), scenario).npcs).toEqual([]);
    const met = resolveOk(
      newState(),
      ruling({ operations: [{ op: "meet_npc", npcId: "miller" }] }),
    );
    expect(toPlayerVisible(met.nextState, scenario).npcs.map((npc) => npc.id)).toEqual(["miller"]);
  });

  it(rule("HIDE-6", "보이지 않는 표지는 들어가지 않는다"), () => {
    const changed = resolveOk(
      newState(),
      ruling({ operations: [{ op: "set_flag", key: "alarm", value: 2 }] }),
    );
    expect(toPlayerVisible(changed.nextState, scenario).progress).toEqual([
      { key: "herbalist_rescued", label: "약초꾼 구출", value: false },
      { key: "cellar_door", label: "지하실 문", value: "locked" },
    ]);
  });

  it(
    rule("HIDE-7", "사건 기록, 쓰인 레벨 상승 지점, 결말의 id는 들어가지 않고 끝났는지만 들어간다"),
    () => {
      const ended = resolveOk(
        newState(),
        ruling({
          operations: [
            { op: "append_event", text: "비밀스러운-사건-기록" },
            { op: "level_up", milestoneId: "wolf_slain" },
            { op: "end_session", endingId: "fled" },
          ],
        }),
      );
      const visible = toPlayerVisible(ended.nextState, scenario);
      expect(visible.ended).toBe(true);
      expect(toPlayerVisible(newState(), scenario).ended).toBe(false);
      const text = JSON.stringify(visible);
      expect(text).not.toContain("비밀스러운-사건-기록");
      expect(text).not.toContain("wolf_slain");
      expect(text).not.toContain("fled");
      expect(Object.keys(visible).sort()).toEqual([
        "character",
        "derived",
        "ended",
        "inventory",
        "location",
        "npcs",
        "progress",
      ]);
    },
  );

  it(rule("HIDE-9", "화면용 시트는 하위 유형의 이름과 고를 주문의 수를 담는다"), () => {
    const state = newState("wizard");
    state.character.subclassName = "방출술사";
    state.character.pendingSpellPicks = 2;
    const visible = toPlayerVisible(state, scenario);
    expect(visible.character).toEqual(state.character);
    expect(visible.character).not.toBe(state.character);
  });

  it(rule("HIDE-9", "내부 상태에 필드가 늘어도 화면용 값으로 새어 나가지 않는다"), () => {
    const state = fight().nextState;
    // 미래에 내부 타입에 필드가 늘어난 상황을 흉내 낸다
    const tainted = structuredClone(state) as GameState & Record<string, unknown>;
    const mark = (target: object): void => {
      (target as Record<string, unknown>).secret = SENTINEL;
    };
    mark(tainted);
    mark(tainted.character);
    mark(tainted.character.abilities);
    for (const resource of tainted.character.resources) mark(resource);
    for (const item of tainted.inventory) {
      mark(item);
      if (item.weapon !== undefined) mark(item.weapon);
      if (item.armor !== undefined) mark(item.armor);
      if (item.shield !== undefined) mark(item.shield);
    }
    mark(tainted.world);
    for (const npc of Object.values(tainted.world.npcs)) mark(npc);
    for (const event of tainted.world.events) mark(event);

    const taintedScenario = structuredClone(scenario) as typeof scenario & Record<string, unknown>;
    mark(taintedScenario);
    for (const npc of taintedScenario.npcs) mark(npc);
    for (const flag of taintedScenario.flags) mark(flag);
    for (const location of taintedScenario.locations) mark(location);

    expect(JSON.stringify(tainted)).toContain(SENTINEL);
    expect(JSON.stringify(toPlayerVisible(tainted, taintedScenario))).not.toContain(SENTINEL);

    const rolls = structuredClone(fight().rolls).map((roll) => {
      mark(roll);
      return roll;
    });
    expect(JSON.stringify(toPublicRolls(rolls, taintedScenario))).not.toContain(SENTINEL);
  });

  it("캐릭터, 계산된 수치, 소지품, 위치를 담는다", () => {
    const state = newState("wizard");
    const visible = toPlayerVisible(state, scenario);
    expect(visible.character).toEqual(state.character);
    expect(visible.character).not.toBe(state.character);
    expect(visible.inventory).toEqual(state.inventory);
    expect(visible.derived).toEqual({
      abilityModifiers: { str: -1, dex: 2, con: 1, int: 2, wis: 1, cha: 0 },
      armorClass: 12,
      spellSaveDc: 12,
    });
    expect(visible.location).toEqual({ id: "mill_ground", name: "방앗간 1층" });
    const fighter = newState("fighter");
    expect(toPlayerVisible(fighter, scenario).inventory).toEqual(fighter.inventory);
  });

  it("상태의 장소가 선언에 없으면 오류를 던진다", () => {
    const state = newState();
    state.world.locationId = "nowhere";
    expect(() => toPlayerVisible(state, scenario)).toThrow();
  });
});
