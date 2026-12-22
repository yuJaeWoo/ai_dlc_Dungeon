// 스트림에서 읽은 값이 TurnEvent의 모양인지 본다 (WP-5).
// type과 그 종류가 가져야 할 필드만 본다. 깨진 줄 하나가 화면을 넘어뜨리지 않게 하려는 것이다.
import type { TurnEvent } from "@aidlc-dungeon/shared";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const STAGES = ["adjudicating", "retrying", "narrating"];
const STATUSES = ["active", "completed"];
const REASONS = [
  "key_missing",
  "key_invalid",
  "key_limit",
  "gm_unavailable",
  "gm_declined",
  "ruling_rejected",
  "internal",
];
const RETRIES = ["resend_action", "resume_narration", "fix_key"];

const oneOf = (value: unknown, allowed: string[]): boolean =>
  typeof value === "string" && allowed.includes(value);

function isRoll(value: unknown): boolean {
  if (!isRecord(value) || !Array.isArray(value["dice"])) return false;
  if (!value["dice"].every((die) => typeof die === "number")) return false;
  if (value["kind"] === "test") {
    return typeof value["label"] === "string" && typeof value["outcome"] === "string";
  }
  if (value["kind"] === "amount") {
    return typeof value["total"] === "number" && typeof value["purpose"] === "string";
  }
  return false;
}

function isVisibleState(value: unknown): boolean {
  return (
    isRecord(value) &&
    isRecord(value["character"]) &&
    isRecord(value["derived"]) &&
    Array.isArray(value["inventory"]) &&
    isRecord(value["location"]) &&
    Array.isArray(value["npcs"]) &&
    Array.isArray(value["progress"])
  );
}

/** TurnEvent면 그대로, 아니면 null. */
export function parseTurnEvent(value: unknown): TurnEvent | null {
  if (!isRecord(value)) return null;
  switch (value["type"]) {
    case "turn_started":
      return typeof value["turnId"] === "string" ? (value as TurnEvent) : null;
    case "stage":
      return oneOf(value["stage"], STAGES) ? (value as TurnEvent) : null;
    case "roll":
      return isRoll(value["roll"]) ? (value as TurnEvent) : null;
    case "narration_delta":
      return typeof value["text"] === "string" ? (value as TurnEvent) : null;
    case "state_updated":
      return isVisibleState(value["state"]) ? (value as TurnEvent) : null;
    case "turn_completed":
      return typeof value["turnId"] === "string" && oneOf(value["sessionStatus"], STATUSES)
        ? (value as TurnEvent)
        : null;
    case "turn_failed":
      return oneOf(value["reason"], REASONS) && oneOf(value["retry"], RETRIES)
        ? (value as TurnEvent)
        : null;
    default:
      return null;
  }
}
