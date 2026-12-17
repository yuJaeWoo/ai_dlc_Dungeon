// 엔진의 타입. 스키마가 있는 것은 스키마에서 얻고, 엔진이 만들어 내는 값의 타입만 여기서 정의한다.
import type { AdvantageMode, RollOutcome } from "@aidlc-dungeon/shared";
import type { Ruling, RulingCheck, StateOperation } from "./schema/ruling.js";
import type { GameState } from "./schema/state.js";

export type { Amount, HpTarget, Ruling, RulingCheck, StateOperation } from "./schema/ruling.js";
export type { EventEntry, GameState, NpcState, WorldState } from "./schema/state.js";
export type {
  BackgroundDefinition,
  CharacterRules,
  ClassDefinition,
  ParsedRules,
  SpellDefinition,
  StartingItem,
} from "./schema/rules-data.js";
export type {
  FlagDeclaration,
  NpcDeclaration,
  ParsedScenario,
  ScenarioDeclaration,
} from "./schema/scenario.js";

/** 깊이까지 읽기 전용. 공개 함수의 입력에 쓴다 (ATOM-2). */
export type DeepReadonly<T> = T extends (infer U)[]
  ? readonly DeepReadonly<U>[]
  : T extends object
    ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T;

export type ResolvedRoll =
  | {
      /** 성공과 실패가 갈리는 굴림 */
      kind: "test";
      checkIndex: number;
      checkType: RulingCheck["type"];
      label: string;
      actor: { kind: "character" } | { kind: "npc"; npcId: string };
      mode: AdvantageMode;
      /** 굴린 d20. 유불리가 있으면 2개 */
      dice: number[];
      /** 쓴 눈 */
      kept: number;
      modifier: number;
      total: number;
      /** 난이도 또는 방어도. 숨김 */
      target: number;
      outcome: RollOutcome;
    }
  | {
      /** 굴리지 않고 넘어간 판정 */
      kind: "skipped";
      checkIndex: number;
      label: string;
      reason: "actor_defeated" | "target_defeated" | "character_down";
    }
  | {
      /** 피해량과 회복량의 굴림 */
      kind: "amount";
      /** 어느 연산의 굴림인가 */
      operationRef: string;
      purpose: "damage" | "heal";
      /** 실제로 굴린 식. 치명타면 주사위 수가 두 배 */
      expression: string;
      dice: number[];
      modifier: number;
      total: number;
      critical: boolean;
    };

export type OperationOrigin =
  "unconditional" | { checkIndex: number; branch: "success" | "failure" };

export interface OperationEffect {
  /** 요청된 수치 (굴림 결과 포함) */
  requested?: number;
  /** 범위 안으로 잘린 뒤 실제 적용된 수치 */
  applied?: number;
  /** 예: "npc_defeated", "stacked", "no_change" */
  note?: string;
}

export interface AppliedOperation {
  /** 판정자가 낸 그대로 */
  operation: StateOperation;
  origin: OperationOrigin;
  /** 실제로 일어난 변화 */
  effect: OperationEffect;
}

export interface ResolvedRuling {
  /** 판정자가 낸 그대로 */
  ruling: Ruling;
  /** 일어난 굴림을 순서대로 */
  rolls: ResolvedRoll[];
  appliedOperations: AppliedOperation[];
  nextState: GameState;
}
