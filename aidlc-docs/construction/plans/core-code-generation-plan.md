# U1 `core` 코드 생성 계획 (Code Generation Plan)

**이 문서가 U1 코드 생성의 유일한 기준이다.** 여기에 적힌 단계만, 적힌 순서대로 실행한다. 단계를 마치면 그 자리에서 `[x]`로 표시한다.

---

## 단위의 맥락

| 항목 | 내용 |
|---|---|
| 단위 | U1 `core`: 공유 타입과 게임 엔진, 저장소 뼈대 |
| 프로젝트 유형 | Greenfield. 여러 단위가 하나로 배포되는 구성 |
| 작업 위치 | `/Users/yujaeu/Documents/aidlc_dungeon` (저장소 루트) |
| 코드가 놓이는 곳 | 저장소 루트, `shared/`, `engine/`, `scripts/`, `.github/` |
| 문서가 놓이는 곳 | `aidlc-docs/construction/core/code/` (요약 문서만) |
| 브랜치 | `dev` |
| 앞선 단위에 대한 의존 | 없음 |
| 이 단위를 쓰는 단위 | U2 `api`(`shared`, `engine`), U3 `web`(`shared`) |
| 소유하는 데이터베이스 엔티티 | 없음. 게임 상태의 모양만 정의하고 저장은 U2가 한다 |

### 기준 문서

| 문서 | 쓰임 |
|---|---|
| `construction/core/functional-design/domain-entities.md` | 타입과 스키마의 모양 |
| `construction/core/functional-design/business-rules.md` | 규칙. 테스트가 번호를 참조한다 |
| `construction/core/functional-design/business-logic-model.md` | 절차, 예시 7개 |
| `construction/core/nfr-requirements/` | CORE-NFR-1~28, 도구와 버전 |
| `construction/core/nfr-design/` | 패턴 8개, 모듈 구성, 스크립트, CI |

### 이 단위가 맡은 스토리

화면과 API가 없으므로 U1에서 완료되는 스토리는 없다. 아래는 unit-of-work-story-map.md의 U1 열에 적힌 부분이며, 해당 단계가 끝나면 표시한다.

- [x] US-3: 파생 수치 계산 (Step 8, 9)
- [x] US-4: 시작 상태 구성 (Step 10)
- [x] US-5: 연산 검증과 상태 적용 (Step 11, 12)
- [x] US-6: 조건부 판정이 상태를 바꾸지 않음 (Step 12, 14)
- [x] US-7: 거절 판정이 상태를 바꾸지 않음, 없는 물건이 생기지 않음 (Step 12, 14)
- [x] US-8: 굴림, 수정치 합산, 난이도 비교, 갈래 선택 (Step 13, 14)
- [x] US-9: 확정된 굴림 결과가 바뀌지 않음 (Step 14)
- [x] US-10: 게임 밖 판정이 연산을 가질 수 없음 (Step 12, 14)
- [x] US-11: 플레이어에게 보이는 상태로의 변환 (Step 15)
- [x] US-12: 위치, 관계, 진행 상황을 바꾸는 연산 (Step 11, 12)
- [x] US-13: 명중 굴림, 피해 계산, HP 증감 (Step 13, 14)
- [x] US-15: 세션 종료 연산 (Step 11, 14)

### 정해 둔 것

| 항목 | 값 |
|---|---|
| 패키지 이름 | `@aidlc-dungeon/shared`, `@aidlc-dungeon/engine` |
| 패키지 공개 여부 | 비공개. 패키지 저장소에 올리지 않는다 |
| 테스트 파일의 위치 | `engine/tests/`. 소스의 폴더 구성을 따른다 |
| 테스트에 쓰는 룰과 시나리오 | `engine/tests/fixtures/`에 테스트용으로 작게 만든 것. 실제 콘텐츠는 U2에서 쓴다 |
| 주석과 메시지의 언어 | 코드의 이름은 영어, 주석과 위반 메시지는 한국어 |

### 실행 중에 하는 일

- 단계마다 코드를 쓴 뒤 그 단계의 테스트를 돌려 통과를 확인한다.
- 외부 패키지를 패키지 저장소에서 내려받아 설치한다 (TypeScript, ESLint, Prettier, Vitest, Zod와 그 부속).
- 커밋과 푸시는 하지 않는다. 요청하시면 한다.

---

## 단계

### 저장소 뼈대

- [x] **Step 1. 워크스페이스와 공통 설정**
  - `package.json`(루트): 비공개, Node.js `>=24 <25`, pnpm 버전 고정, 개발 도구, 스크립트(`format:check`, `lint`, `check:deps`, `typecheck`, `build`, `test`, `check:rules`, `verify`)
  - `pnpm-workspace.yaml`: `shared`, `engine`
  - `tsconfig.base.json`: 엄격 모드, 색인 접근 검사, ESM, 프로젝트 참조
  - `.nvmrc`, `.gitignore`, `.prettierrc`, `.prettierignore`
  - 충족: CORE-NFR-17, 22, 23, 28

