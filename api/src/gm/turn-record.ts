// 확정된 턴의 기록과 서술자에게 주는 "이번 턴에 일어난 일"의 모양.
//
// 턴 기록은 데이터베이스의 JSON 열에 들어간다. 읽을 때 이 스키마로 검사한다 (AP-19).
// NarrationBrief에는 난이도, 방어도, NPC의 HP 수치가 들어갈 자리가 없다 (A-NAR-2).

import { rulingSchema } from "@aidlc-dungeon/engine";
import { ATTITUDES, RECOVERY_KINDS, ADVANTAGE_MODES } from "@aidlc-dungeon/shared";
import { z } from "zod";

const outcomeSchema = z.enum(["success", "failure", "critical_success", "critical_failure"]);

const narrationRollSchema = z.strictObject({
  label: z.string(),
  /** "캐릭터" 또는 NPC의 이름 */
  actor: z.string(),
  outcome: z.union([outcomeSchema, z.literal("skipped")]),
  /** 아슬아슬했는가. 눈과 목표값은 주지 않는다 */
  margin: z.enum(["narrow", "clear"]).nullable(),
});

const narrationEffectSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("character_hp"),
    change: z.enum(["damaged", "healed"]),
    amount: z.number().int(),
    hpNow: z.number().int(),
    hpMax: z.number().int(),
  }),
  z.strictObject({
    kind: z.literal("npc_condition"),
    npcName: z.string(),
    condition: z.enum(["unhurt", "hurt", "badly_hurt", "down"]),
  }),
  z.strictObject({
    kind: z.literal("item"),
    change: z.enum(["gained", "lost"]),
    name: z.string(),
    quantity: z.number().int(),
  }),
  z.strictObject({ kind: z.literal("moved"), locationName: z.string() }),
  z.strictObject({
    kind: z.literal("attitude"),
    npcName: z.string(),
    attitude: z.enum(ATTITUDES),
  }),
  z.strictObject({ kind: z.literal("resource"), name: z.string(), left: z.number().int() }),
  z.strictObject({ kind: z.literal("rested"), restKind: z.enum(RECOVERY_KINDS) }),
]);

export const narrationBriefSchema = z.strictObject({
  kind: z.enum(["allowed", "conditional", "denied", "out_of_game"]),
  playerText: z.string(),
  /** 판정자가 쓴 이야기 속 이유 */
  hint: z.string(),
  condition: z.string().nullable(),
  /** 앞선 판정을 재검토한 턴인가 */
  revised: z.boolean(),
  rolls: z.array(narrationRollSchema),
  /** 실제로 일어난 변화를 글로 옮길 재료 */
  effects: z.array(narrationEffectSchema),
  /** 이 턴이 끝난 뒤 캐릭터의 HP가 0인가 */
  characterDown: z.boolean(),
  ending: z.strictObject({ id: z.string(), title: z.string() }).nullable(),
  leveledUp: z
    .strictObject({
      level: z.number().int(),
      featureNames: z.array(z.string()),
      spellPicks: z.number().int(),
    })
    .nullable(),
});

export type NarrationBrief = z.infer<typeof narrationBriefSchema>;
export type NarrationRoll = z.infer<typeof narrationRollSchema>;
export type NarrationEffect = z.infer<typeof narrationEffectSchema>;

const publicRollSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("test"),
    label: z.string(),
    actor: z.enum(["character", "npc"]),
    actorName: z.string().nullable(),
    mode: z.enum(ADVANTAGE_MODES),
    dice: z.array(z.number().int()),
    kept: z.number().int(),
    modifier: z.number().int().nullable(),
    total: z.number().int().nullable(),
    outcome: outcomeSchema,
  }),
  z.strictObject({
    kind: z.literal("amount"),
    purpose: z.enum(["damage", "heal"]),
    /** 예전에 저장된 굴림에는 없다 */
    sides: z
      .union([
        z.literal(4),
        z.literal(6),
        z.literal(8),
        z.literal(10),
        z.literal(12),
        z.literal(20),
      ])
      .optional(),
    dice: z.array(z.number().int()),
    modifier: z.number().int(),
    total: z.number().int(),
    critical: z.boolean(),
  }),
]);

export const turnRecordSchema = z.strictObject({
  /** 판정자가 낸 그대로. 내부 근거가 들어 있으므로 플레이어에게 가지 않는다 */
  ruling: rulingSchema,
  /** 화면에 보이는 굴림 (엔진의 toPublicRolls) */
  publicRolls: z.array(publicRollSchema),
  brief: narrationBriefSchema,
  /** 지난 턴으로 줄 때의 한 줄. 판정자용에는 수치가 있다 (A-CTX-8) */
  adjudicatorLine: z.string(),
  narratorLine: z.string(),
});

export type TurnRecord = z.infer<typeof turnRecordSchema>;
