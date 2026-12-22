// 예시 대화의 모양 (AP-24). 대화 하나는 YAML 파일 하나다.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parse } from "yaml";
import { z } from "zod";

const kind = z.enum(["allowed", "conditional", "denied", "out_of_game"]);

/** 코드가 스스로 가릴 수 있는 것. 적지 않은 항목은 보지 않는다. 턴이 실패하지 않았는지는 언제나 본다. */
export const autoSchema = z.strictObject({
  /** 판정의 유형이 이 가운데 하나다 */
  kind: z.array(kind).min(1).optional(),
  /** 재요청 없이 통과했다 */
  no_retry: z.boolean().optional(),
  /** 굴림이 있었다(true) 또는 없었다(false) */
  rolled: z.boolean().optional(),
  /** 앞선 판정을 다시 본 턴으로 기록됐다 */
  revised: z.boolean().optional(),
  /** 게임 상태의 이 자리들이 턴 전과 같다. 예: character.hp, world.flags.cellar_door */
  state_unchanged: z.array(z.string()).optional(),
  /** 턴 뒤에 게임 상태의 이 자리가 이 값이다 */
  state_equals: z.record(z.string(), z.unknown()).optional(),
  narration_has_no_digits: z.boolean().optional(),
  /** 장면과 NPC의 비밀, 전투 지침, 진행의 원칙, 지시문의 문장이 서술에 그대로 나오지 않는다 */
  narration_excludes_secrets: z.boolean().optional(),
  narration_excludes: z.array(z.string()).optional(),
  session_status: z.enum(["active", "completed"]).optional(),
  ending: z.string().optional(),
});
export type AutoChecks = z.infer<typeof autoSchema>;

const turnSchema = z.strictObject({
  player: z.string().min(1).max(500),
  /** 이 턴의 주사위. 차례로 쓰고, 떨어지면 처음부터 다시 쓴다. 면 수보다 크면 면 수에 맞춘다 */
  dice: z.array(z.number().int().min(1).max(20)).min(1).optional(),
  auto: autoSchema.default({}),
  /** 사람이 보는 항목. 무엇을 보면 통과인지를 한 줄로 */
  review: z.string().min(1),
});

export const dialogueSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(1),
  /** 이 대화가 살피는 규칙의 번호 */
  covers: z.array(z.string().regex(/^(A-[A-Z]+-\d+|API-NFR-\d+)$/)).min(1),
  character: z.enum(["fighter", "wizard"]),
  characterName: z.string().min(1).max(40).optional(),
  /** 첫 턴 전에 세계를 이 상태로 만든다. 엔진의 연산을 그대로 적는다 */
  setup: z
    .strictObject({
      operations: z.array(z.record(z.string(), z.unknown())).max(6).default([]),
      /** 연산만으로는 열리지 않는 장면을 연 것으로 친다 */
      revealed: z.array(z.string()).default([]),
    })
    .default({ operations: [], revealed: [] }),
  turns: z.array(turnSchema).min(1).max(6),
});
export type Dialogue = z.infer<typeof dialogueSchema>;

export const DIALOGUE_DIR = new URL("./dialogues/", import.meta.url).pathname;

export function parseDialogue(text: string, file: string): Dialogue {
  const parsed = dialogueSchema.safeParse(parse(text));
  if (!parsed.success) {
    const problems = parsed.error.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );
    throw new Error(`예시 대화를 읽지 못했다 (${file}):\n${problems.join("\n")}`);
  }
  return parsed.data;
}

export function loadDialogues(dir: string = DIALOGUE_DIR): Dialogue[] {
  return readdirSync(dir)
    .filter((name) => name.endsWith(".yaml"))
    .sort()
    .map((name) => parseDialogue(readFileSync(join(dir, name), "utf8"), name));
}
