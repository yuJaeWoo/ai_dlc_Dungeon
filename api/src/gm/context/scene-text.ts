// 장면을 GM에게 줄 글로 옮긴다.
//
// 판정자용과 서술자용이 다르다. 서술자용은 보여 줄 필드만 하나씩 옮겨 담는다.
// 원본에 필드가 늘어도 서술자용에는 저절로 들어가지 않는다 (A-NAR-3, AP-12).

import type { ScenarioFile, SceneDefinition } from "../../content/scenario-file.js";
import { proseSection } from "./serialize.js";

export function scenarioCommonForAdjudicator(file: ScenarioFile): string {
  const endings = file.endings
    .map((ending) => `- ${ending.id} (${ending.title}): ${ending.condition}`)
    .join("\n");
  return [
    `# 시나리오: ${file.title}`,
    proseSection("배경", file.premise),
    proseSection("진행의 원칙", file.gmGuidance),
    proseSection("캐릭터가 쓰러졌을 때", file.onCharacterDown),
    proseSection("결말", endings),
  ].join("\n\n");
}

export function sceneForAdjudicator(scene: SceneDefinition): string {
  const parts = [
    `# 장면: ${scene.title} (${scene.id})`,
    proseSection("장소", scene.locations.map((l) => `- ${l.id}: ${l.name}`).join("\n") || "(없음)"),
    proseSection("설명", scene.description),
    proseSection("비밀 (플레이어는 모른다)", scene.secrets || "(없음)"),
    proseSection("여기서 보이는 다른 곳", scene.exits || "(없음)"),
  ];
  for (const npc of scene.npcs) {
    const combat =
      npc.combat === null
        ? "싸우지 않는다."
        : `최대 HP ${npc.combat.maxHp}, 방어도 ${npc.combat.armorClass}. ${npc.combatNotes ?? ""}`;
    parts.push(
      proseSection(
        `NPC: ${npc.name} (${npc.id})`,
        [
          `성격: ${npc.profile.trim()}`,
          `비밀: ${npc.secrets.trim() || "(없음)"}`,
          `전투 지침: ${combat}`,
        ].join("\n"),
      ),
    );
  }
  if (scene.items.length > 0) {
    parts.push(
      proseSection(
        "물건",
        scene.items
          .map((entry) => `- ${entry.catalogId} (${entry.item.name}): ${entry.note}`)
          .join("\n"),
      ),
    );
  }
  if (scene.milestones.length > 0) {
    parts.push(
      proseSection(
        "레벨 상승 지점",
        scene.milestones.map((milestone) => `- ${milestone.id}: ${milestone.condition}`).join("\n"),
      ),
    );
  }
  return parts.join("\n\n");
}

/** 서술자용 시나리오 공통: 제목과 배경만 */
export function scenarioCommonForNarrator(file: ScenarioFile): string {
  return [`# 시나리오: ${file.title}`, proseSection("배경", file.premise)].join("\n\n");
}

/** 서술자용 장면: 제목, 설명, 보이는 다른 곳, NPC의 이름과 성격 */
export function sceneForNarrator(scene: SceneDefinition): string {
  const parts = [`# 장면: ${scene.title}`, proseSection("설명", scene.description)];
  if (scene.exits.trim() !== "") parts.push(proseSection("여기서 보이는 다른 곳", scene.exits));
  for (const npc of scene.npcs) {
    parts.push(proseSection(`인물: ${npc.name}`, npc.profile));
  }
  return parts.join("\n\n");
}
