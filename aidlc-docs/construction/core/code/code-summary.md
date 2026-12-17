# U1 `core` 코드 요약

- 계획: `aidlc-docs/construction/plans/core-code-generation-plan.md` (21단계 모두 완료)
- 확인: 2026-12-16, `pnpm verify` 통과
- 커밋과 푸시는 하지 않았다. CI 워크플로는 푸시된 뒤에야 처음 돈다

---

## 1. 확인 결과

| 검사 | 결과 |
|---|---|
| 서식 (`format:check`) | 통과 |
| 코드 검사 (`lint`, 경고 0 허용) | 통과 |
| 의존 방향 (`check:deps`) | 통과 |
| 타입 검사 (`typecheck`) | 통과 |
| 빌드 (`build`) | 통과 |
| 테스트 | 9개 파일, 156개 모두 통과 |
| 커버리지 | 구문 98.5%, 갈래 97.11%, 함수 99.39%, 줄 99.38% (기준: 90 / 85 / 90 / 90) |
| 규칙과 테스트의 대응 (`check:rules`) | 규칙 94개 모두에 통과한 테스트가 있다 |
| 공개 목록 (`check:exports`) | 값 19개. 빌드 결과물을 불러와 동작 확인 |

코드 검사의 금지 규칙은 일부러 어긴 임시 파일로 실제로 걸리는지 확인했다: 엔진의 `node:fs` 가져오기, 자기 패키지 가져오기, `Math.random`, `Date`, `Math.round`, 모듈 수준 `let`, 화면용 변환의 객체 펼치기와 `delete`, `shared`의 외부 패키지 가져오기. 임시 파일은 지웠다.

---

## 2. 만든 파일

### 저장소 뼈대

| 파일 | 내용 |
|---|---|
| `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml` | 워크스페이스와 명령 |
| `tsconfig.base.json` | 공통 TypeScript 설정 (엄격, ESM) |
| `eslint.config.js` | 코드 검사와 패키지 경계, 엔진의 금지 사항 |
| `.prettierrc`, `.prettierignore`, `.nvmrc`, `.gitignore` | 서식, Node 버전, 제외 목록 |
| `docker-compose.yml`, `.env.example` | 서비스가 비어 있는 뼈대. U2와 U3이 채운다 |
| `.github/workflows/ci.yml` | `main`, `dev` 푸시와 PR에서 `pnpm verify` |
| `scripts/check-deps.mjs`, `check-rules.mjs`, `check-exports.mjs` | 검사 스크립트 |
| `README.md` | 소개, 구성, 명령, 지금 되는 것과 안 되는 것 |

### `shared` (`@aidlc-dungeon/shared`)

`src/primitives.ts`(능력치, 기술, 태도 등), `inventory.ts`, `character.ts`, `visible.ts`(화면용 상태와 굴림), `events.ts`(턴 이벤트), `api.ts`(요청과 응답), `index.ts`. 타입과 상수뿐이고 로직은 없다.

### `engine` (`@aidlc-dungeon/engine`)

| 위치 | 내용 |
|---|---|
| `src/rules.ts` | 번호가 붙은 규칙 94개의 목록 |
| `src/limits.ts` | 안전 상한의 기본값, 조정 가능한 항목, 절대 한계 |
| `src/result.ts` | 결과 값과 위반 |
| `src/types.ts` | 엔진의 타입 (스키마에서 얻은 것과 해결 결과) |
| `src/schema/` | 엄격 모드 스키마: 판정, 캐릭터, 룰 선언, 시나리오 선언, 게임 상태 |
| `src/dice/` | 주사위 인터페이스, 암호학적 난수 주사위, 정해진 눈 주사위, 주사위 식 |
| `src/calc/` | 수정치, 숙련 보너스, 방어도, HP |
| `src/character/` | 캐릭터 생성 입력의 검증과 시트 만들기 |
| `src/state/` | 시작 상태 만들기, 상태 적용기 |
| `src/ruling/` | 구조 검증, 판정 하나의 처리, 판정 해결 |
| `src/visible/` | 플레이어에게 보이는 상태와 굴림으로의 변환 |
| `src/index.ts` | 공개 진입점 |
| `tests/` | 테스트 9개 파일, 테스트용 룰과 시나리오(`fixtures/`), 도우미 |

