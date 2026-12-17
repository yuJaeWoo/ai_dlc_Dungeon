// JSON 열을 읽을 때의 검사 (AP-19). 통과하지 못한 값은 저장소 밖으로 나가지 않는다.

import {
  characterSheetSchema,
  itemSpecSchema,
  parseGameState,
  type GameState,
} from "@aidlc-dungeon/engine";
import { z } from "zod";

import { turnRecordSchema, type TurnRecord } from "../gm/turn-record.js";

export class StoredDataError extends Error {
  constructor(what: string) {
    super(`저장된 값의 모양이 올바르지 않다: ${what}`);
    this.name = "StoredDataError";
  }
}

const carriedItemsSchema = z.array(
  z.strictObject({ item: itemSpecSchema, quantity: z.number().int().min(1) }),
);
const sceneIdsSchema = z.array(z.string().min(1));
const notesSchema = z.array(
  z.strictObject({ afterSeq: z.number().int().min(0), text: z.string().min(1) }),
);

function read<S extends z.ZodType>(schema: S, value: unknown, what: string): z.infer<S> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new StoredDataError(what);
  return parsed.data;
}

export const readSheet = (value: unknown): z.infer<typeof characterSheetSchema> =>
  read(characterSheetSchema, value, "Character.sheet");
export const readItems = (value: unknown): z.infer<typeof carriedItemsSchema> =>
  read(carriedItemsSchema, value, "Character.items");
export const readSceneIds = (value: unknown): string[] =>
  read(sceneIdsSchema, value, "revealedSceneIds");
export const readNotes = (value: unknown): z.infer<typeof notesSchema> =>
  read(notesSchema, value, "Session.notes");
export const readTurnRecord = (value: unknown): TurnRecord =>
  read(turnRecordSchema, value, "Turn.resolved");

export function readState(value: unknown): GameState {
  const parsed = parseGameState(value);
  if (!parsed.ok) throw new StoredDataError("Session.state");
  return parsed.value;
}
