// 서술자에게 보낼 요청을 만든다 (A-NAR-2, 3, AP-12). 순수 함수다.
//
// 서술자는 룰 문서, 진행의 원칙, 결말의 조건, 장면과 NPC의 비밀, 전투 지침, 판정의 내부 근거,
// 난이도와 방어도, NPC의 HP, 안 보이는 표지, 사건 기록, 닫힌 장면을 받지 않는다.
// 여기에 넣는 값은 모두 서술자용으로 따로 옮겨 담은 것이다.

import type { PlayerVisibleState } from "@aidlc-dungeon/shared";

import type { ContentBundle } from "../../content/bundle.js";
import type { LlmRequest, PromptBlock } from "../../llm/llm-client.js";
import { NARRATOR_PROMPT } from "../prompts/narrator.js";
import { openScenes } from "../scene-tracker.js";
import type { NarrationBrief } from "../turn-record.js";
import {
  historyEntries,
  type HistoryNote,
  type HistoryOptions,
  type HistoryTurn,
} from "./history.js";
import { scenarioCommonForNarrator, sceneForNarrator } from "./scene-text.js";
import { dataSection } from "./serialize.js";

export interface NarratorContext {
  bundle: ContentBundle;
  revealedSceneIds: readonly string[];
  /** 지난 턴. 요약은 서술자용(수치 없음)이다 */
  history: readonly HistoryTurn[];
  notes: readonly HistoryNote[];
  /** 화면에 보이는 상태 (엔진의 toPlayerVisible) */
  visible: PlayerVisibleState;
  brief: NarrationBrief;
}

function withBreakpoint(texts: readonly string[]): PromptBlock[] {
  return texts.map((text, index) =>
    index === texts.length - 1 ? { text, cacheBreakpoint: true as const } : { text },
  );
}

function system(bundle: ContentBundle): PromptBlock[] {
  return [{ text: NARRATOR_PROMPT }, { text: scenarioCommonForNarrator(bundle.scenarioFile) }];
}

export function buildNarratorRequest(
  ctx: NarratorContext,
  historyOptions: HistoryOptions,
): LlmRequest {
  const scenes = openScenes(ctx.bundle.scenarioFile, ctx.revealedSceneIds).map(sceneForNarrator);
  const history = historyEntries(ctx.history, ctx.notes, historyOptions);
  return {
    system: system(ctx.bundle),
    user: [
      ...withBreakpoint([...scenes, ...history]),
      {
        text: [
          dataSection("화면에 보이는 상태", ctx.visible),
          dataSection("this_turn", ctx.brief),
        ].join("\n\n"),
      },
    ],
  };
}

/** 첫 장면의 서술. 판정자를 거치지 않는다 (A-SESS-5). */
export function buildOpeningRequest(
  bundle: ContentBundle,
  revealedSceneIds: readonly string[],
  visible: PlayerVisibleState,
): LlmRequest {
  const scenes = openScenes(bundle.scenarioFile, revealedSceneIds).map(sceneForNarrator);
  return {
    system: system(bundle),
    user: [
      ...scenes.map((text) => ({ text })),
      {
        text: [
          dataSection("화면에 보이는 상태", visible),
          dataSection("this_turn", { opening: true }),
        ].join("\n\n"),
      },
    ],
  };
}
