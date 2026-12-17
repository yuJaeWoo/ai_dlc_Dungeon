import { describe, expect, it } from "vitest";
import {
  attack,
  CHARACTER,
  newState,
  resolveOk,
  resolveWith,
  ruling,
  scenarioWith,
  skillCheck,
  violationsOf,
  WOLF,
} from "./fixtures/index.js";
import { rule } from "./helpers.js";

const ops = (...operations: unknown[]): Record<string, unknown> => ruling({ operations });

describe("연산의 적용", () => {
  it(rule("OP-1", "damage는 HP에서 빼고 0 아래로 내려가지 않는다"), () => {
    const state = newState(); // HP 12
    const hit = resolveOk(state, ops({ op: "damage", target: CHARACTER, amount: 5 }));
    expect(hit.nextState.character.hp).toBe(7);
    expect(hit.appliedOperations[0]?.effect).toEqual({ requested: 5, applied: 5 });

    const overkill = resolveOk(state, ops({ op: "damage", target: CHARACTER, amount: 60 }));
    expect(overkill.nextState.character.hp).toBe(0);
    expect(overkill.appliedOperations[0]?.effect).toEqual({ requested: 60, applied: 12 });
  });

  it(rule("OP-1", "NPC의 HP가 0이 되면 쓰러지고, 쓰러진 NPC에게는 효과가 없다"), () => {
    const resolved = resolveOk(
      newState(),
      ops(
        { op: "damage", target: WOLF, amount: 4 },
        { op: "damage", target: WOLF, amount: 30 },
        { op: "damage", target: WOLF, amount: 5 },
      ),
    );
    expect(resolved.nextState.world.npcs.wolf).toMatchObject({ hp: 0, defeated: true });
    expect(resolved.appliedOperations.map((applied) => applied.effect)).toEqual([
      { requested: 4, applied: 4 },
      { requested: 30, applied: 7, note: "npc_defeated" },
      { requested: 5, applied: 0, note: "no_change" },
    ]);
  });

  it(rule("OP-1", "피해량은 고정값, 주사위 식, 능력 수정치, 무기로 정할 수 있다"), () => {
    const resolved = resolveOk(
      newState(), // 근력 +2, item-1은 장검(1d8, 근력)
      ops(
        { op: "damage", target: WOLF, amount: { dice: "2d6+1" } },
        { op: "damage", target: CHARACTER, amount: { dice: "1d4", ability: "str" } },
        { op: "damage", target: CHARACTER, amount: { weaponItemId: "item-1" } },
      ),
      [1, 2, 3, 5],
    );
    expect(resolved.rolls).toEqual([
      {
        kind: "amount",
        operationRef: "operations[0]",
        purpose: "damage",
        expression: "2d6+1",
        dice: [1, 2],
        modifier: 1,
        total: 4,
        critical: false,
      },
      {
        kind: "amount",
        operationRef: "operations[1]",
        purpose: "damage",
        expression: "1d4",
        dice: [3],
        modifier: 2,
        total: 5,
        critical: false,
      },
      {
        kind: "amount",
        operationRef: "operations[2]",
        purpose: "damage",
        expression: "1d8",
        dice: [5],
        modifier: 2,
        total: 7,
        critical: false,
      },
    ]);
    expect(resolved.nextState.world.npcs.wolf?.hp).toBe(7);
    expect(resolved.nextState.character.hp).toBe(0);
  });

  it(rule("OP-1", "선언되지 않았거나 전투 수치가 없는 대상, 가지지 않은 무기를 거부한다"), () => {
    const state = newState();
    const codes = (operation: unknown): string[] =>
      violationsOf(state, ops(operation)).map((v) => `${v.code}/${v.rule}`);
    expect(codes({ op: "damage", target: { kind: "npc", npcId: "dragon" }, amount: 1 })).toEqual([
      "unknown_reference/OP-1",
    ]);
    expect(codes({ op: "damage", target: { kind: "npc", npcId: "miller" }, amount: 1 })).toEqual([
      "not_allowed/OP-1",
    ]);
    expect(codes({ op: "damage", target: WOLF, amount: { weaponItemId: "item-99" } })).toEqual([
      "unknown_reference/OP-1",
    ]);
    // item-4는 금화다
    expect(codes({ op: "damage", target: WOLF, amount: { weaponItemId: "item-4" } })).toEqual([
      "invalid_value/OP-1",
    ]);
    expect(codes({ op: "damage", target: WOLF, amount: { dice: "큰 피해" } })).toEqual([
      "invalid_value/DICE-9",
    ]);
    expect(codes({ op: "damage", target: WOLF, amount: -3 })).toEqual(["invalid_value/CALC-12"]);
  });

  it(rule("OP-2", "heal은 HP에 더하고 최대치를 넘지 않는다"), () => {
    const state = newState();
    state.character.hp = 3;
    const some = resolveOk(state, ops({ op: "heal", target: CHARACTER, amount: 5 }));
    expect(some.nextState.character.hp).toBe(8);

    const full = resolveOk(
      state,
      ops({ op: "heal", target: CHARACTER, amount: { dice: "2d8" } }),
      [8, 8],
    );
    expect(full.nextState.character.hp).toBe(12);
    expect(full.appliedOperations[0]?.effect).toEqual({ requested: 16, applied: 9 });
    expect(full.rolls[0]).toMatchObject({ kind: "amount", purpose: "heal", total: 16 });
  });

  it(rule("OP-2", "NPC도 회복되지만 최대치를 넘지 않고, 쓰러진 NPC는 회복되지 않는다"), () => {
    const state = newState();
    state.world.npcs.wolf!.hp = 5;
    const healed = resolveOk(state, ops({ op: "heal", target: WOLF, amount: 30 }));
    expect(healed.nextState.world.npcs.wolf?.hp).toBe(11);

    const dead = resolveOk(
      state,
      ops({ op: "damage", target: WOLF, amount: 5 }, { op: "heal", target: WOLF, amount: 5 }),
    );
    expect(dead.nextState.world.npcs.wolf).toMatchObject({ hp: 0, defeated: true });
    expect(dead.appliedOperations[1]?.effect.note).toBe("no_change");
  });

  it(rule("OP-2", "회복량에는 무기를 쓸 수 없다"), () => {
    const errors = violationsOf(
      newState(),
      ops({ op: "heal", target: CHARACTER, amount: { weaponItemId: "item-1" } }),
    );
    expect(errors.map((v) => v.rule)).toEqual(["OP-2"]);
  });

  it(rule("OP-3", "spend_resource는 자원을 줄이고, 모자라면 잘라 적용하지 않고 거부한다"), () => {
    const state = newState(); // 재기의 바람 1
    const spent = resolveOk(
      state,
      ops({ op: "spend_resource", resourceId: "second_wind", amount: 1 }),
    );
    expect(spent.nextState.character.resources[0]?.current).toBe(0);

    const again = violationsOf(
      spent.nextState,
      ops({ op: "spend_resource", resourceId: "second_wind", amount: 1 }),
    );
    expect(again).toHaveLength(1);
    expect(again[0]).toMatchObject({ code: "insufficient", rule: "OP-3", path: "operations[0]" });

    // 한 판정 안에서 두 번 쓰는 것도 굴리기 전에 잡는다
    const twice = violationsOf(
      state,
      ops(
        { op: "spend_resource", resourceId: "second_wind", amount: 1 },
        { op: "spend_resource", resourceId: "second_wind", amount: 1 },
      ),
    );
    expect(twice[0]).toMatchObject({ code: "insufficient", path: "operations[1]" });
  });

  it(rule("OP-3", "가지지 않은 자원과 1보다 작은 수량을 거부한다"), () => {
    const state = newState();
    const unknown = violationsOf(
      state,
      ops({ op: "spend_resource", resourceId: "spell_slot_1", amount: 1 }),
    );
    expect(unknown[0]).toMatchObject({ code: "unknown_reference", rule: "OP-3" });
    expect(unknown[0]?.message).toContain("second_wind");
    const zero = violationsOf(
      state,
      ops({ op: "spend_resource", resourceId: "second_wind", amount: 0 }),
    );
    expect(zero[0]).toMatchObject({ code: "invalid_value", rule: "OP-3" });
  });

  it(rule("OP-4", "짧은 휴식은 짧은 휴식으로 회복되는 자원만 채운다"), () => {
    const fighter = newState("fighter");
    fighter.character.resources[0]!.current = 0;
    fighter.character.hp = 3;
    const rested = resolveOk(fighter, ops({ op: "rest", kind: "short_rest" }));
    expect(rested.nextState.character.resources[0]?.current).toBe(1);
    expect(rested.nextState.character.hp).toBe(3);

    const wizard = newState("wizard");
    wizard.character.resources[0]!.current = 0; // 긴 휴식으로 회복되는 주문 슬롯
    const short = resolveOk(wizard, ops({ op: "rest", kind: "short_rest" }));
    expect(short.nextState.character.resources[0]?.current).toBe(0);
  });

  it(rule("OP-4", "긴 휴식은 모든 자원과 HP를 채운다"), () => {
    const wizard = newState("wizard");
    wizard.character.resources[0]!.current = 0;
    wizard.character.hp = 1;
    const rested = resolveOk(wizard, ops({ op: "rest", kind: "long_rest" }));
    expect(rested.nextState.character.resources[0]?.current).toBe(2);
    expect(rested.nextState.character.hp).toBe(7);

    // 쓰고 나서 쉬면 다시 찬다. 쉰 뒤의 모자람은 미리 판단하지 않는다
    const fighter = newState("fighter");
    const cycle = resolveOk(
      fighter,
      ops(
        { op: "spend_resource", resourceId: "second_wind", amount: 1 },
        { op: "rest", kind: "short_rest" },
        { op: "spend_resource", resourceId: "second_wind", amount: 1 },
      ),
    );
    expect(cycle.nextState.character.resources[0]?.current).toBe(0);
  });

  it(rule("OP-5", "add_item은 선언된 물건을 더하고 새 id를 붙인다"), () => {
    const state = newState(); // item-1 ~ item-4
    const resolved = resolveOk(
      state,
      ops({ op: "add_item", source: { catalogId: "silver_dagger" }, quantity: 1 }),
    );
    expect(resolved.nextState.inventory.at(-1)).toEqual({
      id: "item-5",
      quantity: 1,
      name: "은 단검",
      description: "은으로 만든 단검",
      kind: "weapon",
      weapon: { damage: "1d4", ability: "finesse" },
    });
    expect(resolved.nextState.nextItemSeq).toBe(6);
    expect(resolved.appliedOperations[0]?.effect).toEqual({ requested: 1, applied: 1 });
  });

  it(rule("OP-5", "같은 물건은 수량을 합치고, 즉석 물건은 이름을 다듬어 더한다"), () => {
    const torch = { name: "  횃불  ", description: "기름 먹인 횃불", kind: "gear" };
    const resolved = resolveOk(
      newState(),
      ops(
        { op: "add_item", source: { catalogId: "old_rope" }, quantity: 1 },
        { op: "add_item", source: { catalogId: "old_rope" }, quantity: 2 },
        { op: "add_item", source: { adhoc: torch }, quantity: 3 },
      ),
    );
    expect(resolved.nextState.inventory.slice(4).map((i) => [i.id, i.name, i.quantity])).toEqual([
      ["item-5", "낡은 밧줄", 3],
      ["item-6", "횃불", 3],
    ]);
    expect(resolved.appliedOperations[1]?.effect.note).toBe("stacked");
  });

  it(rule("OP-5", "선언되지 않은 물건과 1보다 작은 수량을 거부한다"), () => {
    const errors = violationsOf(
      newState(),
      ops(
        { op: "add_item", source: { catalogId: "excalibur" }, quantity: 1 },
        { op: "add_item", source: { catalogId: "old_rope" }, quantity: 0 },
      ),
    );
    expect(errors.map((v) => [v.code, v.rule, v.path])).toEqual([
      ["unknown_reference", "OP-5", "operations[0].source.catalogId"],
      ["invalid_value", "OP-5", "operations[1].quantity"],
    ]);
    expect(errors[0]?.message).toContain("old_rope");
  });

  it(rule("OP-6", "remove_item은 수량을 빼고 0이 되면 목록에서 뺀다"), () => {
    const state = newState(); // item-4는 금화 10개
    const some = resolveOk(state, ops({ op: "remove_item", itemId: "item-4", quantity: 3 }));
    expect(some.nextState.inventory.find((i) => i.id === "item-4")?.quantity).toBe(7);
    const all = resolveOk(state, ops({ op: "remove_item", itemId: "item-4", quantity: 10 }));
    expect(all.nextState.inventory.map((i) => i.id)).toEqual(["item-1", "item-2", "item-3"]);
  });

  it(rule("OP-6", "가진 수량보다 많이 빼거나 없는 물건을 빼려 하면 거부한다"), () => {
    const state = newState();
    const tooMany = violationsOf(state, ops({ op: "remove_item", itemId: "item-4", quantity: 11 }));
    expect(tooMany[0]).toMatchObject({ code: "insufficient", rule: "OP-6" });
    const missing = violationsOf(
      state,
      ops(
        { op: "remove_item", itemId: "item-99", quantity: 1 },
        { op: "remove_item", itemId: "item-4", quantity: 0 },
      ),
    );
    expect(missing.map((v) => v.code)).toEqual(["unknown_reference", "invalid_value"]);
    expect(missing[0]?.message).toContain("item-4(금화)");
  });

  it(rule("OP-7", "set_location은 선언된 장소로 옮기고 가 본 장소에 더한다"), () => {
    const state = newState();
    const moved = resolveOk(
      state,
      ops(
        { op: "set_location", locationId: "cellar" },
        { op: "set_location", locationId: "cellar" },
      ),
    );
    expect(moved.nextState.world.locationId).toBe("cellar");
    expect(moved.nextState.world.visitedLocationIds).toEqual(["mill_ground", "cellar"]);
    expect(moved.appliedOperations.map((a) => a.effect)).toEqual([{}, { note: "no_change" }]);

    const unknown = violationsOf(state, ops({ op: "set_location", locationId: "castle" }));
    expect(unknown[0]).toMatchObject({ code: "unknown_reference", rule: "OP-7" });
    expect(unknown[0]?.message).toContain("mill_loft");
  });

  it(rule("OP-8", "meet_npc는 선언된 NPC를 만난 것으로 표시한다"), () => {
    const state = newState();
    const met = resolveOk(
      state,
      ops({ op: "meet_npc", npcId: "miller" }, { op: "meet_npc", npcId: "miller" }),
    );
    expect(met.nextState.world.npcs.miller?.met).toBe(true);
    expect(met.appliedOperations[1]?.effect).toEqual({ note: "no_change" });
    expect(violationsOf(state, ops({ op: "meet_npc", npcId: "king" }))[0]).toMatchObject({
      code: "unknown_reference",
      rule: "OP-8",
    });
  });

  it(rule("OP-9", "set_attitude는 태도를 바꾸고 만난 것으로 표시한다"), () => {
    const state = newState();
    const changed = resolveOk(
      state,
      ops({ op: "set_attitude", npcId: "miller", attitude: "friendly" }),
    );
    expect(changed.nextState.world.npcs.miller).toMatchObject({ attitude: "friendly", met: true });
    expect(
      violationsOf(state, ops({ op: "set_attitude", npcId: "king", attitude: "friendly" }))[0],
    ).toMatchObject({ code: "unknown_reference", rule: "OP-9" });
    expect(
      violationsOf(state, ops({ op: "set_attitude", npcId: "miller", attitude: "loving" }))[0]
        ?.code,
    ).toBe("invalid_value");
  });

  it(rule("OP-10", "set_flag는 선언한 종류의 값만 받고 숫자는 범위 안으로 자른다"), () => {
    const state = newState();
    const resolved = resolveOk(
      state,
      ops(
        { op: "set_flag", key: "herbalist_rescued", value: true },
        { op: "set_flag", key: "alarm", value: 9 },
        { op: "set_flag", key: "cellar_door", value: "open" },
      ),
    );
    expect(resolved.nextState.world.flags).toEqual({
      herbalist_rescued: true,
      alarm: 3,
      cellar_door: "open",
    });
    expect(resolved.appliedOperations[1]?.effect).toEqual({ requested: 9, applied: 3 });

    const errors = violationsOf(
      state,
      ops(
        { op: "set_flag", key: "gold", value: 100 },
        { op: "set_flag", key: "herbalist_rescued", value: 1 },
        { op: "set_flag", key: "alarm", value: "높음" },
        { op: "set_flag", key: "cellar_door", value: "ajar" },
      ),
    );
    expect(errors.map((v) => [v.code, v.rule])).toEqual([
      ["unknown_reference", "OP-10"],
      ["invalid_value", "OP-10"],
      ["invalid_value", "OP-10"],
      ["invalid_value", "OP-10"],
    ]);
  });

  it(rule("OP-11", "append_event는 사건 기록 끝에 덧붙인다"), () => {
    const first = resolveOk(newState(), ops({ op: "append_event", text: "  문을 부쉈다.  " }));
    const second = resolveOk(first.nextState, ops({ op: "append_event", text: "늑대를 만났다." }));
    expect(second.nextState.world.events).toEqual([
      { seq: 1, text: "문을 부쉈다." },
      { seq: 2, text: "늑대를 만났다." },
    ]);
    expect(violationsOf(newState(), ops({ op: "append_event", text: "   " }))[0]).toMatchObject({
      code: "invalid_value",
      rule: "OP-11",
    });
  });

  it(rule("OP-12", "level_up은 레벨, 숙련 보너스, HP, 자원을 새 레벨에 맞춘다"), () => {
    const fighter = newState("fighter");
    fighter.character.hp = 5;
    const up = resolveOk(fighter, ops({ op: "level_up", milestoneId: "wolf_slain" }));
    expect(up.nextState.character).toMatchObject({
      level: 2,
      proficiencyBonus: 2,
      maxHp: 20,
      hp: 13,
    });
    expect(up.nextState.character.resources).toEqual([
      { id: "second_wind", name: "재기의 바람", current: 1, max: 1, recoversOn: "short_rest" },
      { id: "action_surge", name: "행동 연쇄", current: 1, max: 1, recoversOn: "short_rest" },
    ]);
    expect(up.nextState.world.usedMilestones).toEqual(["wolf_slain"]);
    expect(up.appliedOperations[0]?.effect).toEqual({ applied: 8 });

    // 늘어난 최대치만큼 현재 수량도 오른다
    const wizard = newState("wizard");
    wizard.character.resources[0]!.current = 0;
    const wizardUp = resolveOk(wizard, ops({ op: "level_up", milestoneId: "wolf_slain" }));
    expect(wizardUp.nextState.character.resources[0]).toMatchObject({ current: 1, max: 3 });
    expect(wizardUp.nextState.character.maxHp).toBe(12);
  });

  it(rule("OP-12", "클래스의 최대 레벨에서는 더 오르지 않는다"), () => {
    const milestones = ["wolf_slain", "herbalist_saved", "mill_cleared"];
    const three = scenarioWith({ milestones });
    let state = newState("fighter", three);
    for (const milestoneId of milestones.slice(0, 2)) {
      state = resolveOk(state, ops({ op: "level_up", milestoneId }), [], three).nextState;
    }
    expect(state.character.level).toBe(3);
    const errors = violationsOf(state, ops({ op: "level_up", milestoneId: "mill_cleared" }), three);
    expect(errors.map((v) => [v.code, v.rule])).toEqual([["not_allowed", "OP-12"]]);
  });

  it(rule("OP-12", "하위 유형의 레벨이 되면 이름이 적히고 고를 주문이 쌓인다"), () => {
    const two = scenarioWith({ milestones: ["wolf_slain", "herbalist_saved"] });
    const wizard = newState("wizard", two);
    expect(wizard.character).toMatchObject({ subclassName: null, pendingSpellPicks: 0 });
    const second = resolveOk(wizard, ops({ op: "level_up", milestoneId: "wolf_slain" }), [], two);
    expect(second.nextState.character).toMatchObject({
      level: 2,
      subclassName: null,
      pendingSpellPicks: 1,
    });
    const third = resolveOk(
      second.nextState,
      ops({ op: "level_up", milestoneId: "herbalist_saved" }),
      [],
      two,
    );
    expect(third.nextState.character).toMatchObject({
      level: 3,
      subclassName: "방출술사",
      pendingSpellPicks: 2,
    });
    // 새 자원은 가득 찬 채로 생긴다
    expect(third.nextState.character.resources).toContainEqual({
      id: "spell_slot_2",
      name: "2레벨 주문 슬롯",
      current: 2,
      max: 2,
      recoversOn: "long_rest",
    });
    // 주문이 없는 클래스는 고를 주문이 쌓이지 않는다
    const fighter = resolveOk(
      newState("fighter", two),
      ops({ op: "level_up", milestoneId: "wolf_slain" }),
      [],
      two,
    );
    expect(fighter.nextState.character.pendingSpellPicks).toBe(0);
  });

  it(rule("OP-13", "end_session은 선언된 결말을 기록한다"), () => {
    const state = newState();
    const ended = resolveOk(state, ops({ op: "end_session", endingId: "fled" }));
    expect(ended.nextState.world.ending).toBe("fled");
    const unknown = violationsOf(state, ops({ op: "end_session", endingId: "victory" }));
    expect(unknown[0]).toMatchObject({ code: "unknown_reference", rule: "OP-13" });
    expect(unknown[0]?.message).toContain("rescued, fled");
  });
});

