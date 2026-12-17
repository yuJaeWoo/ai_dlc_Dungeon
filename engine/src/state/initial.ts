// 세션의 시작 상태 만들기.
import type { CharacterSheet } from "@aidlc-dungeon/shared";
import type { DeepReadonly, GameState, ParsedScenario, StartingItem } from "../types.js";
import { addItem } from "./reducer.js";

export function buildInitialState(
  sheet: DeepReadonly<CharacterSheet>,
  startingItems: DeepReadonly<StartingItem[]>,
  scenario: DeepReadonly<ParsedScenario>,
): GameState {
  const state: GameState = {
    character: structuredClone(sheet) as CharacterSheet,
    inventory: [],
    world: {
      locationId: scenario.startLocationId,
      visitedLocationIds: [scenario.startLocationId],
      npcs: {},
      flags: {},
      events: [],
      usedMilestones: [],
      ending: null,
    },
    nextItemSeq: 1,
  };
  for (const entry of startingItems) {
    addItem(state, entry.item, entry.quantity);
  }
  for (const npc of scenario.npcs) {
    state.world.npcs[npc.id] = {
      attitude: npc.initialAttitude,
      met: false,
      hp: npc.combat === null ? null : npc.combat.maxHp,
      defeated: false,
    };
  }
  for (const flag of scenario.flags) {
    state.world.flags[flag.key] = flag.initial;
  }
  return state;
}
