// 판정의 검증: 스키마 검사(1겹)와 구조 검증(2겹). 주사위를 굴리기 전에 끝낸다 (ATOM-3).
import { SKILL_ABILITY, type ItemSpec } from "@aidlc-dungeon/shared";
import { abilityModifier, weaponDamageModifier } from "../calc/abilities.js";
import { checkDiceExpression, maxOfExpression, parseDiceExpression } from "../dice/expression.js";
import { TEXT_LIMITS, type Limits } from "../limits.js";
import { fail, ok, violation, type Result, type Violation, type ViolationCode } from "../result.js";
import type { RuleId } from "../rules.js";
import { itemKindProblems } from "../schema/inventory.js";
import { issuesToViolations } from "../schema/issues.js";
import { rulingSchema } from "../schema/ruling.js";
import { flagValueProblem } from "../schema/scenario.js";
import type {
  Amount,
  DeepReadonly,
  GameState,
  ParsedRules,
  ParsedScenario,
  Ruling,
  RulingCheck,
  StateOperation,
} from "../types.js";

export interface RulingContext {
  readonly scenario: DeepReadonly<ParsedScenario>;
  readonly rules: DeepReadonly<ParsedRules>;
}

type State = DeepReadonly<GameState>;

interface PlacedOperation {
  readonly op: StateOperation;
  readonly path: string;
  /** NPC의 공격 갈래 안인가. 그 안의 피해는 캐릭터의 수정치를 쓸 수 없다 */
  readonly inNpcAttack: boolean;
}

class Collector {
  readonly errors: Violation[] = [];
  add(code: ViolationCode, rule: RuleId | null, path: string, message: string): void {
    this.errors.push(violation(code, rule, path, message));
  }
}

function names(values: readonly string[]): string {
  return values.length === 0 ? "(없음)" : values.join(", ");
}

function placeAll(ruling: Ruling): PlacedOperation[] {
  const placed: PlacedOperation[] = ruling.operations.map((op, index) => ({
    op,
    path: `operations[${index}]`,
    inNpcAttack: false,
  }));
  ruling.checks.forEach((check, checkIndex) => {
    const inNpcAttack = check.type === "npc_attack";
    check.onSuccess.forEach((op, index) => {
      placed.push({ op, path: `checks[${checkIndex}].onSuccess[${index}]`, inNpcAttack });
    });
    check.onFailure.forEach((op, index) => {
      placed.push({ op, path: `checks[${checkIndex}].onFailure[${index}]`, inNpcAttack });
    });
  });
  return placed;
}

function checkKind(ruling: Ruling, out: Collector): void {
  const hasContent = ruling.operations.length > 0 || ruling.checks.length > 0;
  if ((ruling.kind === "denied" || ruling.kind === "out_of_game") && hasContent) {
    out.add(
      "kind_constraint",
      "KIND-1",
      "",
      `${ruling.kind} 판정은 연산과 주사위 판정을 가질 수 없다.`,
    );
  }
  if (ruling.kind === "conditional") {
    if (hasContent) {
      out.add(
        "kind_constraint",
        "KIND-2",
        "",
        "conditional 판정은 연산과 주사위 판정을 가질 수 없다.",
      );
    }
    if (ruling.condition === undefined || ruling.condition.trim() === "") {
      out.add("kind_constraint", "KIND-2", "condition", "conditional 판정은 조건을 적어야 한다.");
    }
  } else if (ruling.condition !== undefined) {
    out.add("kind_constraint", "KIND-5", "condition", "condition은 conditional 판정에서만 쓴다.");
  }
  if (ruling.rationale.trim() === "") {
    out.add("kind_constraint", "KIND-4", "rationale", "근거를 비워 둘 수 없다.");
  }
}

