// 소지품.

export const ITEM_KINDS = ["weapon", "armor", "shield", "gear", "consumable"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const ARMOR_CATEGORIES = ["light", "medium", "heavy", "shield"] as const;
export type ArmorCategory = (typeof ARMOR_CATEGORIES)[number];

export const WEAPON_ABILITIES = ["str", "dex", "finesse"] as const;
/** finesse는 근력과 민첩 중 수정치가 높은 쪽을 쓴다. */
export type WeaponAbility = (typeof WEAPON_ABILITIES)[number];

export interface WeaponStats {
  /** 주사위 식. 예: "1d8" */
  damage: string;
  ability: WeaponAbility;
}

export interface ArmorStats {
  category: "light" | "medium" | "heavy";
  baseAc: number;
  /** 민첩 수정치 상한. null은 상한 없음, 0은 민첩을 더하지 않음 */
  dexCap: number | null;
}

export interface ShieldStats {
  bonus: number;
}

/** 아직 id와 수량이 없는 물건의 명세. */
export interface ItemSpec {
  name: string;
  description: string;
  kind: ItemKind;
  weapon?: WeaponStats | undefined;
  armor?: ArmorStats | undefined;
  shield?: ShieldStats | undefined;
}

export interface InventoryItem extends ItemSpec {
  /** 엔진이 붙인다 */
  id: string;
  quantity: number;
}
