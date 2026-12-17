// 화면용 굴림 결과로 변환한다 (HIDE-1, HIDE-2, HIDE-8).
import type { DieSides, PublicRoll } from "@aidlc-dungeon/shared";
import { ALLOWED_SIDES, parseDiceExpression } from "../dice/expression.js";
import type { DeepReadonly, ParsedScenario, ResolvedRoll } from "../types.js";

/** HIDE-10: 굴린 식에서 면 수만 꺼낸다. 식 자체는 옮기지 않는다 */
function sidesOf(expression: string): DieSides | undefined {
  const sides = parseDiceExpression(expression)?.sides;
  return sides !== undefined && ALLOWED_SIDES.includes(sides) ? (sides as DieSides) : undefined;
}

export function toPublicRolls(
  rolls: DeepReadonly<ResolvedRoll[]>,
  scenario: DeepReadonly<ParsedScenario>,
): PublicRoll[] {
  const result: PublicRoll[] = [];
  for (const roll of rolls) {
    // HIDE-8: 건너뛴 판정은 보여 주지 않는다
    if (roll.kind === "skipped") continue;

    if (roll.kind === "amount") {
      const sides = sidesOf(roll.expression);
      const base = {
        kind: "amount" as const,
        purpose: roll.purpose,
        dice: [...roll.dice],
        modifier: roll.modifier,
        total: roll.total,
        critical: roll.critical,
      };
      result.push(
        sides === undefined
          ? base
          : {
              kind: base.kind,
              purpose: base.purpose,
              sides,
              dice: base.dice,
              modifier: base.modifier,
              total: base.total,
              critical: base.critical,
            },
      );
      continue;
    }

    // HIDE-1: 목표값(target)은 옮기지 않는다
    if (roll.actor.kind === "character") {
      result.push({
        kind: "test",
        label: roll.label,
        actor: "character",
        actorName: null,
        mode: roll.mode,
        dice: [...roll.dice],
        kept: roll.kept,
        modifier: roll.modifier,
        total: roll.total,
        outcome: roll.outcome,
      });
      continue;
    }

    // HIDE-2: NPC의 굴림은 눈과 결과만
    const npcId = roll.actor.npcId;
    const declared = scenario.npcs.find((npc) => npc.id === npcId);
    result.push({
      kind: "test",
      label: roll.label,
      actor: "npc",
      actorName: declared?.name ?? null,
      mode: roll.mode,
      dice: [...roll.dice],
      kept: roll.kept,
      modifier: null,
      total: null,
      outcome: roll.outcome,
    });
  }
  return result;
}