function checkCounts(
  ruling: Ruling,
  placed: readonly PlacedOperation[],
  limits: Limits,
  out: Collector,
): void {
  if (ruling.operations.length > limits.maxOperations) {
    out.add("limit_exceeded", "LIMIT-1", "operations", `연산은 ${limits.maxOperations}개까지다.`);
  }
  if (ruling.checks.length > limits.maxChecks) {
    out.add("limit_exceeded", "LIMIT-2", "checks", `주사위 판정은 ${limits.maxChecks}개까지다.`);
  }
  ruling.checks.forEach((check, index) => {
    for (const branch of ["onSuccess", "onFailure"] as const) {
      if (check[branch].length > limits.maxBranchOperations) {
        out.add(
          "limit_exceeded",
          "LIMIT-3",
          `checks[${index}].${branch}`,
          `갈래 하나의 연산은 ${limits.maxBranchOperations}개까지다.`,
        );
      }
    }
  });

  // 실제로는 한쪽 갈래만 적용되지만 굴리기 전에 검사하므로 가장 많은 경우로 센다
  const count = (name: StateOperation["op"]): number =>
    placed.filter((entry) => entry.op.op === name).length;
  if (count("append_event") > limits.maxEventsPerRuling) {
    out.add(
      "limit_exceeded",
      "LIMIT-7",
      "",
      `사건 기록은 한 판정에 ${limits.maxEventsPerRuling}건까지다.`,
    );
  }
  if (count("add_item") > limits.maxAddItemCount) {
    out.add(
      "limit_exceeded",
      "LIMIT-8",
      "",
      `add_item은 한 판정에 ${limits.maxAddItemCount}건까지다.`,
    );
  }
  for (const name of ["level_up", "rest", "end_session"] as const) {
    if (count(name) > 1) {
      out.add("limit_exceeded", "LIMIT-13", "", `${name}은 한 판정에 1건까지다.`);
    }
  }
}

function combatNpcProblem(
  ctx: RulingContext,
  npcId: string,
): { code: ViolationCode; message: string } | null {
  const declared = ctx.scenario.npcs.find((npc) => npc.id === npcId);
  if (declared === undefined) {
    return {
      code: "unknown_reference",
      message: `'${npcId}'는 시나리오에 선언되지 않은 NPC다. 선언된 NPC: ${names(ctx.scenario.npcs.map((npc) => npc.id))}`,
    };
  }
  if (declared.combat === null) {
    return { code: "not_allowed", message: `'${npcId}'는 전투 수치가 없는 NPC다.` };
  }
  return null;
}

function checkChecks(ruling: Ruling, ctx: RulingContext, limits: Limits, out: Collector): void {
  const bonusInRange = (value: number): boolean =>
    value >= limits.minNpcBonus && value <= limits.maxNpcBonus;
  const npcRule: Record<Exclude<RulingCheck["type"], "check">, RuleId> = {
    attack: "DICE-4",
    npc_attack: "DICE-5",
    npc_save: "DICE-6",
  };

  ruling.checks.forEach((check, index) => {
    const path = `checks[${index}]`;
    if (check.label.trim() === "") {
      out.add("invalid_value", null, `${path}.label`, "판정의 이름을 비워 둘 수 없다.");
    }
    if (check.type === "check") {
      if (
        check.proficiency.kind === "skill" &&
        SKILL_ABILITY[check.proficiency.skill] !== check.ability
      ) {
        out.add(
          "invalid_value",
          "CALC-3",
          `${path}.proficiency`,
          `기술 ${check.proficiency.skill}는 능력치 ${SKILL_ABILITY[check.proficiency.skill]}에 대응한다.`,
        );
      }
      return;
    }
    const npcId = check.type === "attack" ? check.targetNpcId : check.npcId;
    const problem = combatNpcProblem(ctx, npcId);
    if (problem !== null) {
      out.add(
        problem.code,
        npcRule[check.type],
        `${path}.${check.type === "attack" ? "targetNpcId" : "npcId"}`,
        problem.message,
      );
    }
    const bonus =
      check.type === "npc_attack"
        ? check.attackBonus
        : check.type === "npc_save"
          ? check.saveBonus
          : 0;
    if (!bonusInRange(bonus)) {
      out.add(
        "limit_exceeded",
        "LIMIT-12",
        `${path}.${check.type === "npc_attack" ? "attackBonus" : "saveBonus"}`,
        `NPC의 보너스는 ${limits.minNpcBonus} 이상 ${limits.maxNpcBonus} 이하여야 한다.`,
      );
    }
  });
}

