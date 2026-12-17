import type { GameState, Ruling } from "@aidlc-dungeon/engine";
import { describe, expect, it } from "vitest";

import {
  closedSceneViolations,
  declaredNames,
  openScenes,
  revealScenes,
} from "../../src/gm/scene-tracker.js";
import { loadBundle } from "../helpers/content.js";
import { initialState } from "../helpers/game.js";

const bundle = loadBundle();
const file = bundle.scenarioFile;

function stateWith(change: (state: GameState) => void): GameState {
  const state = initialState(bundle);
  change(state);
  return state;
}

function ruling(overrides: Partial<Ruling>): Ruling {
  return { kind: "allowed", rationale: "r", operations: [], checks: [], ...overrides };
}

describe("장면이 열리는 조건", () => {
  it("A-SCENE-1, A-SCENE-2: 시작 장면은 언제나 열려 있다", () => {
    expect(revealScenes(file, initialState(bundle), [])).toEqual(["mill"]);
  });

  it("A-SCENE-2: 그 장소가 현재 장소가 되면 열린다", () => {
    const state = stateWith((s) => {
      s.world.locationId = "mill_loft";
      s.world.visitedLocationIds.push("mill_loft");
    });
    expect(revealScenes(file, state, ["mill"])).toEqual(["mill", "loft"]);
  });

  it("A-SCENE-2: 표지가 그 값이 되면 열린다", () => {
    const state = stateWith((s) => {
      s.world.flags["herbalist_found"] = true;
    });
    expect(revealScenes(file, state, ["mill"])).toEqual(["mill", "miller_returns"]);
  });

  it("A-SCENE-3: 한번 열린 장면은 닫히지 않는다", () => {
    // 다락에 갔다가 내려왔고, 표지가 다른 값으로 돌아갔다
    const state = stateWith((s) => {
      s.world.locationId = "mill_ground";
      s.world.flags["herbalist_found"] = false;
    });
    expect(revealScenes(file, state, ["mill", "loft", "miller_returns"])).toEqual([
      "mill",
      "loft",
      "miller_returns",
    ]);
  });

  it("A-SCENE-7: 한 턴에 여러 장면이 열리면 파일에 적힌 순서대로 덧붙인다", () => {
    const state = stateWith((s) => {
      s.world.locationId = "mill_cellar";
      s.world.visitedLocationIds.push("mill_cellar");
      s.world.flags["herbalist_found"] = true;
    });
    expect(revealScenes(file, state, ["mill"])).toEqual(["mill", "cellar", "miller_returns"]);
    // 먼저 열린 순서는 그대로 둔다
    expect(revealScenes(file, state, ["mill", "miller_returns"])).toEqual([
      "mill",
      "miller_returns",
      "cellar",
    ]);
    expect(openScenes(file, ["mill", "miller_returns", "cellar"]).map((scene) => scene.id)).toEqual(
      ["mill", "miller_returns", "cellar"],
    );
  });

  it("A-SCENE-1: 저장된 목록에 지금 없는 장면이 있으면 버린다", () => {
    expect(revealScenes(file, initialState(bundle), ["gone", "mill"])).toEqual(["mill"]);
  });
});

describe("쓸 수 있는 이름", () => {
  it("A-SCENE-5: 열린 장면의 것과, 거기서 이어진 장소의 이름만 준다", () => {
    const names = declaredNames(file, ["mill"]);
    expect(names.locations).toEqual([
      { id: "mill_yard", name: "방앗간 앞마당" },
      { id: "mill_ground", name: "방앗간 1층" },
      { id: "mill_loft", name: "방앗간 다락" },
      { id: "mill_cellar", name: "방앗간 지하실" },
    ]);
    expect(names.npcs).toEqual([{ id: "wolf", name: "늑대" }]);
    expect(names.flags.map((flag) => flag.key)).toEqual([
      "cellar_door",
      "wolf_state",
      "captured_once",
    ]);
    expect(names.flags[0]?.values).toBe("locked | open | broken");
    expect(names.flags[2]?.values).toBe("true 또는 false");
    expect(names.items.map((item) => item.catalogId)).toEqual(["herb_bundle", "sack_rope"]);
    expect(names.milestones.map((milestone) => milestone.id)).toEqual(["past_the_wolf"]);
    expect(names.endings.map((ending) => ending.id)).toEqual(["rescued", "failed"]);
  });

  it("A-SCENE-5: 닫힌 장면의 NPC, 표지, 물건, 레벨 상승 지점은 없다", () => {
    // 결말의 조건은 시나리오의 공통 부분이라 언제나 보인다. 그 밖의 목록을 본다
    const names = declaredNames(file, ["mill"]);
    const ids = [
      ...names.npcs.map((npc) => npc.id),
      ...names.flags.map((flag) => flag.key),
      ...names.items.map((item) => item.catalogId),
      ...names.milestones.map((milestone) => milestone.id),
    ];
    for (const hidden of [
      "herbalist",
      "miller",
      "herbalist_found",
      "ledger_found",
      "ledger",
      "cellar_key",
      "found_herbalist",
    ]) {
      expect(ids).not.toContain(hidden);
    }
    expect(JSON.stringify(names.npcs)).not.toContain("덕보");
    expect(JSON.stringify(declaredNames(file, ["mill", "loft"]))).toContain("cellar_key");
  });
});

