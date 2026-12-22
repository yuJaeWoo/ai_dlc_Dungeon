// 상태 적용기. 게임 상태의 복사본을 고치는 유일한 곳이다 (NFR 설계 패턴 3).
//
// 여기 오는 연산은 구조 검증(ruling/validate.ts)을 통과한 것이다.
// 적용할 때에야 드러나는 모자람만 위반으로 돌려준다 (ATOM-4).
import type { InventoryItem, ItemSpec } from "@aidlc-dungeon/shared";
import {
  abilityModifier,
  proficiencyBonusForLevel,
  weaponDamageModifier,
} from "../calc/abilities.js";
import { levelUpHpGain } from "../calc/hp.js";
import type { Dice } from "../dice/dice.js";
import { parseDiceExpression, rollExpression } from "../dice/expression.js";
import { violation, type Violation } from "../result.js";
import type {
  Amount,
  AppliedOperation,
  DeepReadonly,
  GameState,
  OperationEffect,
  OperationOrigin,
  ParsedRules,
  ParsedScenario,
  ResolvedRoll,
  StateOperation,
} from "../types.js";

export interface ApplyContext {
  readonly scenario: DeepReadonly<ParsedScenario>;
  readonly rules: DeepReadonly<ParsedRules>;
  readonly dice: Dice;
}

export interface ApplyOptions {
  /** 판정 안의 위치. 예: "checks[0].onSuccess[1]" */
  readonly path: string;
  readonly origin: OperationOrigin;
  /** 치명타가 난 판정의 성공 갈래인가 (DICE-8) */
  readonly critical: boolean;
}

export type ApplyOutcome =
  | { ok: true; applied: AppliedOperation; rolls: ResolvedRoll[]; ended: boolean }
  | { ok: false; violation: Violation };

function sameItem(a: DeepReadonly<ItemSpec>, b: DeepReadonly<ItemSpec>): boolean {
  return (
    a.name === b.name &&
    a.kind === b.kind &&
    a.description === b.description &&
    JSON.stringify([a.weapon ?? null, a.armor ?? null, a.shield ?? null]) ===
      JSON.stringify([b.weapon ?? null, b.armor ?? null, b.shield ?? null])
  );
}

/** 물건을 더한다. 이름, 종류, 설명, 수치가 모두 같은 물건이 있으면 수량을 합친다. */
export function addItem(
  draft: GameState,
  spec: DeepReadonly<ItemSpec>,
  quantity: number,
): { item: InventoryItem; stacked: boolean } {
  const existing = draft.inventory.find((item) => sameItem(item, spec));
  if (existing !== undefined) {
    existing.quantity += quantity;
    return { item: existing, stacked: true };
  }
  const item: InventoryItem = {
    id: `item-${draft.nextItemSeq}`,
    quantity,
    name: spec.name,
    description: spec.description,
    kind: spec.kind,
  };
  if (spec.weapon !== undefined) item.weapon = { ...spec.weapon };
  if (spec.armor !== undefined) item.armor = { ...spec.armor };
  if (spec.shield !== undefined) item.shield = { ...spec.shield };
  draft.nextItemSeq += 1;
  draft.inventory.push(item);
  return { item, stacked: false };
}

/** 판정에 등장한 NPC를 만난 것으로 표시한다. */
export function markMet(draft: GameState, npcId: string): void {
  const npc = draft.world.npcs[npcId];
  if (npc !== undefined) npc.met = true;
}

function inconsistent(what: string): never {
  // 구조 검증을 통과했다면 일어날 수 없다. 상태와 선언이 서로 맞지 않는 결함이다
  throw new Error(`상태와 선언이 서로 맞지 않는다: ${what}`);
}

type AmountOutcome =
  { ok: true; value: number; roll: ResolvedRoll | null } | { ok: false; violation: Violation };