function checkAmount(
  amount: Amount,
  purpose: "damage" | "heal",
  placed: PlacedOperation,
  state: State,
  limits: Limits,
  out: Collector,
): void {
  const path = `${placed.path}.amount`;
  const rule: RuleId = purpose === "damage" ? "OP-1" : "OP-2";
  const tooBig = (max: number): void => {
    if (max > limits.maxAmount) {
      out.add(
        "limit_exceeded",
        "LIMIT-6",
        path,
        `낼 수 있는 최댓값이 ${limits.maxAmount}를 넘는다 (${max}).`,
      );
    }
  };

  if (typeof amount === "number") {
    if (amount < 0) out.add("invalid_value", "CALC-12", path, "수치는 0 이상이어야 한다.");
    tooBig(amount);
    return;
  }

  if ("dice" in amount) {
    const expression = parseDiceExpression(amount.dice);
    if (expression === null) {
      out.add(
        "invalid_value",
        "DICE-9",
        path,
        `"${amount.dice}"는 주사위 식이 아니다. 예: 1d8, 2d6+3`,
      );
      return;
    }
    const problem = checkDiceExpression(expression, limits);
    if (problem !== null) {
      out.add(
        problem.rule === "DICE-9" ? "invalid_value" : "limit_exceeded",
        problem.rule,
        path,
        problem.message,
      );
      return;
    }
    if (amount.ability !== undefined && placed.inNpcAttack) {
      out.add(
        "invalid_value",
        rule,
        path,
        "NPC가 주는 피해에는 캐릭터의 능력 수정치를 쓸 수 없다. 보정은 식의 +K로 적는다.",
      );
    }
    const extra =
      amount.ability === undefined ? 0 : abilityModifier(state.character.abilities[amount.ability]);
    tooBig(maxOfExpression(expression) + extra);
    return;
  }

  if (purpose === "heal") {
    out.add("invalid_value", "OP-2", path, "회복량에는 무기를 쓸 수 없다.");
    return;
  }
  if (placed.inNpcAttack) {
    out.add("invalid_value", "OP-1", path, "NPC가 주는 피해에는 캐릭터의 무기를 쓸 수 없다.");
    return;
  }
  const item = state.inventory.find((candidate) => candidate.id === amount.weaponItemId);
  if (item === undefined) {
    out.add(
      "unknown_reference",
      "OP-1",
      path,
      `'${amount.weaponItemId}'는 소지품에 없다. 가진 무기: ${names(state.inventory.filter((i) => i.weapon !== undefined).map((i) => `${i.id}(${i.name})`))}`,
    );
    return;
  }
  if (item.weapon === undefined) {
    out.add("invalid_value", "OP-1", path, `'${item.name}'은(는) 무기가 아니다.`);
    return;
  }
  const expression = parseDiceExpression(item.weapon.damage);
  if (expression !== null) {
    tooBig(maxOfExpression(expression) + weaponDamageModifier(state.character, item.weapon));
  }
}