- [x] **Step 2. 코드 검사 규칙**
  - `eslint.config.js`: 저장소 전체 규칙, `shared`의 가져오기 제한, `engine`의 가져오기 제한과 금지 목록(난수, 시각, 환경, 모듈 최상위 `let`, `Math.trunc`와 `Math.round`), 주사위 파일의 예외, `visible/`의 펼침과 `delete` 금지
  - 충족: CORE-NFR-2, 3, 17, 18

- [x] **Step 3. Docker Compose 뼈대와 환경 변수 예시**
  - `docker-compose.yml`: 서비스가 비어 있는 뼈대와 설명
  - `.env.example`: 설명만
  - 충족: CORE-NFR-25, 28

### `shared` 패키지

- [x] **Step 4. `shared` 패키지**
  - `shared/package.json`, `shared/tsconfig.json`
  - `shared/src/primitives.ts`, `character.ts`, `inventory.ts`, `visible.ts`, `events.ts`, `api.ts`, `index.ts`
  - domain-entities.md의 1, 2, 3, 7, 8장을 옮긴다
  - 빌드가 되는지 확인한다
  - 충족: CORE-NFR-19, 20

### `engine` 패키지: 기반

- [x] **Step 5. `engine` 패키지의 설정과 기반 모듈**
  - `engine/package.json`, `engine/tsconfig.json`, `engine/vitest.config.ts`(커버리지 기준, `shared`의 소스 별칭)
  - `engine/src/rules.ts`: 규칙 목록. business-rules.md의 번호 전부
  - `engine/src/limits.ts`: 상한의 기본값, 절대 한계, 조정 가능 여부, 합치는 함수
  - `engine/src/result.ts`: `Result`, 위반과 입력 오류를 만드는 함수
  - `engine/tests/helpers.ts`: `rule()`, `example()` 이름 붙이기
  - 테스트: 상한을 합치는 함수
  - 충족: CORE-NFR-14, 21, 패턴 5, 6, 7

- [x] **Step 6. 주사위**
  - `engine/src/dice/dice.ts`: `Dice` 인터페이스, 고정 주사위
  - `engine/src/dice/crypto-dice.ts`: 실제 주사위
  - `engine/src/dice/expression.ts`: 주사위 식의 해석, 최댓값 계산, 굴림, 치명타의 두 배
  - 테스트: DICE-1, DICE-9, LIMIT-4, LIMIT-5, 고정 주사위의 오류, 실제 주사위의 범위
  - 충족: CORE-NFR-3, 9, 패턴 2

- [x] **Step 7. 스키마**
  - `engine/src/schema/primitives.ts`, `character.ts`, `rules-data.ts`, `scenario.ts`, `state.ts`, `ruling.ts`
  - 모두 엄격 모드. 글 길이와 배열 개수의 절대 한계 포함
  - `CharacterInput`의 스키마가 `shared`의 타입과 맞는지 컴파일 시점에 검사한다
  - `parseScenarioDeclaration`, `parseCharacterRules`, `parseGameState`: 스키마 검사 뒤 선언끼리의 정합성 검사(시작 장소가 목록에 있는가, 표지의 초기값이 종류와 맞는가, `limits`가 절대 한계 안인가, 배경과 클래스의 조합에서 고를 기술이 모자라지 않는가 등)
  - 테스트용 자료: `engine/tests/fixtures/rules.ts`(클래스 넷, 배경 둘, 주문 몇 개), `scenario.ts`(장소, NPC, 표지, 물건, 레벨 상승 지점, 결말)
  - 테스트: 모르는 필드 거부(연산과 판정의 종류마다), 길이와 개수 상한, 선언의 정합성, `limits`의 절대 한계
  - 충족: CORE-NFR-6, 7, 8, 20, 패턴 1, 6

### `engine` 패키지: 캐릭터

- [x] **Step 8. 계산 규칙**
  - `engine/src/calc/abilities.ts`, `armor.ts`, `hp.ts`
  - 테스트: CALC-1~12. 음수의 내림 포함
  - 충족: CORE-NFR-1, 5
  - 스토리: US-3 (부분)

- [x] **Step 9. 캐릭터 만들기**
  - `engine/src/character/validate.ts`: `validateCharacterInput`
  - `engine/src/character/derive.ts`: `deriveCharacter`, `derivedStats`
  - 테스트: CHAR-1~10. 오류가 필드별로 모여 돌아오는지, 클래스 넷 각각의 시트
  - 스토리: US-3

### `engine` 패키지: 상태와 판정

- [x] **Step 10. 시작 상태**
  - `engine/src/state/initial.ts`: `buildInitialState`
  - 테스트: 소지품의 합침과 id, NPC와 표지의 초기값
  - 스토리: US-4

