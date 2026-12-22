// 장면 추적 (A-SCENE). 순수 함수다.
//
// 장면이 열렸는지는 코드가 게임 상태에서 계산한다. GM은 장면을 직접 열 수 없다.
// 엔진은 시나리오 전체를 알기 때문에, 닫힌 장면의 이름을 쓴 판정은 여기서 걸러 낸다.

import type { GameState, Ruling, StateOperation, Violation } from "@aidlc-dungeon/engine";

import type { RevealCondition, ScenarioFile, SceneDefinition } from "../content/scenario-file.js";

function isMet(when: RevealCondition, state: GameState): boolean {
  switch (when.kind) {
    case "start":
      return true;
    case "location":
      return (
        state.world.locationId === when.locationId ||
        state.world.visitedLocationIds.includes(when.locationId)
      );
    case "flag":
      return state.world.flags[when.key] === when.equals;
  }
}

/**
 * 열린 장면의 id를 열린 순서대로 돌려준다.
 * 한번 열린 장면은 닫히지 않는다 (A-SCENE-3). 새로 열린 장면은 파일에 적힌 순서대로 덧붙인다 (A-SCENE-7).
 */
export function revealScenes(
  file: ScenarioFile,
  state: GameState,
  alreadyRevealed: readonly string[],
): string[] {
  const known = new Set(file.scenes.map((scene) => scene.id));
  const revealed = alreadyRevealed.filter((id) => known.has(id));
  for (const scene of file.scenes) {
    if (!revealed.includes(scene.id) && isMet(scene.revealWhen, state)) revealed.push(scene.id);
  }
  return revealed;
}

/** 열린 장면을 열린 순서대로 */
export function openScenes(file: ScenarioFile, revealedIds: readonly string[]): SceneDefinition[] {
  return revealedIds.flatMap((id) => file.scenes.filter((scene) => scene.id === id));
}

/** 이번 판정에서 쓸 수 있는 이름. 판정자만 받는다 (A-SCENE-5). */
export interface DeclaredNames {
  /** 열린 장면의 장소와, 거기서 이어진 장소 */
  locations: { id: string; name: string }[];
  npcs: { id: string; name: string }[];
  flags: { key: string; label: string; values: string }[];
  items: { catalogId: string; name: string; note: string }[];
  milestones: { id: string; condition: string }[];
  endings: { id: string; title: string; condition: string }[];
}

export function declaredNames(file: ScenarioFile, revealedIds: readonly string[]): DeclaredNames {
  const open = openScenes(file, revealedIds);
  const allLocations = new Map(
    file.scenes.flatMap((scene) => scene.locations.map((location) => [location.id, location.name])),
  );
  const locationIds = new Set(
    open.flatMap((scene) => [
      ...scene.locations.map((location) => location.id),
      ...scene.connectedLocationIds,
    ]),
  );
  return {
    locations: [...locationIds].map((id) => ({ id, name: allLocations.get(id) ?? id })),
    npcs: open.flatMap((scene) => scene.npcs.map((npc) => ({ id: npc.id, name: npc.name }))),
    flags: open.flatMap((scene) =>
      scene.flags.map((flag) => ({
        key: flag.key,
        label: flag.label,
        values:
          flag.type.kind === "boolean"
            ? "true 또는 false"
            : flag.type.kind === "number"
              ? `${flag.type.min}에서 ${flag.type.max} 사이의 정수`
              : flag.type.values.join(" | "),
      })),
    ),
    items: open.flatMap((scene) =>
      scene.items.map((entry) => ({
        catalogId: entry.catalogId,
        name: entry.item.name,
        note: entry.note,
      })),
    ),
    milestones: open.flatMap((scene) => scene.milestones.map((milestone) => ({ ...milestone }))),
    endings: file.endings.map((ending) => ({ ...ending })),
  };
}

function closedNames(file: ScenarioFile, names: DeclaredNames) {
  const closed = (all: string[], open: string[]): Set<string> => {
    const allowed = new Set(open);
    return new Set(all.filter((id) => !allowed.has(id)));
  };
  return {
    locations: closed(
      file.scenes.flatMap((scene) => scene.locations.map((location) => location.id)),
      names.locations.map((location) => location.id),
    ),
    npcs: closed(
      file.scenes.flatMap((scene) => scene.npcs.map((npc) => npc.id)),
      names.npcs.map((npc) => npc.id),
    ),
    flags: closed(
      file.scenes.flatMap((scene) => scene.flags.map((flag) => flag.key)),
      names.flags.map((flag) => flag.key),
    ),
    items: closed(
      file.scenes.flatMap((scene) => scene.items.map((entry) => entry.catalogId)),
      names.items.map((entry) => entry.catalogId),
    ),
    milestones: closed(
      file.scenes.flatMap((scene) => scene.milestones.map((milestone) => milestone.id)),
      names.milestones.map((milestone) => milestone.id),
    ),
  };
}

/**
 * 판정이 닫힌 장면의 이름을 썼는지 본다 (A-SCENE-6).
 * 시나리오 어디에도 없는 이름은 엔진이 잡으므로 여기서는 보지 않는다.
 * 위반의 글은 판정자에게 돌아간다. 그 이름이 닫힌 장면에 있다는 것은 알리지 않는다.
 */
export function closedSceneViolations(
  ruling: Ruling,
  file: ScenarioFile,
  revealedIds: readonly string[],
): Violation[] {
  const closed = closedNames(file, declaredNames(file, revealedIds));
  const violations: Violation[] = [];
  const report = (path: string, what: string, name: string): void => {
    violations.push({
      code: "unknown_reference",
      rule: null,
      path,
      message: `${path}: 지금 쓸 수 있는 ${what}이 아니다: ${name}`,
    });
  };
  const checkNpc = (path: string, npcId: string): void => {
    if (closed.npcs.has(npcId)) report(path, "NPC", npcId);
  };
  const checkOperation = (operation: StateOperation, path: string): void => {
    switch (operation.op) {
      case "damage":
      case "heal":
        if (operation.target.kind === "npc") checkNpc(path, operation.target.npcId);
        break;
      case "meet_npc":
      case "set_attitude":
        checkNpc(path, operation.npcId);
        break;
      case "set_location":
        if (closed.locations.has(operation.locationId)) report(path, "장소", operation.locationId);
        break;
      case "set_flag":
        if (closed.flags.has(operation.key)) report(path, "표지", operation.key);
        break;
      case "add_item":
        if ("catalogId" in operation.source && closed.items.has(operation.source.catalogId)) {
          report(path, "물건", operation.source.catalogId);
        }
        break;
      case "level_up":
        if (closed.milestones.has(operation.milestoneId)) {
          report(path, "레벨 상승 지점", operation.milestoneId);
        }
        break;
      default:
        break;
    }
  };

  ruling.operations.forEach((operation, index) => {
    checkOperation(operation, `operations[${index}]`);
  });
  ruling.checks.forEach((check, index) => {
    const path = `checks[${index}]`;
    if (check.type === "attack") checkNpc(path, check.targetNpcId);
    if (check.type === "npc_attack" || check.type === "npc_save") checkNpc(path, check.npcId);
    check.onSuccess.forEach((operation, i) => {
      checkOperation(operation, `${path}.onSuccess[${i}]`);
    });
    check.onFailure.forEach((operation, i) => {
      checkOperation(operation, `${path}.onFailure[${i}]`);
    });
  });
  return violations;
}