function resolveAmount(
  draft: GameState,
  amount: Amount,
  purpose: "damage" | "heal",
  ctx: ApplyContext,
  options: ApplyOptions,
): AmountOutcome {
  if (typeof amount === "number") return { ok: true, value: Math.max(0, amount), roll: null };

  let expressionText: string;
  let extra: number;
  if ("dice" in amount) {
    expressionText = amount.dice;
    extra =
      amount.ability === undefined ? 0 : abilityModifier(draft.character.abilities[amount.ability]);
  } else {
    const item = draft.inventory.find((candidate) => candidate.id === amount.weaponItemId);
    if (item?.weapon === undefined) {
      // 같은 판정의 앞선 연산이 그 무기를 없앴을 때만 여기에 온다
      return {
        ok: false,
        violation: violation(
          "insufficient",
          "OP-1",
          options.path,
          `무기 ${amount.weaponItemId}가 더 이상 소지품에 없다.`,
        ),
      };
    }
    expressionText = item.weapon.damage;
    extra = weaponDamageModifier(draft.character, item.weapon);
  }

  const expression = parseDiceExpression(expressionText);
  if (expression === null) inconsistent(`주사위 식 "${expressionText}"`);
  const critical = options.critical && purpose === "damage";
  const rolled = rollExpression(ctx.dice, expression, critical);
  // CALC-12
  const value = Math.max(0, rolled.total + extra);
  return {
    ok: true,
    value,
    roll: {
      kind: "amount",
      operationRef: options.path,
      purpose,
      expression: rolled.expression,
      dice: rolled.dice,
      modifier: rolled.bonus + extra,
      total: value,
      critical,
    },
  };
}

function changeHp(
  draft: GameState,
  op: Extract<StateOperation, { op: "damage" | "heal" }>,
  value: number,
  ctx: ApplyContext,
): OperationEffect {
  const sign = op.op === "damage" ? -1 : 1;
  if (op.target.kind === "character") {
    const before = draft.character.hp;
    const after = Math.min(draft.character.maxHp, Math.max(0, before + sign * value));
    draft.character.hp = after;
    return { requested: value, applied: Math.abs(after - before) };
  }
  const npcId = op.target.npcId;
  const npc = draft.world.npcs[npcId];
  const declared = ctx.scenario.npcs.find((candidate) => candidate.id === npcId);
  if (npc === undefined || npc.hp === null || declared === undefined || declared.combat === null) {
    inconsistent(`NPC ${npcId}의 전투 수치`);
  }
  if (npc.defeated) return { requested: value, applied: 0, note: "no_change" };
  const before = npc.hp;
  const after = Math.min(declared.combat.maxHp, Math.max(0, before + sign * value));
  npc.hp = after;
  const effect: OperationEffect = { requested: value, applied: Math.abs(after - before) };
  if (after === 0) {
    npc.defeated = true;
    effect.note = "npc_defeated";
  }
  return effect;
}

function levelUp(draft: GameState, milestoneId: string, ctx: ApplyContext): OperationEffect {
  const character = draft.character;
  const cls = ctx.rules.classes.find((candidate) => candidate.id === character.classId);
  const next = cls?.levels[character.level];
  if (next === undefined) inconsistent(`클래스 ${character.classId}의 ${character.level + 1}레벨`);

  // PROT-2: 증가량은 엔진이 계산한다
  const gain = levelUpHpGain(character.hitDie, character.abilities.con);
  character.level += 1;
  character.proficiencyBonus = proficiencyBonusForLevel(character.level);
  character.maxHp += gain;
  character.hp += gain;
  for (const definition of next.resources) {
    const existing = character.resources.find((resource) => resource.id === definition.id);
    if (existing === undefined) {
      character.resources.push({
        id: definition.id,
        name: definition.name,
        current: definition.max,
        max: definition.max,
        recoversOn: definition.recoversOn,
      });
    } else {
      const increase = Math.max(0, definition.max - existing.max);
      existing.max = definition.max;
      existing.current = Math.min(definition.max, existing.current + increase);
    }
  }
  // OP-12: 하위 유형과 고를 주문은 엔진이 룰 데이터에서 읽어 적는다
  if (cls?.subclass !== null && cls?.subclass.level === character.level) {
    character.subclassName = cls.subclass.name;
  }
  character.pendingSpellPicks += next.spellPicks;
  draft.world.usedMilestones.push(milestoneId);
  return { applied: gain };
}