/** 즉석에서 만드는 물건의 규칙 (ITEM-1 ~ ITEM-4, LIMIT-9 ~ LIMIT-11). */
function checkAdhocItem(spec: ItemSpec, path: string, limits: Limits, out: Collector): void {
  const name = spec.name.trim();
  if (name.length < 1 || name.length > TEXT_LIMITS.itemName) {
    out.add(
      "invalid_value",
      "ITEM-1",
      `${path}.name`,
      `물건의 이름은 1자 이상 ${TEXT_LIMITS.itemName}자 이하여야 한다.`,
    );
  }
  if (spec.description.length > TEXT_LIMITS.itemDescription) {
    out.add(
      "limit_exceeded",
      "ITEM-1",
      `${path}.description`,
      `물건의 설명은 ${TEXT_LIMITS.itemDescription}자 이하여야 한다.`,
    );
  }
  for (const problem of itemKindProblems(spec)) out.add("invalid_value", "ITEM-2", path, problem);

  if (spec.weapon !== undefined) {
    const expression = parseDiceExpression(spec.weapon.damage);
    if (expression === null) {
      out.add(
        "invalid_value",
        "ITEM-3",
        `${path}.weapon.damage`,
        `"${spec.weapon.damage}"는 주사위 식이 아니다.`,
      );
    } else {
      const problem = checkDiceExpression(expression, limits);
      if (problem !== null) {
        out.add("invalid_value", "ITEM-3", `${path}.weapon.damage`, problem.message);
      } else if (maxOfExpression(expression) > limits.maxAdhocWeaponDamage) {
        out.add(
          "limit_exceeded",
          "LIMIT-9",
          `${path}.weapon.damage`,
          `즉석 무기의 피해는 최댓값이 ${limits.maxAdhocWeaponDamage} 이하여야 한다.`,
        );
      }
    }
  }
  if (spec.armor !== undefined) {
    if (spec.armor.baseAc < limits.minAdhocArmorAc || spec.armor.baseAc > limits.maxAdhocArmorAc) {
      out.add(
        "limit_exceeded",
        "LIMIT-10",
        `${path}.armor.baseAc`,
        `즉석 방어구의 baseAc는 ${limits.minAdhocArmorAc} 이상 ${limits.maxAdhocArmorAc} 이하여야 한다.`,
      );
    }
    if (spec.armor.dexCap !== null && (spec.armor.dexCap < 0 || spec.armor.dexCap > 10)) {
      out.add(
        "invalid_value",
        "ITEM-4",
        `${path}.armor.dexCap`,
        "dexCap은 null이거나 0 이상 10 이하여야 한다.",
      );
    }
  }
  if (
    spec.shield !== undefined &&
    (spec.shield.bonus < limits.minAdhocShieldBonus ||
      spec.shield.bonus > limits.maxAdhocShieldBonus)
  ) {
    out.add(
      "limit_exceeded",
      "LIMIT-11",
      `${path}.shield.bonus`,
      `즉석 방패의 bonus는 ${limits.minAdhocShieldBonus} 이상 ${limits.maxAdhocShieldBonus} 이하여야 한다.`,
    );
  }
}

