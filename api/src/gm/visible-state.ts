// 화면에 보이는 상태 (A-SCENE-5).
//
// 엔진은 장면을 모른다. 엔진의 toPlayerVisible은 "보이는 표지"를 시나리오 전체에서 고르므로,
// 아직 열리지 않은 장면의 표지 이름("약초꾼을 찾음")이 앞일을 알려 버린다.
// 플레이어와 서술자에게 가는 상태는 반드시 이 함수를 거친다.

import { toPlayerVisible, type GameState } from "@aidlc-dungeon/engine";
import type { PlayerVisibleState } from "@aidlc-dungeon/shared";

import type { ContentBundle } from "../content/bundle.js";
import { openScenes } from "./scene-tracker.js";

export function visibleState(
  state: GameState,
  bundle: ContentBundle,
  revealedSceneIds: readonly string[],
): PlayerVisibleState {
  const visible = toPlayerVisible(state, bundle.scenario);
  const openFlags = new Set(
    openScenes(bundle.scenarioFile, revealedSceneIds).flatMap((scene) =>
      scene.flags.map((flag) => flag.key),
    ),
  );
  return { ...visible, progress: visible.progress.filter((flag) => openFlags.has(flag.key)) };
}