소스 약 2,800줄, 테스트 약 3,200줄이다.

---

## 3. 공개 인터페이스

```ts
// 판정
resolveRuling(state, ruling: unknown, { scenario, rules, dice }): Result<ResolvedRuling, Violation>
validateRuling(state, ruling: unknown, { scenario, rules }): Result<Ruling, Violation>

// 캐릭터
validateCharacterInput(rules, input: unknown): Result<CharacterInput, FieldError>
deriveCharacter(rules, input: unknown): { sheet, startingItems }
derivedStats(sheet, inventory): { abilityModifiers, armorClass, spellSaveDc }

// 상태
buildInitialState(sheet, startingItems, scenario): GameState
parseGameState(input: unknown): Result<GameState, Violation>

// 화면용 변환
toPlayerVisible(state, scenario): PlayerVisibleState
toPublicRolls(rolls, scenario): PublicRoll[]

// 선언 (서버가 시작할 때 한 번)
parseCharacterRules(input: unknown): Result<ParsedRules, Violation>
parseScenarioDeclaration(input: unknown): Result<ParsedScenario, Violation>

// 주사위
createCryptoDice(): Dice
createFixedDice(values): FixedDice

// 그 밖
rulingSchema, RULES, RULE_IDS, DEFAULT_LIMITS, ADJUSTABLE_LIMITS, HARD_LIMITS
```

상태 적용기, 판정 하나의 처리, 계산 함수는 내보내지 않는다. 패키지 밖에서는 검증을 거치지 않고 상태를 바꿀 방법이 없다.

---

## 4. 규칙과 테스트의 대응

테스트 이름에 `[CALC-1]`처럼 규칙 번호를 붙였고, `check:rules`가 규칙 목록과 통과한 테스트 이름을 맞춰 본다.

| 묶음 | 개수 | 테스트 파일 |
|---|---|---|
| CALC (계산) | 12 | `calc.test.ts` |
| CHAR (캐릭터 생성) | 10 | `character.test.ts` |
| DICE (주사위) | 10 | `foundation.test.ts`, `resolve.test.ts` |
| KIND (판정 유형) | 6 | `validate.test.ts` |
| OP (연산) | 13 | `operations.test.ts` |
| ITEM (즉석 물건) | 4 | `validate.test.ts` |
| PROT (보호) | 5 | `operations.test.ts` |
| LIMIT (안전 상한) | 14 | `foundation.test.ts`, `validate.test.ts` |
| SEQ (처리 순서) | 7 | `resolve.test.ts` |
| ATOM (전부 아니면 전무) | 4 | `resolve.test.ts` |
| HIDE (숨김) | 9 | `visible.test.ts` |

business-logic-model.md 7장의 예시 7개는 문서의 판정 데이터를 그대로 옮겨 `examples.test.ts`에서 돌린다.

---

## 5. 스토리

U1은 스토리 가운데 엔진이 맡은 부분만 구현했다. 스토리가 완성되는 것은 U3이다.

| 스토리 | U1이 구현한 부분 |
|---|---|
| US-3 | 캐릭터 입력 검증과 파생 수치 계산 |
| US-4 | 시작 상태 구성 |
| US-5 | 연산 검증과 상태 적용 |
| US-6, US-7 | 조건부·거절 판정이 상태를 바꾸지 않음, 없는 물건이 생기지 않음 |
| US-8 | 굴림, 수정치 합산, 난이도 비교, 갈래 선택 |
| US-9 | 확정된 굴림 결과가 바뀌지 않음 |
| US-10 | 게임 밖 판정이 연산을 가질 수 없음, 보호 규칙 |
| US-11 | 플레이어에게 보이는 상태로의 변환 |
| US-12 | 위치, 관계, 진행 상황을 바꾸는 연산 |
| US-13 | 명중 굴림, 치명타, 피해 계산, HP 증감 |
| US-15 | 세션 종료 연산, 끝난 세션의 판정 거부 |

---

## 6. 설계와 달라진 점