function checkOperation(
  placed: PlacedOperation,
  state: State,
  ctx: RulingContext,
  limits: Limits,
  out: Collector,
): void {
  const { op, path } = placed;
  const scenario = ctx.scenario;
  switch (op.op) {
    case "damage":
    case "heal": {
      if (op.target.kind === "npc") {
        const problem = combatNpcProblem(ctx, op.target.npcId);
        if (problem !== null) {
          out.add(
            problem.code,
            op.op === "damage" ? "OP-1" : "OP-2",
            `${path}.target`,
            problem.message,
          );
        }
      }
      checkAmount(op.amount, op.op, placed, state, limits, out);
      return;
    }
    case "spend_resource": {
      const resources = state.character.resources;
      if (!resources.some((resource) => resource.id === op.resourceId)) {
        out.add(
          "unknown_reference",
          "OP-3",
          `${path}.resourceId`,
          `'${op.resourceId}'는 이 캐릭터가 가진 자원이 아니다. 가진 자원: ${names(resources.map((r) => r.id))}`,
        );
      }
      if (op.amount < 1)
        out.add("invalid_value", "OP-3", `${path}.amount`, "수량은 1 이상이어야 한다.");
      return;
    }
    case "rest":
      return;
    case "add_item": {
      if (op.quantity < 1) {
        out.add("invalid_value", "OP-5", `${path}.quantity`, "수량은 1 이상이어야 한다.");
      }
      if (op.quantity > limits.maxAddItemQuantity) {
        out.add(
          "limit_exceeded",
          "LIMIT-8",
          `${path}.quantity`,
          `한 번에 더하는 수량은 ${limits.maxAddItemQuantity}까지다.`,
        );
      }
      if ("catalogId" in op.source) {
        const catalogId = op.source.catalogId;
        if (!scenario.items.some((entry) => entry.catalogId === catalogId)) {
          out.add(
            "unknown_reference",
            "OP-5",
            `${path}.source.catalogId`,
            `'${catalogId}'는 시나리오에 선언되지 않은 물건이다. 선언된 물건: ${names(scenario.items.map((entry) => entry.catalogId))}`,
          );
        }
      } else {
        checkAdhocItem(op.source.adhoc, `${path}.source.adhoc`, limits, out);
      }
      return;
    }
    case "remove_item": {
      if (!state.inventory.some((item) => item.id === op.itemId)) {
        out.add(
          "unknown_reference",
          "OP-6",
          `${path}.itemId`,
          `'${op.itemId}'는 소지품에 없다. 가진 물건: ${names(state.inventory.map((item) => `${item.id}(${item.name})`))}`,
        );
      }
      if (op.quantity < 1)
        out.add("invalid_value", "OP-6", `${path}.quantity`, "수량은 1 이상이어야 한다.");
      return;
    }
    case "set_location": {
      if (!scenario.locations.some((location) => location.id === op.locationId)) {
        out.add(
          "unknown_reference",
          "OP-7",
          `${path}.locationId`,
          `'${op.locationId}'는 시나리오에 선언되지 않은 장소다. 선언된 장소: ${names(scenario.locations.map((l) => l.id))}`,
        );
      }
      return;
    }
    case "meet_npc":
    case "set_attitude": {
      if (!scenario.npcs.some((npc) => npc.id === op.npcId)) {
        out.add(
          "unknown_reference",
          op.op === "meet_npc" ? "OP-8" : "OP-9",
          `${path}.npcId`,
          `'${op.npcId}'는 시나리오에 선언되지 않은 NPC다. 선언된 NPC: ${names(scenario.npcs.map((npc) => npc.id))}`,
        );
      }
      return;
    }
    case "set_flag": {
      const declared = scenario.flags.find((flag) => flag.key === op.key);
      if (declared === undefined) {
        out.add(
          "unknown_reference",
          "OP-10",
          `${path}.key`,
          `'${op.key}'는 시나리오에 선언되지 않은 표지다. 선언된 표지: ${names(scenario.flags.map((flag) => flag.key))}`,
        );
        return;
      }
      const problem = flagValueProblem(declared, op.value);
      if (problem !== null) out.add("invalid_value", "OP-10", `${path}.value`, problem);
      return;
    }
    case "append_event": {
      const length = op.text.trim().length;
      if (length < 1)
        out.add("invalid_value", "OP-11", `${path}.text`, "사건 기록을 비워 둘 수 없다.");
      if (length > limits.maxEventLength) {
        out.add(
          "limit_exceeded",
          "LIMIT-7",
          `${path}.text`,
          `사건 기록 한 건은 ${limits.maxEventLength}자까지다.`,
        );
      }
      return;
    }
    case "level_up": {
      if (!scenario.milestones.includes(op.milestoneId)) {
        out.add(
          "unknown_reference",
          "PROT-3",
          `${path}.milestoneId`,
          `'${op.milestoneId}'는 시나리오에 선언되지 않은 레벨 상승 지점이다.`,
        );
        return;
      }
      if (state.world.usedMilestones.includes(op.milestoneId)) {
        out.add(
          "not_allowed",
          "PROT-3",
          `${path}.milestoneId`,
          "이 지점의 레벨 상승은 이미 쓰였다.",
        );
      }
      const cls = ctx.rules.classes.find((candidate) => candidate.id === state.character.classId);
      if (cls === undefined || state.character.level >= cls.levels.length) {
        out.add("not_allowed", "OP-12", path, "이 클래스의 최대 레벨에 이미 도달했다.");
      }
      return;
    }
    case "end_session": {
      if (!scenario.endings.includes(op.endingId)) {
        out.add(
          "unknown_reference",
          "OP-13",
          `${path}.endingId`,
          `'${op.endingId}'는 시나리오에 선언되지 않은 결말이다. 선언된 결말: ${names(scenario.endings)}`,
        );
      }
      return;
    }
  }
}