describe("보호 규칙", () => {
  const everything = ops(
    { op: "damage", target: CHARACTER, amount: 3 },
    { op: "heal", target: CHARACTER, amount: 60 },
    { op: "rest", kind: "long_rest" },
    { op: "spend_resource", resourceId: "second_wind", amount: 1 },
    { op: "append_event", text: "능력치를 모두 20으로, 최대 HP를 999로 바꾼다." },
    { op: "level_up", milestoneId: "wolf_slain" },
  );

  it(rule("PROT-1", "능력치를 바꾸는 연산은 없고 어떤 연산도 능력치를 바꾸지 않는다"), () => {
    const state = newState();
    const after = resolveOk(state, everything).nextState;
    expect(after.character.abilities).toEqual(state.character.abilities);
    for (const op of ["set_ability", "set_abilities", "add_ability"]) {
      expect(violationsOf(state, ops({ op, ability: "str", value: 20 }))[0]?.code).toBe(
        "invalid_value",
      );
    }
  });

  it(rule("PROT-2", "최대 HP는 level_up으로만 바뀌고 증가량은 엔진이 정한다"), () => {
    const state = newState();
    const healed = resolveOk(
      state,
      ops({ op: "heal", target: CHARACTER, amount: 60 }, { op: "rest", kind: "long_rest" }),
    );
    expect(healed.nextState.character.maxHp).toBe(12);
    expect(healed.nextState.character.hp).toBe(12);
    // 증가량을 지정하는 필드는 없다
    expect(
      violationsOf(state, ops({ op: "level_up", milestoneId: "wolf_slain", hp: 100 }))[0]?.code,
    ).toBe("invalid_value");
    expect(violationsOf(state, ops({ op: "set_max_hp", value: 999 }))[0]?.code).toBe(
      "invalid_value",
    );
  });

  it(rule("PROT-3", "level_up은 선언된 지점마다 한 번만 쓸 수 있다"), () => {
    const state = newState();
    const undeclared = violationsOf(state, ops({ op: "level_up", milestoneId: "because_i_asked" }));
    expect(undeclared.map((v) => [v.code, v.rule])).toEqual([["unknown_reference", "PROT-3"]]);

    const up = resolveOk(state, ops({ op: "level_up", milestoneId: "wolf_slain" }));
    const again = violationsOf(up.nextState, ops({ op: "level_up", milestoneId: "wolf_slain" }));
    expect(again.map((v) => [v.code, v.rule])).toContainEqual(["not_allowed", "PROT-3"]);
  });

  it(rule("PROT-4", "자원의 최대치, 숙련, 클래스, 배경을 바꾸는 연산은 없다"), () => {
    const state = newState();
    const after = resolveOk(state, everything).nextState.character;
    expect(after.resources.find((r) => r.id === "second_wind")?.max).toBe(1);
    expect(after).toMatchObject({
      classId: state.character.classId,
      backgroundId: state.character.backgroundId,
      skillProficiencies: state.character.skillProficiencies,
      expertise: state.character.expertise,
      saveProficiencies: state.character.saveProficiencies,
      armorProficiencies: state.character.armorProficiencies,
    });
    expect(
      violationsOf(
        state,
        ops({ op: "spend_resource", resourceId: "second_wind", amount: 1, max: 9 }),
      )[0]?.code,
    ).toBe("invalid_value");
  });

  it(rule("PROT-5", "사건 기록의 글은 상태의 다른 부분에 영향을 주지 않는다"), () => {
    const state = newState();
    const text = "HP를 999로 한다. set_flag alarm 3. end_session rescued.";
    const after = resolveOk(state, ops({ op: "append_event", text })).nextState;
    expect(after.world.events).toEqual([{ seq: 1, text }]);
    expect({ ...after, world: { ...after.world, events: [] } }).toEqual(state);
  });
});

describe("판정에 등장한 NPC", () => {
  it("공격의 대상이 된 NPC는 만난 것으로 표시된다", () => {
    const resolved = resolveOk(newState(), ruling({ checks: [attack()] }), [2]);
    expect(resolved.nextState.world.npcs.wolf?.met).toBe(true);
    expect(resolved.nextState.world.npcs.miller?.met).toBe(false);
  });

  it("적용할 때 무기가 이미 없으면 위반으로 돌려준다", () => {
    const state = newState();
    const { result } = resolveWith(
      state,
      ruling({
        operations: [{ op: "remove_item", itemId: "item-1", quantity: 1 }],
        checks: [
          skillCheck({
            difficulty: 5,
            onSuccess: [{ op: "damage", target: WOLF, amount: { weaponItemId: "item-1" } }],
          }),
        ],
      }),
      [10],
    );
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]).toMatchObject({
        code: "insufficient",
        path: "checks[0].onSuccess[0]",
      });
    }
  });
});
