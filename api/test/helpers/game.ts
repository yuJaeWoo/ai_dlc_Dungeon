// 테스트용 캐릭터와 상태. 실제 룰 데이터로 엔진이 만든다.

import { buildInitialState, deriveCharacter, type GameState } from "@aidlc-dungeon/engine";
import type { CarriedItem, CharacterInput, CharacterSheet } from "@aidlc-dungeon/shared";

import type { ContentBundle } from "../../src/content/bundle.js";

export function fighterInput(name = "브란"): CharacterInput {
  return {
    name,
    classId: "fighter",
    backgroundId: "soldier",
    abilities: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
    backgroundBonus: { str: 2, con: 1 },
    classSkills: ["perception", "survival"],
    expertise: [],
    spellIds: [],
  };
}

export function wizardInput(bundle: ContentBundle, name = "엘라"): CharacterInput {
  const own = bundle.rules.spells.filter((spell) => spell.classIds.includes("wizard"));
  const pick = (level: number, count: number): string[] =>
    own
      .filter((spell) => spell.level === level)
      .slice(0, count)
      .map((spell) => spell.id);
  return {
    name,
    classId: "wizard",
    backgroundId: "sage",
    abilities: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    backgroundBonus: { int: 2, con: 1 },
    classSkills: ["investigation", "insight"],
    expertise: [],
    spellIds: [...pick(0, 3), ...pick(1, 4)],
  };
}

export function makeCharacter(
  bundle: ContentBundle,
  input: CharacterInput = fighterInput(),
): { sheet: CharacterSheet; items: CarriedItem[] } {
  const derived = deriveCharacter(bundle.rules, input);
  return { sheet: derived.sheet, items: derived.startingItems };
}

export function initialState(
  bundle: ContentBundle,
  input: CharacterInput = fighterInput(),
): GameState {
  const character = makeCharacter(bundle, input);
  return buildInitialState(character.sheet, character.items, bundle.scenario);
}
