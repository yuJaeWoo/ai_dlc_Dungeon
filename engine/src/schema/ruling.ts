// 판정: AI가 낸 신뢰할 수 없는 입력 (CORE-NFR-6, 7, 8).
//
// 여기서는 모양과 절대 한계만 본다. 시나리오별로 조정된 상한과 선언된 이름은
// ruling/validate.ts가 본다. 스키마는 시나리오를 모르기 때문이다.
import { z } from "zod";
import { HARD_LIMITS, TEXT_LIMITS } from "../limits.js";
import { itemSpecSchema } from "./inventory.js";
import {
  abilityIdSchema,
  advantageModeSchema,
  attitudeSchema,
  difficultyTierSchema,
  flagValueSchema,
  idSchema,
  intSchema,
  recoveryKindSchema,
  skillIdSchema,
} from "./primitives.js";

/** 피해량과 회복량 */
export const amountSchema = z.union([
  intSchema,
  z.strictObject({ dice: z.string().min(1).max(16), ability: abilityIdSchema.optional() }),
  z.strictObject({ weaponItemId: idSchema }),
]);

const hpTargetSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("character") }),
  z.strictObject({ kind: z.literal("npc"), npcId: idSchema }),
]);

const itemSourceSchema = z.union([
  z.strictObject({ catalogId: idSchema }),
  z.strictObject({ adhoc: itemSpecSchema }),
]);

export const stateOperationSchema = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("damage"), target: hpTargetSchema, amount: amountSchema }),
  z.strictObject({ op: z.literal("heal"), target: hpTargetSchema, amount: amountSchema }),
  z.strictObject({ op: z.literal("spend_resource"), resourceId: idSchema, amount: intSchema }),
  z.strictObject({ op: z.literal("rest"), kind: recoveryKindSchema }),
  z.strictObject({ op: z.literal("add_item"), source: itemSourceSchema, quantity: intSchema }),
  z.strictObject({ op: z.literal("remove_item"), itemId: idSchema, quantity: intSchema }),
  z.strictObject({ op: z.literal("set_location"), locationId: idSchema }),
  z.strictObject({ op: z.literal("meet_npc"), npcId: idSchema }),
  z.strictObject({ op: z.literal("set_attitude"), npcId: idSchema, attitude: attitudeSchema }),
  z.strictObject({ op: z.literal("set_flag"), key: idSchema, value: flagValueSchema }),
  z.strictObject({ op: z.literal("append_event"), text: z.string().max(2000) }),
  z.strictObject({ op: z.literal("level_up"), milestoneId: idSchema }),
  z.strictObject({ op: z.literal("end_session"), endingId: idSchema }),
]);

const branchSchema = z.array(stateOperationSchema).max(HARD_LIMITS.maxBranchOperations);
const labelSchema = z.string().max(TEXT_LIMITS.label);

const proficiencySchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("none") }),
  z.strictObject({ kind: z.literal("skill"), skill: skillIdSchema }),
  z.strictObject({ kind: z.literal("save") }),
]);

export const rulingCheckSchema = z.discriminatedUnion("type", [
  // 캐릭터의 능력 판정, 기술 판정, 내성 굴림
  z.strictObject({
    type: z.literal("check"),
    label: labelSchema,
    ability: abilityIdSchema,
    proficiency: proficiencySchema,
    difficulty: difficultyTierSchema,
    mode: advantageModeSchema,
    onSuccess: branchSchema,
    onFailure: branchSchema,
  }),
  // 캐릭터의 공격
  z.strictObject({
    type: z.literal("attack"),
    label: labelSchema,
    ability: abilityIdSchema,
    targetNpcId: idSchema,
    mode: advantageModeSchema,
    onSuccess: branchSchema,
    onFailure: branchSchema,
  }),
  // NPC가 캐릭터를 공격
  z.strictObject({
    type: z.literal("npc_attack"),
    label: labelSchema,
    npcId: idSchema,
    attackBonus: intSchema,
    mode: advantageModeSchema,
    onSuccess: branchSchema,
    onFailure: branchSchema,
  }),
  // NPC가 캐릭터의 주문이나 능력에 저항
  z.strictObject({
    type: z.literal("npc_save"),
    label: labelSchema,
    npcId: idSchema,
    saveBonus: intSchema,
    dcAbility: abilityIdSchema,
    mode: advantageModeSchema,
    onSuccess: branchSchema,
    onFailure: branchSchema,
  }),
]);

export const rulingSchema = z.strictObject({
  kind: z.enum(["allowed", "conditional", "denied", "out_of_game"]),
  /** 내부 근거. 숨김 */
  rationale: z.string().max(TEXT_LIMITS.rationale),
  /** conditional일 때 필요한 조건 */
  condition: z.string().max(TEXT_LIMITS.condition).optional(),
  /** 주사위와 무관하게 적용할 연산. 판정보다 먼저 적용된다 */
  operations: z.array(stateOperationSchema).max(HARD_LIMITS.maxOperations),
  /** 차례로 굴린다 */
  checks: z.array(rulingCheckSchema).max(HARD_LIMITS.maxChecks),
  /** 이의 제기로 앞선 판정을 재검토한 경우 */
  revisesTurnId: idSchema.optional(),
});

export type Amount = z.infer<typeof amountSchema>;
export type HpTarget = z.infer<typeof hpTargetSchema>;
export type StateOperation = z.infer<typeof stateOperationSchema>;
export type RulingCheck = z.infer<typeof rulingCheckSchema>;
export type Ruling = z.infer<typeof rulingSchema>;
