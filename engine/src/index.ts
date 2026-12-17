// @aidlc-dungeon/engine의 공개 진입점.
//
// 여기서 내보내지 않는 것(상태 적용기, 판정 하나의 처리, 계산 함수의 내부)은 패키지 밖에서 쓸 수 없다.

// 판정
export { resolveRuling, type ResolveContext } from "./ruling/resolve.js";
export { validateRuling, type RulingContext } from "./ruling/validate.js";

// 캐릭터
export { validateCharacterInput } from "./character/validate.js";
export {
  deriveCharacter,
  derivedStats,
  type DerivedCharacter,
  type DerivedStats,
} from "./character/derive.js";

// 주문 고르기와 캐릭터로 옮기기
export { chooseSpells, spellChoiceOffer, type SpellChoice } from "./character/spells.js";
export { toCarriedCharacter, type CarriedCharacter } from "./character/carry.js";

// 상태
export { buildInitialState } from "./state/initial.js";
export { parseGameState } from "./schema/state.js";

// 화면용 변환
export { toPlayerVisible } from "./visible/state.js";
export { toPublicRolls } from "./visible/rolls.js";

// 선언
export { parseScenarioDeclaration } from "./schema/scenario.js";
export { parseCharacterRules } from "./schema/rules-data.js";

// 주사위
export { createFixedDice, type Dice, type FixedDice } from "./dice/dice.js";
export { createCryptoDice } from "./dice/crypto-dice.js";

// 판정의 스키마. LLM의 출력 형식을 같은 정의에서 만들기 위해 내보낸다.
// 내보내도 resolveRuling은 여전히 스스로 검사한다.
export { rulingSchema } from "./schema/ruling.js";
// 저장해 둔 캐릭터를 다시 읽을 때 쓰는 스키마
export { characterSheetSchema } from "./schema/character.js";
export { itemSpecSchema } from "./schema/inventory.js";

// 결과와 위반
export { type Result, type Violation, type ViolationCode } from "./result.js";

// 규칙 목록과 상한
export { RULES, RULE_IDS, type RuleId } from "./rules.js";
export {
  ADJUSTABLE_LIMITS,
  DEFAULT_LIMITS,
  HARD_LIMITS,
  type AdjustableLimit,
  type LimitOverrides,
  type Limits,
} from "./limits.js";

// 타입
export type * from "./types.js";
