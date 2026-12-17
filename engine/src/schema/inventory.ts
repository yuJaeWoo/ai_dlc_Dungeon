import {
  ITEM_KINDS,
  WEAPON_ABILITIES,
  type InventoryItem,
  type ItemSpec,
} from "@aidlc-dungeon/shared";
import { z } from "zod";
import { parseDiceExpression } from "../dice/expression.js";
import { idSchema, intSchema, type Assert, type Same } from "./primitives.js";

export const weaponStatsSchema = z.strictObject({
  damage: z.string().min(1).max(16),
  ability: z.enum(WEAPON_ABILITIES),
});

export const armorStatsSchema = z.strictObject({
  category: z.enum(["light", "medium", "heavy"]),
  baseAc: intSchema,
  dexCap: intSchema.nullable(),
});

export const shieldStatsSchema = z.strictObject({ bonus: intSchema });

export const itemSpecSchema = z.strictObject({
  name: z.string().max(100),
  description: z.string().max(1000),
  kind: z.enum(ITEM_KINDS),
  weapon: weaponStatsSchema.optional(),
  armor: armorStatsSchema.optional(),
  shield: shieldStatsSchema.optional(),
});

export const inventoryItemSchema = itemSpecSchema.extend({
  id: idSchema,
  quantity: intSchema.min(1),
});

export type ItemSpecMatches = Assert<Same<z.infer<typeof itemSpecSchema>, ItemSpec>>;
export type InventoryItemMatches = Assert<Same<z.infer<typeof inventoryItemSchema>, InventoryItem>>;

/** 물건의 종류와 수치 필드가 맞는지 본다 (ITEM-2). 문제가 없으면 빈 배열. */
export function itemKindProblems(spec: ItemSpec): string[] {
  const problems: string[] = [];
  const expected: Record<"weapon" | "armor" | "shield", boolean> = {
    weapon: spec.kind === "weapon",
    armor: spec.kind === "armor",
    shield: spec.kind === "shield",
  };
  for (const field of ["weapon", "armor", "shield"] as const) {
    const present = spec[field] !== undefined;
    if (expected[field] && !present) {
      problems.push(`종류가 ${spec.kind}인 물건은 ${field} 수치가 있어야 한다.`);
    }
    if (!expected[field] && present) {
      problems.push(`종류가 ${spec.kind}인 물건은 ${field} 수치를 가질 수 없다.`);
    }
  }
  return problems;
}

/** 선언된 물건의 검사: 종류와 수치가 맞고 무기의 피해가 주사위 식이어야 한다. */
export function itemSpecProblems(spec: ItemSpec): string[] {
  const problems = itemKindProblems(spec);
  if (spec.weapon !== undefined && parseDiceExpression(spec.weapon.damage) === null) {
    problems.push(`무기의 피해 "${spec.weapon.damage}"는 주사위 식이 아니다.`);
  }
  return problems;
}
