// 게임 상태.
import { z } from "zod";
import { fail, ok, type Result, type Violation } from "../result.js";
import { characterSheetSchema } from "./character.js";
import { inventoryItemSchema } from "./inventory.js";
import { issuesToViolations } from "./issues.js";
import { attitudeSchema, flagValueSchema, idSchema, intSchema } from "./primitives.js";

const npcStateSchema = z.strictObject({
  attitude: attitudeSchema,
  /** 플레이어가 만난 적이 있는가 */
  met: z.boolean(),
  /** 싸울 수 없는 NPC는 null */
  hp: intSchema.min(0).nullable(),
  defeated: z.boolean(),
});

const eventEntrySchema = z.strictObject({
  seq: intSchema.min(1),
  text: z.string().min(1).max(200),
});

const worldStateSchema = z.strictObject({
  locationId: idSchema,
  visitedLocationIds: z.array(idSchema).max(500),
  npcs: z.record(idSchema, npcStateSchema),
  flags: z.record(idSchema, flagValueSchema),
  /** 사건 기록. 덧붙이기만 한다 */
  events: z.array(eventEntrySchema).max(100_000),
  usedMilestones: z.array(idSchema).max(20),
  /** 결말에 이르면 그 id */
  ending: idSchema.nullable(),
});

export const gameStateSchema = z.strictObject({
  character: characterSheetSchema,
  inventory: z.array(inventoryItemSchema).max(1000),
  world: worldStateSchema,
  /** 다음에 붙일 소지품 번호 */
  nextItemSeq: intSchema.min(1),
});

export type GameState = z.infer<typeof gameStateSchema>;
export type WorldState = z.infer<typeof worldStateSchema>;
export type NpcState = z.infer<typeof npcStateSchema>;
export type EventEntry = z.infer<typeof eventEntrySchema>;

/**
 * 저장된 게임 상태의 모양을 검사한다.
 * 엔진은 매 턴 상태를 다시 검사하지 않는다. 저장소에서 읽어 올 때 쓸지는 부르는 쪽이 정한다.
 */
export function parseGameState(input: unknown): Result<GameState, Violation> {
  const parsed = gameStateSchema.safeParse(input);
  if (!parsed.success) return fail(issuesToViolations(parsed.error));
  return ok(parsed.data);
}
