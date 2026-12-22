// 시나리오 파일의 모양과 형식 검사 (A-CONTENT-3).
//
// 엔진은 장면의 구분 없이 시나리오 전체를 안다. 장면은 GM에게 주는 글을 가리는 데만 쓴다.

import {
  ADJUSTABLE_LIMITS,
  itemSpecSchema,
  parseScenarioDeclaration,
  type ParsedScenario,
} from "@aidlc-dungeon/engine";
import { ATTITUDES } from "@aidlc-dungeon/shared";
import { z } from "zod";

const id = z.string().min(1).max(64);
const prose = z.string().min(1).max(6000);
const flagValue = z.union([z.boolean(), z.number().int(), z.string().max(200)]);

const revealSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("start") }),
  z.strictObject({ kind: z.literal("location"), locationId: id }),
  z.strictObject({ kind: z.literal("flag"), key: id, equals: flagValue }),
]);

const sceneNpcSchema = z.strictObject({
  id,
  name: z.string().min(1).max(60),
  initialAttitude: z.enum(ATTITUDES),
  combat: z.strictObject({ maxHp: z.number().int(), armorClass: z.number().int() }).nullable(),
  /** 성격, 말투, 원하는 것 */
  profile: prose,
  /** 숨겨진 사정. 판정자만 읽는다 */
  secrets: z.string().max(6000),
  /** 공격 보너스, 피해 식, 내성 보너스, 날램. 판정자만 읽는다 */
  combatNotes: z.string().min(1).max(2000).nullable(),
});

const flagSchema = z.strictObject({
  key: id,
  label: z.string().min(1).max(60),
  visible: z.boolean(),
  type: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("boolean") }),
    z.strictObject({ kind: z.literal("number"), min: z.number().int(), max: z.number().int() }),
    z.strictObject({ kind: z.literal("enum"), values: z.array(z.string().min(1).max(60)).min(1) }),
  ]),
  initial: flagValue,
});

const sceneSchema = z.strictObject({
  id,
  title: z.string().min(1).max(60),
  revealWhen: revealSchema,
  locations: z.array(z.strictObject({ id, name: z.string().min(1).max(60) })).max(50),
  /** GM이 읽는 장면 설명 */
  description: prose,
  /** 숨겨진 사정. 판정자만 읽는다 */
  secrets: z.string().max(6000),
  /** 여기서 보이는 다른 곳 */
  exits: z.string().max(2000),
  connectedLocationIds: z.array(id).max(50),
  npcs: z.array(sceneNpcSchema).max(50),
  flags: z.array(flagSchema).max(50),
  items: z
    .array(z.strictObject({ catalogId: id, item: itemSpecSchema, note: z.string().max(600) }))
    .max(100),
  milestones: z.array(z.strictObject({ id, condition: z.string().min(1).max(600) })).max(20),
});

const limitsSchema = z.strictObject(
  Object.fromEntries(ADJUSTABLE_LIMITS.map((key) => [key, z.number().int().optional()])) as Record<
    (typeof ADJUSTABLE_LIMITS)[number],
    z.ZodOptional<z.ZodNumber>
  >,
);

export const scenarioFileSchema = z.strictObject({
  id,
  title: z.string().min(1).max(60),
  /** 모험 목록에 보이는 소개. 숨길 내용을 쓰지 않는다 */
  summary: z.string().min(1).max(300),
  estimatedMinutes: z.number().int().min(1).max(600),
  premise: prose,
  gmGuidance: prose,
  onCharacterDown: z.string().max(6000),
  endings: z
    .array(
      z.strictObject({
        id,
        title: z.string().min(1).max(60),
        condition: z.string().min(1).max(600),
      }),
    )
    .max(50),
  limits: limitsSchema.optional(),
  startLocationId: id,
  scenes: z.array(sceneSchema).max(50),
});

export type ScenarioFile = z.infer<typeof scenarioFileSchema>;
export type SceneDefinition = z.infer<typeof sceneSchema>;
export type SceneNpc = z.infer<typeof sceneNpcSchema>;
export type RevealCondition = z.infer<typeof revealSchema>;

export type ScenarioFileResult =
  | { ok: true; value: { file: ScenarioFile; scenario: ParsedScenario } }
  | { ok: false; problems: string[] };

/** 시작 장면에서 조건을 따라 닿을 수 있는 장면의 id */
function reachableScenes(file: ScenarioFile): Set<string> {
  const reached = new Set<string>();
  for (const scene of file.scenes) {
    if (scene.revealWhen.kind === "start") reached.add(scene.id);
  }
  for (;;) {
    const open = file.scenes.filter((scene) => reached.has(scene.id));
    const locations = new Set(
      open.flatMap((scene) => [
        ...scene.locations.map((location) => location.id),
        ...scene.connectedLocationIds,
      ]),
    );
    const flags = new Set(open.flatMap((scene) => scene.flags.map((flag) => flag.key)));
    let grew = false;
    for (const scene of file.scenes) {
      if (reached.has(scene.id)) continue;
      const when = scene.revealWhen;
      const canOpen =
        (when.kind === "location" && locations.has(when.locationId)) ||
        (when.kind === "flag" && flags.has(when.key));
      if (canOpen) {
        reached.add(scene.id);
        grew = true;
      }
    }
    if (!grew) return reached;
  }
}

