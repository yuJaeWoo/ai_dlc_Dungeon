// 판정자에게 보낼 요청을 만든다 (A-CTX, AP-9). 순수 함수다.
//
// 순서: 지시문 → 룰 문서 → 시나리오 공통 → 열린 장면 → 지난 턴 → 현재 상태 → 이번 턴.
// 앞에 있을수록 덜 바뀐다. 같은 입력에서는 글자 하나까지 같은 요청이 나온다 (A-CTX-10).

import { derivedStats, type GameState } from "@aidlc-dungeon/engine";

import type { ContentBundle } from "../../content/bundle.js";
import type { LlmRequest, PromptBlock } from "../../llm/llm-client.js";
import { ADJUDICATOR_PROMPT } from "../prompts/adjudicator.js";
import { declaredNames, openScenes } from "../scene-tracker.js";
import {
  historyEntries,
  type HistoryNote,
  type HistoryOptions,
  type HistoryTurn,
} from "./history.js";
import { scenarioCommonForAdjudicator, sceneForAdjudicator } from "./scene-text.js";
import { dataSection } from "./serialize.js";

export interface AdjudicatorContext {
  bundle: ContentBundle;
  /** 열린 장면. 열린 순서대로 */
  revealedSceneIds: readonly string[];
  /** 지난 턴. 요약은 판정자용(수치 포함)이다 */
  history: readonly HistoryTurn[];
  notes: readonly HistoryNote[];
  state: GameState;
  turnSeq: number;
  playerText: string;
  /** 앞선 판정이 통과하지 못해 다시 요청할 때 (A-TURN-4) */
  retry?: { previousOutput: unknown; violations: readonly string[] };
}

/**
 * 판정자가 보는 현재 상태. 닫힌 장면의 NPC, 표지, 레벨 상승 지점은 담지 않는다 (A-SCENE-5).
 * 엔진의 상태는 시나리오 전체의 NPC와 표지를 갖고 있으므로 여기서 걸러 낸다.
 */
export function stateForAdjudicator(
  state: GameState,
  bundle: ContentBundle,
  revealedSceneIds: readonly string[],
): unknown {
  const open = openScenes(bundle.scenarioFile, revealedSceneIds);
  const names = declaredNames(bundle.scenarioFile, revealedSceneIds);
  const milestoneIds = new Set(names.milestones.map((milestone) => milestone.id));
  const location = bundle.scenario.locations.find((l) => l.id === state.world.locationId);

  return {
    character: state.character,
    derived: derivedStats(state.character, state.inventory),
    inventory: state.inventory,
    location: { id: state.world.locationId, name: location?.name ?? state.world.locationId },
    visited_location_ids: state.world.visitedLocationIds,
    npcs: open.flatMap((scene) =>
      scene.npcs.map((npc) => {
        const current = state.world.npcs[npc.id];
        return {
          id: npc.id,
          name: npc.name,
          attitude: current?.attitude ?? npc.initialAttitude,
          met: current?.met ?? false,
          hp: current?.hp ?? null,
          max_hp: npc.combat?.maxHp ?? null,
          armor_class: npc.combat?.armorClass ?? null,
          defeated: current?.defeated ?? false,
        };
      }),
    ),
    flags: open.flatMap((scene) =>
      scene.flags.map((flag) => ({
        key: flag.key,
        value: state.world.flags[flag.key] ?? flag.initial,
        shown_to_player: flag.visible,
      })),
    ),
    events: state.world.events,
    used_milestones: state.world.usedMilestones.filter((id) => milestoneIds.has(id)),
    ending: state.world.ending,
  };
}

/** 마지막 조각에 재사용 지점을 붙인다 */
function withBreakpoint(texts: readonly string[]): PromptBlock[] {
  return texts.map((text, index) =>
    index === texts.length - 1 ? { text, cacheBreakpoint: true as const } : { text },
  );
}

export function buildAdjudicatorRequest(
  ctx: AdjudicatorContext,
  historyOptions: HistoryOptions,
): LlmRequest {
  const file = ctx.bundle.scenarioFile;
  const scenes = openScenes(file, ctx.revealedSceneIds).map(sceneForAdjudicator);
  const history = historyEntries(ctx.history, ctx.notes, historyOptions);

  const current = [
    dataSection("현재 상태", stateForAdjudicator(ctx.state, ctx.bundle, ctx.revealedSceneIds)),
    dataSection("쓸 수 있는 이름", declaredNames(file, ctx.revealedSceneIds)),
    dataSection("이번 턴", { turn: ctx.turnSeq, player_text: ctx.playerText }),
  ];
  if (ctx.retry !== undefined) {
    // 같은 입력의 맨 뒤에 붙인다. 앞부분은 그대로 읽힌다
    current.push(
      dataSection("앞서 낸 판정 (규칙에 맞지 않아 돌려보냄)", ctx.retry.previousOutput),
      dataSection("위반", ctx.retry.violations),
    );
  }

  return {
    // 지점 1: 여기까지는 같은 콘텐츠 묶음을 쓰는 모든 세션에서 같다
    system: withBreakpoint([
      ADJUDICATOR_PROMPT,
      `# 룰 문서\n\n${ctx.bundle.ruleText.trim()}`,
      scenarioCommonForAdjudicator(file),
    ]),
    // 지점 2: 여기까지는 턴이 지날 때 뒤에 덧붙기만 한다
    user: [...withBreakpoint([...scenes, ...history]), { text: current.join("\n\n") }],
  };
}
