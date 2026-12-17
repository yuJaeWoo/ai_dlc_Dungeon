// 주사위 판정 하나의 처리: 건너뛸지 판단, 수정치와 목표값, 굴림, 결과 (DICE-2 ~ DICE-7, SEQ-3 ~ SEQ-5).
import type { RollOutcome } from "@aidlc-dungeon/shared";
import { attackModifier, checkModifier, spellSaveDc } from "../calc/abilities.js";
import { armorClass } from "../calc/armor.js";
import type { Dice } from "../dice/dice.js";
import type {
  DeepReadonly,
  GameState,
  ParsedScenario,
  ResolvedRoll,
  RulingCheck,
  StateOperation,
} from "../types.js";

export interface CheckOutcome {
  roll: ResolvedRoll;
  /** 적용할 갈래. 건너뛰었으면 null */
  branch: { name: "success" | "failure"; operations: StateOperation[] } | null;
  /** 치명타인가. 성공 갈래의 피해 주사위가 두 배가 된다 */
  critical: boolean;
}

type SkipReason = "actor_defeated" | "target_defeated" | "character_down";

function skipReason(state: DeepReadonly<GameState>, check: RulingCheck): SkipReason | null {
  switch (check.type) {
    case "npc_attack":
    case "npc_save":
      // SEQ-3
      return state.world.npcs[check.npcId]?.defeated === true ? "actor_defeated" : null;
    case "attack":
      // SEQ-5, SEQ-4
      if (state.character.hp === 0) return "character_down";
      return state.world.npcs[check.targetNpcId]?.defeated === true ? "target_defeated" : null;
    case "check":
      // SEQ-5
      return state.character.hp === 0 ? "character_down" : null;
  }
}

function npcArmorClass(scenario: DeepReadonly<ParsedScenario>, npcId: string): number {
  const declared = scenario.npcs.find((npc) => npc.id === npcId);
  if (declared?.combat == null) {
    throw new Error(`상태와 선언이 서로 맞지 않는다: NPC ${npcId}의 전투 수치`);
  }
  return declared.combat.armorClass;
}

/** 이 판정에 등장하는 NPC. 없으면 null */
export function npcOfCheck(check: RulingCheck): string | null {
  switch (check.type) {
    case "attack":
      return check.targetNpcId;
    case "npc_attack":
    case "npc_save":
      return check.npcId;
    case "check":
      return null;
  }
}

export function processCheck(
  state: DeepReadonly<GameState>,
  check: RulingCheck,
  checkIndex: number,
  scenario: DeepReadonly<ParsedScenario>,
  dice: Dice,
): CheckOutcome {
  const skipped = skipReason(state, check);
  if (skipped !== null) {
    return {
      roll: { kind: "skipped", checkIndex, label: check.label, reason: skipped },
      branch: null,
      critical: false,
    };
  }

  let modifier: number;
  let target: number;
  let actor: { kind: "character" } | { kind: "npc"; npcId: string };
  switch (check.type) {
    case "check":
      modifier = checkModifier(state.character, check.ability, check.proficiency);
      target = check.difficulty;
      actor = { kind: "character" };
      break;
    case "attack":
      modifier = attackModifier(state.character, check.ability);
      target = npcArmorClass(scenario, check.targetNpcId);
      actor = { kind: "character" };
      break;
    case "npc_attack":
      modifier = check.attackBonus;
      target = armorClass(state.character, state.inventory);
      actor = { kind: "npc", npcId: check.npcId };
      break;
    case "npc_save":
      modifier = check.saveBonus;
      target = spellSaveDc(state.character, check.dcAbility);
      actor = { kind: "npc", npcId: check.npcId };
      break;
  }

  // DICE-2
  const rolled = [dice.roll(20)];
  if (check.mode !== "normal") rolled.push(dice.roll(20));
  const kept = check.mode === "disadvantage" ? Math.min(...rolled) : Math.max(...rolled);
  const total = kept + modifier;

  const isAttack = check.type === "attack" || check.type === "npc_attack";
  let outcome: RollOutcome;
  if (isAttack && kept === 20) outcome = "critical_success";
  else if (isAttack && kept === 1) outcome = "critical_failure";
  else outcome = total >= target ? "success" : "failure";

  const succeeded = outcome === "success" || outcome === "critical_success";
  return {
    roll: {
      kind: "test",
      checkIndex,
      checkType: check.type,
      label: check.label,
      actor,
      mode: check.mode,
      dice: rolled,
      kept,
      modifier,
      total,
      target,
      outcome,
    },
    branch: succeeded
      ? { name: "success", operations: check.onSuccess }
      : { name: "failure", operations: check.onFailure },
    critical: outcome === "critical_success",
  };
}