/** 시나리오 파일에서 엔진에 넘길 선언을 만든다. 모든 장면의 것을 모은다. */
export function toDeclarationInput(file: ScenarioFile): unknown {
  return {
    id: file.id,
    startLocationId: file.startLocationId,
    locations: file.scenes.flatMap((scene) => scene.locations),
    npcs: file.scenes.flatMap((scene) =>
      scene.npcs.map((npc) => ({
        id: npc.id,
        name: npc.name,
        initialAttitude: npc.initialAttitude,
        combat: npc.combat,
      })),
    ),
    flags: file.scenes.flatMap((scene) => scene.flags),
    items: file.scenes.flatMap((scene) =>
      scene.items.map((entry) => ({ catalogId: entry.catalogId, item: entry.item })),
    ),
    milestones: file.scenes.flatMap((scene) => scene.milestones.map((milestone) => milestone.id)),
    endings: file.endings.map((ending) => ending.id),
    ...(file.limits === undefined ? {} : { limits: file.limits }),
  };
}

export function parseScenarioFile(input: unknown): ScenarioFileResult {
  const parsed = scenarioFileSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
    };
  }
  const file = parsed.data;
  const problems: string[] = [];

  if (file.scenes.length === 0) problems.push("scenes: 장면이 하나 이상 있어야 한다");
  if (new Set(file.scenes.map((scene) => scene.id)).size !== file.scenes.length) {
    problems.push("scenes: 장면의 id가 겹친다");
  }
  const startScenes = file.scenes.filter((scene) => scene.revealWhen.kind === "start");
  if (startScenes.length !== 1) {
    problems.push("scenes: 시작 장면은 정확히 하나여야 한다");
  } else if (!startScenes[0]?.locations.some((location) => location.id === file.startLocationId)) {
    problems.push("startLocationId: 시작 장소가 시작 장면에 없다");
  }
  if (file.onCharacterDown.trim() === "") {
    problems.push("onCharacterDown: 캐릭터가 쓰러졌을 때의 처리가 비어 있다");
  }
  if (file.endings.length === 0) problems.push("endings: 결말이 하나 이상 있어야 한다");

  const locationIds = new Set(file.scenes.flatMap((scene) => scene.locations.map((l) => l.id)));
  const flags = new Map(
    file.scenes.flatMap((scene) => scene.flags.map((flag) => [flag.key, flag])),
  );
  for (const scene of file.scenes) {
    const when = scene.revealWhen;
    if (when.kind === "location" && !locationIds.has(when.locationId)) {
      problems.push(`scenes.${scene.id}.revealWhen: 선언되지 않은 장소 ${when.locationId}`);
    }
    if (when.kind === "flag") {
      const flag = flags.get(when.key);
      if (flag === undefined) {
        problems.push(`scenes.${scene.id}.revealWhen: 선언되지 않은 표지 ${when.key}`);
      } else {
        const fits =
          (flag.type.kind === "boolean" && typeof when.equals === "boolean") ||
          (flag.type.kind === "number" && typeof when.equals === "number") ||
          (flag.type.kind === "enum" &&
            typeof when.equals === "string" &&
            flag.type.values.includes(when.equals));
        if (!fits) {
          problems.push(`scenes.${scene.id}.revealWhen: 표지 ${when.key}가 가질 수 없는 값이다`);
        }
      }
    }
    for (const locationId of scene.connectedLocationIds) {
      if (!locationIds.has(locationId)) {
        problems.push(`scenes.${scene.id}.connectedLocationIds: 선언되지 않은 장소 ${locationId}`);
      }
    }
    for (const npc of scene.npcs) {
      if (npc.combat !== null && npc.combatNotes === null) {
        problems.push(
          `scenes.${scene.id}.npcs.${npc.id}: 전투 수치가 있으면 전투 지침도 있어야 한다`,
        );
      }
    }
  }
  const reached = reachableScenes(file);
  for (const scene of file.scenes) {
    if (!reached.has(scene.id)) problems.push(`scenes.${scene.id}: 닿을 수 없는 장면이다`);
  }
  if (problems.length > 0) return { ok: false, problems };

  const declaration = parseScenarioDeclaration(toDeclarationInput(file));
  if (!declaration.ok) {
    return { ok: false, problems: declaration.errors.map((violation) => violation.message) };
  }
  return { ok: true, value: { file, scenario: declaration.value } };
}
