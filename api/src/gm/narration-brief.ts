// 확정된 판정에서 서술자에게 줄 "이번 턴에 일어난 일"을 옮겨 담는다 (A-NAR-2, 3). 순수 함수다.
//
// 난이도, 방어도, NPC의 HP 수치는 담지 않는다. NPC의 HP는 상태 말로, 굴림은 결과와 아슬아슬함으로 바꾼다.

import type { GameState, ResolvedRoll, ResolvedRuling } from "@aidlc-dungeon/engine";

import { stableJson } from "../common/stable-json.js";
import type { ContentBundle } from "../content/bundle.js";
import type { NarrationBrief, NarrationEffect, NarrationRoll } from "./turn-record.js";

/** 합계와 목표값의 차가 이 값 이하면 아슬아슬한 것이다 */
const NARROW_MARGIN = 2;

export interface BriefInput {
  playerText: string;
  narrationHint: string;
  resolved: ResolvedRuling;
  /** 이 턴 전의 상태 */
  before: GameState;
  bundle: ContentBundle;
}

function npcName(bundle: ContentBundle, npcId: string): string {
  return bundle.scenario.npcs.find((npc) => npc.id === npcId)?.name ?? "누군가";
}

function narrationRoll(roll: ResolvedRoll, bundle: ContentBundle): NarrationRoll | null {
  if (roll.kind === "amount") return null;
  if (roll.kind === "skipped") {
    return { label: roll.label, actor: "캐릭터", outcome: "skipped", margin: null };
  }
  return {
    label: roll.label,
    actor: roll.actor.kind === "character" ? "캐릭터" : npcName(bundle, roll.actor.npcId),
    outcome: roll.outcome,
    margin: Math.abs(roll.total - roll.target) <= NARROW_MARGIN ? "narrow" : "clear",
  };
}

function npcCondition(
  state: GameState,
  bundle: ContentBundle,
  npcId: string,
): "unhurt" | "hurt" | "badly_hurt" | "down" {
  const current = state.world.npcs[npcId];
  const maxHp = bundle.scenario.npcs.find((npc) => npc.id === npcId)?.combat?.maxHp;
  if (current === undefined || current.hp === null || maxHp === undefined) return "unhurt";
  if (current.defeated || current.hp <= 0) return "down";
  if (current.hp >= maxHp) return "unhurt";
  return current.hp * 2 > maxHp ? "hurt" : "badly_hurt";
}

function effectsOf(input: BriefInput): NarrationEffect[] {
  const { resolved, before, bundle } = input;
  const after = resolved.nextState;
  const effects: NarrationEffect[] = [];
  const hurtNpcs = new Set<string>();

  for (const applied of resolved.appliedOperations) {
    const operation = applied.operation;
    switch (operation.op) {
      case "damage":
      case "heal":
        if (operation.target.kind === "character") {
          effects.push({
            kind: "character_hp",
            change: operation.op === "damage" ? "damaged" : "healed",
            amount: applied.effect.applied ?? 0,
            hpNow: after.character.hp,
            hpMax: after.character.maxHp,
          });
        } else {
          hurtNpcs.add(operation.target.npcId);
        }
        break;
      case "add_item": {
        const source = operation.source;
        const name =
          "adhoc" in source
            ? source.adhoc.name
            : (bundle.scenario.items.find((entry) => entry.catalogId === source.catalogId)?.item
                .name ?? "물건");
        effects.push({ kind: "item", change: "gained", name, quantity: operation.quantity });
        break;
      }
      case "remove_item": {
        const name =
          before.inventory.find((item) => item.id === operation.itemId)?.name ??
          after.inventory.find((item) => item.id === operation.itemId)?.name ??
          "물건";
        effects.push({ kind: "item", change: "lost", name, quantity: operation.quantity });
        break;
      }
      case "set_location": {
        const location = bundle.scenario.locations.find((l) => l.id === operation.locationId);
        if (location !== undefined) effects.push({ kind: "moved", locationName: location.name });
        break;
      }
      case "set_attitude":
        effects.push({
          kind: "attitude",
          npcName: npcName(bundle, operation.npcId),
          attitude: operation.attitude,
        });
        break;
      case "spend_resource": {
        const resource = after.character.resources.find((r) => r.id === operation.resourceId);
        if (resource !== undefined) {
          effects.push({ kind: "resource", name: resource.name, left: resource.current });
        }
        break;
      }
      case "rest":
        effects.push({ kind: "rested", restKind: operation.kind });
        break;
      default:
        // 표지, 사건 기록, 만남, 레벨, 결말은 아래의 다른 필드나 화면의 상태로 전해진다
        break;
    }
  }

  // NPC의 다친 정도는 턴이 끝난 뒤의 상태로 한 번만 알린다. 수치는 주지 않는다
  for (const npcId of hurtNpcs) {
    effects.push({
      kind: "npc_condition",
      npcName: npcName(bundle, npcId),
      condition: npcCondition(after, bundle, npcId),
    });
  }
  return effects;
}

export function buildBrief(input: BriefInput): NarrationBrief {
  const { resolved, before, bundle } = input;
  const after = resolved.nextState;
  const ruling = resolved.ruling;

  const ending = bundle.scenarioFile.endings.find((entry) => entry.id === after.world.ending);
  const leveledUp =
    after.character.level > before.character.level
      ? {
          level: after.character.level,
          featureNames: (bundle.featureNames[after.character.classId] ?? [])
            .filter(
              (feature) =>
                feature.level > before.character.level && feature.level <= after.character.level,
            )
            .map((feature) => feature.name),
          spellPicks: Math.max(
            0,
            after.character.pendingSpellPicks - before.character.pendingSpellPicks,
          ),
        }
      : null;

  return {
    kind: ruling.kind,
    playerText: input.playerText,
    hint: input.narrationHint,
    condition: ruling.condition ?? null,
    revised: ruling.revisesTurnId !== undefined,
    rolls: resolved.rolls.flatMap((roll) => {
      const converted = narrationRoll(roll, bundle);
      return converted === null ? [] : [converted];
    }),
    effects: effectsOf(input),
    characterDown: after.character.hp <= 0,
    ending: ending === undefined ? null : { id: ending.id, title: ending.title },
    leveledUp,
  };
}

/**
 * 지난 턴으로 줄 때의 한 줄 요약 (A-CTX-4, 8).
 * 판정자용에는 근거와 수치가 있고, 서술자용에는 없다.
 */
export function summaryLines(
  resolved: ResolvedRuling,
  brief: NarrationBrief,
): { adjudicatorLine: string; narratorLine: string } {
  const ruling = resolved.ruling;
  const adjudicatorLine = stableJson({
    kind: ruling.kind,
    rationale: ruling.rationale,
    condition: ruling.condition,
    revises: ruling.revisesTurnId,
    rolls: resolved.rolls.map((roll) =>
      roll.kind === "test"
        ? { label: roll.label, total: roll.total, target: roll.target, outcome: roll.outcome }
        : roll.kind === "skipped"
          ? { label: roll.label, outcome: "skipped" }
          : { purpose: roll.purpose, total: roll.total },
    ),
    changes: resolved.appliedOperations.map((applied) => ({
      ...applied.operation,
      ...(applied.effect.applied === undefined ? {} : { applied: applied.effect.applied }),
    })),
  });
  const narratorLine = stableJson({
    kind: brief.kind,
    condition: brief.condition,
    rolls: brief.rolls.map((roll) => ({
      label: roll.label,
      actor: roll.actor,
      outcome: roll.outcome,
    })),
    effects: brief.effects,
    ended: brief.ending?.title,
  });
  return { adjudicatorLine, narratorLine };
}