- [x] **Step 11. 상태 적용기**
  - `engine/src/state/reducer.ts`: 연산 13종의 적용. 복사본을 고치는 유일한 곳
  - 테스트: business-rules.md 5장의 적용 규칙 전부, PROT-1~5, 범위를 넘을 때의 잘림과 `requested`·`applied` 기록, `spend_resource`와 `remove_item`의 모자람, `level_up`의 효과
  - 스토리: US-5, US-12, US-15 (부분)

- [x] **Step 12. 구조 검증**
  - `engine/src/ruling/validate.ts`: `validateRuling`
  - 테스트: KIND-1~6, ITEM-1~4, LIMIT-1~14, 선언되지 않은 이름, 위반을 모두 모아 돌려주는지, 시나리오가 조정한 상한의 적용
  - 스토리: US-5, US-6, US-7, US-10, US-12 (부분)

- [x] **Step 13. 판정 하나의 처리**
  - `engine/src/ruling/checks.ts`: 건너뛰기 판단, 수정치와 목표값, 굴림, 결과
  - 테스트: DICE-2~8, 판정 4종 각각, 유불리와 치명타의 조합
  - 스토리: US-8, US-13 (부분)

- [x] **Step 14. 판정 해결**
  - `engine/src/ruling/resolve.ts`: `resolveRuling`
  - 테스트: SEQ-1~7, ATOM-1~4, DICE-10, 입력을 얼려 넘기기, 같은 입력과 눈에 같은 출력, NPC의 `met` 자동 표시
  - 테스트: business-logic-model.md 7장의 예시 7개 (`engine/tests/examples.test.ts`)
  - 스토리: US-5, US-6, US-7, US-8, US-9, US-10, US-13, US-15
  - 충족: CORE-NFR-1, 2, 4, 15

- [x] **Step 15. 화면용 변환**
  - `engine/src/visible/state.ts`: `toPlayerVisible`
  - `engine/src/visible/rolls.ts`: `toPublicRolls`
  - 테스트: HIDE-1~9, 표식을 넣고 변환 결과에서 찾는 테스트
  - 스토리: US-11
  - 충족: CORE-NFR-10, 11

- [x] **Step 16. 공개 진입점**
  - `engine/src/index.ts`: logical-components.md 3.4의 목록대로 내보낸다
  - 패키지 설정의 `exports` 확인. 빌드한 결과물을 실제로 불러와 보는 확인 스크립트
  - 충족: CORE-NFR-19

### 검사와 자동화

- [x] **Step 17. 검사 스크립트**
  - `scripts/check-deps.mjs`: 패키지 의존 규칙 검사
  - `scripts/check-rules.mjs`: 규칙과 테스트의 대응 검사
  - 충족: CORE-NFR-12, 13, 18

- [x] **Step 18. CI 워크플로**
  - `.github/workflows/ci.yml`: logical-components.md 7장대로
  - 충족: CORE-NFR-26, 27

- [x] **Step 19. 전체 확인**
  - `pnpm verify`를 돌려 서식, 코드 검사, 의존 검사, 타입 검사, 빌드, 테스트(커버리지 기준), 대응 검사가 모두 통과하는지 확인한다
  - 통과하지 못한 것이 있으면 고치고 다시 돌린다. 고치지 못한 것은 그대로 보고한다
  - 충족: CORE-NFR-14, 16, 22, 24

### 문서

- [x] **Step 20. README**
  - `README.md`: 프로젝트 소개, 저장소 구성, 필요한 도구, 설치와 테스트 명령. 지금 되는 것과 아직 안 되는 것(API와 화면은 U2, U3)을 적는다
  - 충족: CORE-NFR-24

- [x] **Step 21. 코드 요약 문서**
  - `aidlc-docs/construction/core/code/code-summary.md`: 만든 파일의 목록, 공개 인터페이스, 규칙과 테스트의 대응 결과, 커버리지 수치, 설계와 달라진 점, U2가 알아야 할 것

---

## 범위 밖

| 항목 | 다루는 곳 |
|---|---|
| 실제 룰 데이터와 시나리오 | U2 |
| API 서버, 데이터베이스, LLM 호출 | U2 |
| 화면 | U3 |
| Dockerfile | U2, U3 |
| `web`이 `engine`을 가져오지 못하게 하는 코드 검사 규칙 | U3 (`web`이 생길 때) |
| 데이터베이스 마이그레이션, 배포 산출물 | U1에는 해당 없음 |

---

## 규모

- 단계 21개
- 새로 만드는 파일: 설정과 스크립트 약 15개, `shared` 소스 7개, `engine` 소스 약 25개, 테스트 약 15개, 문서 2개
- 테스트가 확인하는 규칙: 약 70개와 예시 7개