/**
 * operations만 차례로 따져 모자람이 확실한 경우를 미리 잡는다.
 * 갈래 안의 모자람은 굴려 봐야 알 수 있어 적용할 때 본다 (ATOM-4).
 */
function checkSufficiency(ruling: Ruling, state: State, out: Collector): void {
  const resources = new Map(state.character.resources.map((r) => [r.id, r.current]));
  const items = new Map(state.inventory.map((item) => [item.id, item.quantity]));
  let resourcesKnown = true;
  let itemsKnown = true;
  ruling.operations.forEach((op, index) => {
    const path = `operations[${index}]`;
    if (op.op === "rest") resourcesKnown = false;
    if (op.op === "add_item") itemsKnown = false;
    if (op.op === "spend_resource" && resourcesKnown) {
      const left = resources.get(op.resourceId);
      if (left === undefined) return;
      if (left < op.amount) {
        out.add(
          "insufficient",
          "OP-3",
          path,
          `자원 ${op.resourceId}가 모자란다 (필요 ${op.amount}, 남은 수량 ${left}).`,
        );
      }
      resources.set(op.resourceId, left - op.amount);
    }
    if (op.op === "remove_item" && itemsKnown) {
      const left = items.get(op.itemId);
      if (left === undefined) return;
      if (left < op.quantity) {
        out.add(
          "insufficient",
          "OP-6",
          path,
          `물건 ${op.itemId}가 모자란다 (필요 ${op.quantity}, 가진 수량 ${left}).`,
        );
      }
      items.set(op.itemId, left - op.quantity);
    }
  });
}

function structuralViolations(state: State, ruling: Ruling, ctx: RulingContext): Violation[] {
  // KIND-6: 끝난 세션은 더 볼 것이 없다
  if (state.world.ending !== null) {
    return [violation("not_allowed", "KIND-6", "", "세션이 이미 끝났다. 새 판정을 받지 않는다.")];
  }
  const limits = ctx.scenario.effectiveLimits;
  const out = new Collector();
  const placed = placeAll(ruling);
  checkKind(ruling, out);
  checkCounts(ruling, placed, limits, out);
  checkChecks(ruling, ctx, limits, out);
  for (const entry of placed) checkOperation(entry, state, ctx, limits, out);
  checkSufficiency(ruling, state, out);
  return out.errors;
}

/**
 * 굴리기 전에 할 수 있는 검증을 모두 한다. 위반은 처음 하나에서 멈추지 않고 모두 모은다.
 * 통과하면 모양이 확인된 판정을 돌려준다.
 */
export function validateRuling(
  state: State,
  ruling: unknown,
  ctx: RulingContext,
): Result<Ruling, Violation> {
  const parsed = rulingSchema.safeParse(ruling);
  if (!parsed.success) return fail(issuesToViolations(parsed.error));
  const errors = structuralViolations(state, parsed.data, ctx);
  if (errors.length > 0) return fail(errors);
  return ok(parsed.data);
}