describe("닫힌 장면의 이름 검사", () => {
  const open = ["mill"];

  it("A-SCENE-6: 열린 장면의 이름과 이어진 장소는 통과한다", () => {
    const ok = ruling({
      operations: [
        { op: "set_location", locationId: "mill_loft" },
        { op: "set_flag", key: "wolf_state", value: "calmed" },
        { op: "add_item", source: { catalogId: "sack_rope" }, quantity: 1 },
        {
          op: "add_item",
          source: { adhoc: { name: "못", description: "굽은 못.", kind: "gear" } },
          quantity: 1,
        },
        { op: "level_up", milestoneId: "past_the_wolf" },
        { op: "damage", target: { kind: "character" }, amount: 1 },
      ],
      checks: [
        {
          type: "attack",
          label: "벤다",
          ability: "str",
          targetNpcId: "wolf",
          mode: "normal",
          onSuccess: [],
          onFailure: [],
        },
      ],
    });
    expect(closedSceneViolations(ok, file, open)).toEqual([]);
  });

  it("A-SCENE-6: 닫힌 장면의 이름을 쓰면 위반이다", () => {
    const bad = ruling({
      operations: [
        { op: "meet_npc", npcId: "herbalist" },
        { op: "set_attitude", npcId: "miller", attitude: "friendly" },
        { op: "set_flag", key: "herbalist_found", value: true },
        { op: "add_item", source: { catalogId: "cellar_key" }, quantity: 1 },
        { op: "level_up", milestoneId: "found_herbalist" },
        { op: "heal", target: { kind: "npc", npcId: "herbalist" }, amount: 1 },
      ],
      checks: [
        {
          type: "npc_attack",
          label: "곤봉",
          npcId: "miller",
          attackBonus: 4,
          mode: "normal",
          onSuccess: [{ op: "damage", target: { kind: "npc", npcId: "miller" }, amount: 1 }],
          onFailure: [{ op: "set_flag", key: "ledger_found", value: true }],
        },
        {
          type: "npc_save",
          label: "버티기",
          npcId: "miller",
          saveBonus: 2,
          dcAbility: "int",
          mode: "normal",
          onSuccess: [],
          onFailure: [],
        },
        {
          type: "attack",
          label: "벤다",
          ability: "str",
          targetNpcId: "miller",
          mode: "normal",
          onSuccess: [],
          onFailure: [],
        },
      ],
    });
    const violations = closedSceneViolations(bad, file, open);
    expect(violations.map((violation) => violation.path)).toEqual([
      "operations[0]",
      "operations[1]",
      "operations[2]",
      "operations[3]",
      "operations[4]",
      "operations[5]",
      "checks[0]",
      "checks[0].onSuccess[0]",
      "checks[0].onFailure[0]",
      "checks[1]",
      "checks[2]",
    ]);
    expect(violations.every((violation) => violation.code === "unknown_reference")).toBe(true);
  });

  it("A-SCENE-6: 장면이 열리면 같은 판정이 통과한다", () => {
    const meet = ruling({ operations: [{ op: "meet_npc", npcId: "herbalist" }] });
    expect(closedSceneViolations(meet, file, ["mill"])).toHaveLength(1);
    expect(closedSceneViolations(meet, file, ["mill", "cellar"])).toEqual([]);
  });

  it("A-SCENE-6: 시나리오 어디에도 없는 이름은 엔진에 맡긴다", () => {
    const unknown = ruling({
      operations: [
        { op: "meet_npc", npcId: "dragon" },
        { op: "set_location", locationId: "moon" },
      ],
    });
    expect(closedSceneViolations(unknown, file, open)).toEqual([]);
  });
});
