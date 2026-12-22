// 플레이어에게 보이는 것. 숨겨야 하는 값은 이 파일의 타입에 들어 있지 않다.
import type { CharacterSheet } from "./character.js";
import type { InventoryItem } from "./inventory.js";
import type { AbilityId, AdvantageMode, Attitude } from "./primitives.js";

export type FlagValue = boolean | number | string;

export interface PlayerVisibleState {
  character: CharacterSheet;
  derived: {
    abilityModifiers: Record<AbilityId, number>;
    armorClass: number;
    spellSaveDc: number | null;
  };
  inventory: InventoryItem[];
  location: { id: string; name: string };
  /** 만난 NPC만 */
  npcs: { id: string; name: string; attitude: Attitude }[];
  /** 보이는 표지만 */
  progress: { key: string; label: string; value: FlagValue }[];
  ended: boolean;
}

export type RollOutcome = "success" | "failure" | "critical_success" | "critical_failure";

/** 게임에서 쓰는 주사위의 면 수 */
export type DieSides = 4 | 6 | 8 | 10 | 12 | 20;

/** 화면에 보여 주는 굴림 결과. 난이도와 방어도는 들어가지 않는다. */
export type PublicRoll =
  | {
      kind: "test";
      label: string;
      actor: "character" | "npc";
      /** NPC일 때 이름 */
      actorName: string | null;
      mode: AdvantageMode;
      dice: number[];
      kept: number;
      /** NPC의 굴림은 null */
      modifier: number | null;
      /** NPC의 굴림은 null */
      total: number | null;
      outcome: RollOutcome;
    }
  | {
      kind: "amount";
      purpose: "damage" | "heal";
      /** 굴린 주사위의 면 수. 화면이 주사위의 모양을 고르는 데 쓴다. 예전에 저장된 굴림에는 없다 */
      sides?: DieSides;
      dice: number[];
      modifier: number;
      total: number;
      critical: boolean;
    };
