// 변화 줄: 앞 상태와 새 상태를 비교해 한 줄씩 적는다 (W-CHANGE-1 ~ 3).
// 표에 없는 차이는 줄을 만들지 않는다. 값을 계산하지 않고 비교만 한다.
import type { PlayerVisibleState } from "@aidlc-dungeon/shared";
import { ATTITUDE_NAME } from "@/features/sheet/labels";
import { withParticle } from "@/lib/korean";

export interface Changes {
  lines: string[];
  /** 패널에서 강조할 자리 (StatusPanel의 HighlightKey) */
  highlights: string[];
}

const arrow = (label: string, from: number | string, to: number | string): string =>
  `${label} ${from} → ${to}`;

export function changeLines(before: PlayerVisibleState, after: PlayerVisibleState): Changes {
  const lines: string[] = [];
  const highlights: string[] = [];
  const add = (line: string, key: string): void => {
    lines.push(line);
    if (!highlights.includes(key)) highlights.push(key);
  };

  const was = before.character;
  const now = after.character;
  if (was.level !== now.level) add(arrow("레벨", was.level, now.level), "level");
  if (was.maxHp !== now.maxHp) add(arrow("최대 HP", was.maxHp, now.maxHp), "hp");
  if (was.hp !== now.hp) add(arrow("HP", was.hp, now.hp), "hp");

  const oldResources = new Map(was.resources.map((resource) => [resource.id, resource]));
  for (const resource of now.resources) {
    const old = oldResources.get(resource.id);
    if (old === undefined) {
      add(
        `${withParticle(resource.name, "을를")} 쓸 수 있게 됐다 (${resource.max})`,
        `resource:${resource.id}`,
      );
    } else if (old.current !== resource.current) {
      add(arrow(resource.name, old.current, resource.current), `resource:${resource.id}`);
    }
  }

  const oldItems = new Map(before.inventory.map((item) => [item.id, item]));
  const newItems = new Map(after.inventory.map((item) => [item.id, item]));
  for (const item of after.inventory) {
    const old = oldItems.get(item.id);
    if (old === undefined) {
      const count = item.quantity >= 2 ? ` ×${item.quantity}` : "";
      add(`${withParticle(item.name, "을를")} 얻었다${count}`, `item:${item.id}`);
    } else if (old.quantity !== item.quantity) {
      add(arrow(item.name, old.quantity, item.quantity), `item:${item.id}`);
    }
  }
  for (const item of before.inventory) {
    if (!newItems.has(item.id)) add(`${withParticle(item.name, "을를")} 잃었다`, "item");
  }

  if (before.location.id !== after.location.id) {
    add(`${withParticle(after.location.name, "으로")} 이동했다`, "location");
  }

  const oldNpcs = new Map(before.npcs.map((npc) => [npc.id, npc]));
  for (const npc of after.npcs) {
    const old = oldNpcs.get(npc.id);
    if (old === undefined) {
      add(`${withParticle(npc.name, "을를")} 만났다`, `npc:${npc.id}`);
    } else if (old.attitude !== npc.attitude) {
      add(
        `${npc.name}의 태도: ${ATTITUDE_NAME[old.attitude]} → ${ATTITUDE_NAME[npc.attitude]}`,
        `npc:${npc.id}`,
      );
    }
  }

  const oldProgress = new Map(before.progress.map((entry) => [entry.key, entry]));
  for (const entry of after.progress) {
    const old = oldProgress.get(entry.key);
    if (old !== undefined && old.value === entry.value) continue;
    // 꺼진 표지는 알릴 것이 없다
    if (entry.value === false) continue;
    add(
      typeof entry.value === "boolean" ? entry.label : `${entry.label}: ${entry.value}`,
      `progress:${entry.key}`,
    );
  }

  return { lines, highlights };
}

/** 낭독기에 전할 글. 화살표를 말로 바꾼다 (WP-14). */
export function spokenChanges(lines: string[]): string {
  return lines.map((line) => line.replaceAll(" → ", "에서 ")).join(". ");
}