/** 연산 하나를 복사본에 적용한다. */
export function applyOperation(
  draft: GameState,
  op: StateOperation,
  ctx: ApplyContext,
  options: ApplyOptions,
): ApplyOutcome {
  const rolls: ResolvedRoll[] = [];
  const done = (effect: OperationEffect, ended = false): ApplyOutcome => ({
    ok: true,
    applied: { operation: op, origin: options.origin, effect },
    rolls,
    ended,
  });
  const reject = (rule: "OP-3" | "OP-6", message: string): ApplyOutcome => ({
    ok: false,
    violation: violation("insufficient", rule, options.path, message),
  });

  switch (op.op) {
    case "damage":
    case "heal": {
      const amount = resolveAmount(draft, op.amount, op.op, ctx, options);
      if (!amount.ok) return amount;
      if (amount.roll !== null) rolls.push(amount.roll);
      return done(changeHp(draft, op, amount.value, ctx));
    }
    case "spend_resource": {
      const resource = draft.character.resources.find((r) => r.id === op.resourceId);
      if (resource === undefined) inconsistent(`자원 ${op.resourceId}`);
      if (resource.current < op.amount) {
        return reject(
          "OP-3",
          `${resource.name}이(가) 모자란다 (필요 ${op.amount}, 남은 수량 ${resource.current}).`,
        );
      }
      resource.current -= op.amount;
      return done({ requested: op.amount, applied: op.amount });
    }
    case "rest": {
      for (const resource of draft.character.resources) {
        if (op.kind === "long_rest" || resource.recoversOn === "short_rest") {
          resource.current = resource.max;
        }
      }
      if (op.kind === "long_rest") draft.character.hp = draft.character.maxHp;
      return done({});
    }
    case "add_item": {
      let spec: DeepReadonly<ItemSpec>;
      if ("catalogId" in op.source) {
        const catalogId = op.source.catalogId;
        const entry = ctx.scenario.items.find((candidate) => candidate.catalogId === catalogId);
        if (entry === undefined) inconsistent(`물건 ${catalogId}`);
        spec = entry.item;
      } else {
        spec = { ...op.source.adhoc, name: op.source.adhoc.name.trim() };
      }
      const added = addItem(draft, spec, op.quantity);
      const effect: OperationEffect = { requested: op.quantity, applied: op.quantity };
      if (added.stacked) effect.note = "stacked";
      return done(effect);
    }
    case "remove_item": {
      const index = draft.inventory.findIndex((item) => item.id === op.itemId);
      const item = draft.inventory[index];
      if (item === undefined) {
        return reject("OP-6", `물건 ${op.itemId}가 더 이상 소지품에 없다.`);
      }
      if (item.quantity < op.quantity) {
        return reject(
          "OP-6",
          `${item.name}이(가) 모자란다 (필요 ${op.quantity}, 가진 수량 ${item.quantity}).`,
        );
      }
      item.quantity -= op.quantity;
      if (item.quantity === 0) draft.inventory.splice(index, 1);
      return done({ requested: op.quantity, applied: op.quantity });
    }
    case "set_location": {
      const unchanged = draft.world.locationId === op.locationId;
      draft.world.locationId = op.locationId;
      if (!draft.world.visitedLocationIds.includes(op.locationId)) {
        draft.world.visitedLocationIds.push(op.locationId);
      }
      return done(unchanged ? { note: "no_change" } : {});
    }
    case "meet_npc": {
      const npc = draft.world.npcs[op.npcId];
      if (npc === undefined) inconsistent(`NPC ${op.npcId}`);
      if (npc.met) return done({ note: "no_change" });
      npc.met = true;
      return done({});
    }
    case "set_attitude": {
      const npc = draft.world.npcs[op.npcId];
      if (npc === undefined) inconsistent(`NPC ${op.npcId}`);
      npc.attitude = op.attitude;
      npc.met = true;
      return done({});
    }
    case "set_flag": {
      const declared = ctx.scenario.flags.find((flag) => flag.key === op.key);
      if (declared === undefined) inconsistent(`표지 ${op.key}`);
      if (declared.type.kind === "number" && typeof op.value === "number") {
        const clamped = Math.min(declared.type.max, Math.max(declared.type.min, op.value));
        draft.world.flags[op.key] = clamped;
        return done({ requested: op.value, applied: clamped });
      }
      draft.world.flags[op.key] = op.value;
      return done({});
    }
    case "append_event": {
      // PROT-5: 글은 덧붙이기만 하고 엔진이 해석하지 않는다
      draft.world.events.push({ seq: draft.world.events.length + 1, text: op.text.trim() });
      return done({});
    }
    case "level_up":
      return done(levelUp(draft, op.milestoneId, ctx));
    case "end_session": {
      draft.world.ending = op.endingId;
      return done({}, true);
    }
  }
}
