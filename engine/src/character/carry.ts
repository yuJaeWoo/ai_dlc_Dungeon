// 모험의 마지막 상태에서 캐릭터로 옮길 것을 만든다 (CARRY-1).
import type { CharacterSheet, ItemSpec } from "@aidlc-dungeon/shared";
import type { DeepReadonly, GameState, StartingItem } from "../types.js";

export interface CarriedCharacter {
  sheet: CharacterSheet;
  /** buildInitialState가 받는 시작 소지품과 같은 모양 */
  items: StartingItem[];
}

export function toCarriedCharacter(state: DeepReadonly<GameState>): CarriedCharacter {
  const sheet = structuredClone(state.character) as CharacterSheet;
  // 캐릭터는 모험 밖에서 언제나 가득 찬 상태다
  sheet.hp = sheet.maxHp;
  for (const resource of sheet.resources) resource.current = resource.max;

  const items = state.inventory.map((entry) => {
    const item: ItemSpec = {
      name: entry.name,
      description: entry.description,
      kind: entry.kind,
    };
    if (entry.weapon !== undefined) item.weapon = { ...entry.weapon };
    if (entry.armor !== undefined) item.armor = { ...entry.armor };
    if (entry.shield !== undefined) item.shield = { ...entry.shield };
    return { item, quantity: entry.quantity };
  });
  return { sheet, items };
}
