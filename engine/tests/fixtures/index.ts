import { deriveCharacter } from "../../src/character/derive.js";
import { createFixedDice, type FixedDice } from "../../src/dice/dice.js";
import type { Result } from "../../src/result.js";
import { resolveRuling } from "../../src/ruling/resolve.js";
import { parseCharacterRules } from "../../src/schema/rules-data.js";
import { parseScenarioDeclaration } from "../../src/schema/scenario.js";
import { buildInitialState } from "../../src/state/initial.js";
import type { GameState, ParsedScenario, ResolvedRuling } from "../../src/types.js";
import { INPUTS, RULES_DATA, SCENARIO_DATA, type ClassKey } from "./data.js";

export { INPUTS, RULES_DATA, SCENARIO_DATA, type ClassKey } from "./data.js";

export function unwrap<T, E>(result: Result<T, E>): T {
  if (!result.ok) {
    throw new Error(`성공을 기대했지만 실패했다: ${JSON.stringify(result.errors, null, 2)}`);
  }
  return result.value;
}

export function errorsOf<T, E>(result: Result<T, E>): readonly E[] {
  if (result.ok) throw new Error("실패를 기대했지만 성공했다.");
  return result.errors;
}

export const rules = unwrap(parseCharacterRules(RULES_DATA));
export const scenario = unwrap(parseScenarioDeclaration(SCENARIO_DATA));

export function scenarioWith(overrides: Record<string, unknown>): ParsedScenario {
  return unwrap(parseScenarioDeclaration({ ...structuredClone(SCENARIO_DATA), ...overrides }));
}

/** 그 클래스의 1레벨 캐릭터로 시작 상태를 만든다. */
export function newState(cls: ClassKey = "fighter", using: ParsedScenario = scenario): GameState {
  const derived = deriveCharacter(rules, INPUTS[cls]);
  return buildInitialState(derived.sheet, derived.startingItems, using);
}

export interface RulingParts {
  kind?: string;
  rationale?: string;
  condition?: string;
  operations?: unknown[];
  checks?: unknown[];
  revisesTurnId?: string;
}

/** 판정 데이터를 만든다. 지정하지 않은 필드는 allowed 판정의 기본값이다. */
export function ruling(parts: RulingParts = {}): Record<string, unknown> {
  return { kind: "allowed", rationale: "테스트용 근거", operations: [], checks: [], ...parts };
}

export interface Resolved {
  result: Result<ResolvedRuling, import("../../src/result.js").Violation>;
  dice: FixedDice;
}

export function resolveWith(
  state: GameState,
  input: unknown,
  diceValues: readonly number[] = [],
  using: ParsedScenario = scenario,
): Resolved {
  const dice = createFixedDice(diceValues);
  return { result: resolveRuling(state, input, { scenario: using, rules, dice }), dice };
}

/** 해결에 성공해야 하고, 정해 둔 눈을 남김없이 써야 한다. */
export function resolveOk(
  state: GameState,
  input: unknown,
  diceValues: readonly number[] = [],
  using: ParsedScenario = scenario,
): ResolvedRuling {
  const { result, dice } = resolveWith(state, input, diceValues, using);
  const value = unwrap(result);
  if (dice.remaining() !== 0) {
    throw new Error(`쓰지 않은 주사위 눈이 ${dice.remaining()}개 남았다.`);
  }
  return value;
}

export function violationsOf(
  state: GameState,
  input: unknown,
  using: ParsedScenario = scenario,
): readonly import("../../src/result.js").Violation[] {
  const { result, dice } = resolveWith(state, input, [], using);
  if (dice.remaining() !== 0) throw new Error("위반인데 주사위를 굴렸다.");
  return errorsOf(result);
}

// 자주 쓰는 조각
export const CHARACTER = { kind: "character" } as const;
export const WOLF = { kind: "npc", npcId: "wolf" } as const;

export function skillCheck(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: "check",
    label: "근력(운동) 판정",
    ability: "str",
    proficiency: { kind: "skill", skill: "athletics" },
    difficulty: 15,
    mode: "normal",
    onSuccess: [],
    onFailure: [],
    ...overrides,
  };
}

export function attack(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: "attack",
    label: "장검 공격",
    ability: "str",
    targetNpcId: "wolf",
    mode: "normal",
    onSuccess: [],
    onFailure: [],
    ...overrides,
  };
}

export function npcAttack(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: "npc_attack",
    label: "늑대의 물어뜯기",
    npcId: "wolf",
    attackBonus: 4,
    mode: "normal",
    onSuccess: [],
    onFailure: [],
    ...overrides,
  };
}

export function npcSave(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    type: "npc_save",
    label: "늑대의 민첩 내성",
    npcId: "wolf",
    saveBonus: 1,
    dcAbility: "int",
    mode: "normal",
    onSuccess: [],
    onFailure: [],
    ...overrides,
  };
}