| 달라진 점 | 이유 |
|---|---|
| `resolveRuling`과 `validateRuling`의 맥락에 `rules`가 추가됐다 | `level_up`이 클래스의 레벨별 표를 봐야 한다. 설계의 서명에는 `scenario`와 `dice`만 있었다 |
| 모듈 `types.ts`, `schema/inventory.ts`, `schema/issues.ts`가 추가됐다 | 타입을 한곳에서 내보내고, 물건 스키마와 스키마 오류 변환을 여러 스키마가 함께 쓴다 |
| 연산별 규칙에 OP-1 ~ OP-13 번호를 붙였다 | 기능 설계에서는 표의 행이었고 번호가 없었다. 위반에 규칙 번호를 싣고 테스트와 대응시키려면 번호가 필요하다. business-rules.md 5장에 번호 표를 추가했다 |
| `exactOptionalPropertyTypes`를 켜지 않았다 | 켜면 Zod가 추론한 선택 필드 타입(`T \| undefined`)과 `shared`의 타입이 서로 맞지 않는다. 그 밖의 엄격 옵션은 모두 켰다 |
| 검사 스크립트 `check-exports.mjs`가 추가됐고 `pnpm verify`의 마지막 단계가 됐다 | 계획 16단계의 "빌드한 결과물을 실제로 불러와 보는 확인"을 CI에서도 돌게 했다 |
| 스키마에서 걸린 위반은 `rule`이 `null`이다 | 스키마는 "모양"을 보고 규칙 번호는 "내용"에 붙는다. LIMIT-14(글 길이)도 스키마가 잡으므로 `limit_exceeded` 코드만 붙고 번호는 없다 |
| 시작 물건의 합치기 기준에 설명이 포함된다 | 이름, 종류, 수치가 같아도 설명이 다르면 다른 물건으로 둔다. 설명이 사라지는 것을 막는다 |

기능 설계의 규칙 내용 자체는 바꾸지 않았다.

---

## 7. U2가 알아야 할 것

- **룰과 시나리오 선언은 서버가 시작할 때 한 번 검사한다.** `parseCharacterRules`, `parseScenarioDeclaration`을 통과한 값만 엔진의 다른 함수에 넘길 수 있다(타입으로 막혀 있다). 실패하면 서버가 뜨지 않게 한다
- **판정은 검사하지 말고 그대로 넘긴다.** `resolveRuling`이 스스로 검사한다. LLM의 출력 형식은 `rulingSchema`에서 만든다
- **위반이 오면 LLM에게 돌려준다.** `Violation.message`는 판정자가 읽고 고칠 수 있게 위치와 허용되는 이름을 담고 있다. 다시 시도하는 횟수와 그래도 안 될 때의 처리는 U2가 정한다
- **`npc_save`에서 "성공"은 NPC의 성공이다.** 주문이 통했을 때의 연산은 `onFailure`에 적는다. 지시문에 예시로 넣을 것
- **한 판정에서 `add_item`으로 만든 물건은 같은 판정에서 가리킬 수 없다.** id는 적용할 때 붙는다
- **엔진은 저장하지 않는다.** `nextState`를 저장하고, `rolls`와 `appliedOperations`를 턴 기록에 남기는 것은 U2의 일이다. 저장소에서 읽은 상태를 `parseGameState`로 다시 검사할지도 U2가 정한다
- **웹으로 내려보내는 값은 `toPlayerVisible`과 `toPublicRolls`의 결과만 쓴다.** `ResolvedRuling`에는 난이도와 근거가 들어 있다
- **실서비스의 주사위는 `createCryptoDice()`다.** 같은 판정을 다시 해결하면 다른 눈이 나오므로, 해결은 턴마다 한 번만 하고 결과를 저장한다
- **테스트용 룰과 시나리오**(`engine/tests/fixtures/data.ts`)는 엔진 테스트 전용이다. 실제 룰 데이터와 시나리오는 U2가 쓴다. 형식의 예로는 참고할 수 있다
- `web`이 `engine`을 가져오지 못하게 하는 코드 검사 규칙은 `web`이 생기는 U3에서 추가한다
