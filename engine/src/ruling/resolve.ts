// 판정 해결: 검증하고, 굴리고, 적용한다 (business-logic-model.md 4장).
import type { Dice } from "../dice/dice.js";
import { fail, ok, type Result, type Violation } from "../result.js";
import { applyOperation, markMet, type ApplyContext } from "../state/reducer.js";
import type {
  AppliedOperation,
  DeepReadonly,
  GameState,
  OperationOrigin,
  ParsedRules,
  ParsedScenario,
  ResolvedRoll,
  ResolvedRuling,
  StateOperation,
} from "../types.js";
import { npcOfCheck, processCheck } from "./checks.js";
import { validateRuling } from "./validate.js";

export interface ResolveContext {
  readonly scenario: DeepReadonly<ParsedScenario>;
  readonly rules: DeepReadonly<ParsedRules>;
  readonly dice: Dice;
}

/**
 * 판정을 해결한다.
 *
 * - ruling은 모양을 모르는 값으로 받아 안에서 검사한다. 검사를 건너뛸 방법이 없다.
 * - state는 고치지 않는다. 복사본을 고쳐 nextState로 돌려준다 (ATOM-2).
 * - 위반이 하나라도 있으면 아무것도 적용하지 않는다 (ATOM-1).
 */
export function resolveRuling(
  state: DeepReadonly<GameState>,
  ruling: unknown,
  ctx: ResolveContext,
): Result<ResolvedRuling, Violation> {
  // ATOM-3: 여기서 걸리면 주사위를 한 번도 굴리지 않는다
  const validated = validateRuling(state, ruling, ctx);
  if (!validated.ok) return validated;
  const parsed = validated.value;

  const draft = structuredClone(state) as GameState;
  const applyCtx: ApplyContext = { scenario: ctx.scenario, rules: ctx.rules, dice: ctx.dice };
  const rolls: ResolvedRoll[] = [];
  const applied: AppliedOperation[] = [];
  // 클로저 안에서 바뀌므로 객체에 담는다
  const flow = { ended: false };

  // 연산을 차례로 적용한다. 위반이 나오면 그 위반을 돌려준다
  const applyAll = (
    operations: readonly StateOperation[],
    basePath: string,
    origin: OperationOrigin,
    critical: boolean,
  ): Violation | null => {
    for (const [index, operation] of operations.entries()) {
      if (flow.ended) return null; // SEQ-7
      const outcome = applyOperation(draft, operation, applyCtx, {
        path: `${basePath}[${index}]`,
        origin,
        critical,
      });
      if (!outcome.ok) return outcome.violation;
      rolls.push(...outcome.rolls);
      applied.push(outcome.applied);
      if (outcome.ended) flow.ended = true;
    }
    return null;
  };

  // SEQ-1: 주사위와 무관한 연산을 먼저 적용한다
  const first = applyAll(parsed.operations, "operations", "unconditional", false);
  // ATOM-4: draft와 그때까지의 굴림을 버린다
  if (first !== null) return fail([first]);

  for (const [index, check] of parsed.checks.entries()) {
    if (flow.ended) break; // SEQ-7
    const npcId = npcOfCheck(check);
    if (npcId !== null) markMet(draft, npcId);

    const outcome = processCheck(draft, check, index, ctx.scenario, ctx.dice);
    rolls.push(outcome.roll);
    if (outcome.branch === null) continue; // SEQ-6

    // SEQ-2: 다음 판정은 이 결과가 반영된 상태에서 처리한다
    const problem = applyAll(
      outcome.branch.operations,
      `checks[${index}].${outcome.branch.name === "success" ? "onSuccess" : "onFailure"}`,
      { checkIndex: index, branch: outcome.branch.name },
      outcome.critical,
    );
    if (problem !== null) return fail([problem]);
  }

  return ok({ ruling: parsed, rolls, appliedOperations: applied, nextState: draft });
}
