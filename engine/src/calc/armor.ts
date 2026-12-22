// 방어도 (CALC-10).
import type { CharacterSheet, InventoryItem } from "@aidlc-dungeon/shared";
import type { DeepReadonly } from "../types.js";
import { modifierOf } from "./abilities.js";

/**
 * 가진 방어구 가운데 입을 수 있는 가장 좋은 것을 입은 것으로 본다.
 * "장착" 상태를 두지 않는다. 숙련되지 않은 방어구는 입지 못하는 것으로 본다.
 */
export function armorClass(
  sheet: DeepReadonly<CharacterSheet>,
  inventory: DeepReadonly<InventoryItem[]>,
): number {
  const dex = modifierOf(sheet, "dex");
  let best = 10 + dex;
  let shield = 0;
  for (const item of inventory) {
    if (item.armor !== undefined && sheet.armorProficiencies.includes(item.armor.category)) {
      const dexPart = item.armor.dexCap === null ? dex : Math.min(dex, item.armor.dexCap);
      best = Math.max(best, item.armor.baseAc + dexPart);
    }
    if (item.shield !== undefined && sheet.armorProficiencies.includes("shield")) {
      shield = Math.max(shield, item.shield.bonus);
    }
  }
  return best + shield;
}
