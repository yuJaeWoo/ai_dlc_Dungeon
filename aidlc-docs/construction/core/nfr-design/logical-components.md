# U1 `core` 논리 컴포넌트 (Logical Components)

U1이 만드는 것들의 구성이다. 패턴은 [nfr-design-patterns.md](nfr-design-patterns.md)에 있다.

파일 이름은 구성을 보이기 위한 것이며, Code Generation의 계획에서 확정한다.

---

## 1. 전체 구성

```text
aidlc_dungeon/
├── package.json              워크스페이스 루트. 공통 스크립트와 개발 도구
├── pnpm-workspace.yaml       패키지 목록
├── pnpm-lock.yaml            잠금 파일
├── tsconfig.base.json        공통 컴파일 설정
├── eslint.config.js          코드 검사 규칙 (저장소 전체)
├── .prettierrc               서식 설정
├── .nvmrc                    Node.js 버전
├── .gitignore
├── .env.example              환경 변수 예시 (U1에서는 항목이 없다)
├── docker-compose.yml        뼈대 (U1에서는 서비스가 없다)
├── .github/workflows/ci.yml  CI
├── scripts/                  검사 스크립트
├── shared/                   패키지: 웹과 API가 함께 쓰는 타입
└── engine/                   패키지: 게임 엔진
```

`api/`, `content/`, `web/`은 U2와 U3에서 생긴다. `pnpm-workspace.yaml`에는 U1에서 `shared`와 `engine`만 적는다.

---

## 2. `shared` 패키지

타입 선언만 있다. 실행되는 코드는 값의 목록 몇 개뿐이다.

| 모듈 | 내용 |
|---|---|
| `primitives` | 능력치, 기술, 태도, 유불리, 난이도 단계, 회복 종류. 기술과 능력치의 대응표, 태도의 목록 같은 값 포함 |
| `character` | 캐릭터 생성 입력, 캐릭터 시트, 자원, 아는 주문 |
| `inventory` | 소지품, 무기·방어구·방패의 수치 |
| `visible` | 플레이어에게 보이는 상태, 화면용 굴림 |
| `events` | 턴 이벤트, 세션 상태, 실패 이유 |
| `api` | 요청과 응답의 형태 (초안. U2에서 확정) |
| `index` | 공개 진입점. 위의 것을 모두 내보낸다 |

- **실행 의존성**: 없음
- **공개 진입점**: 하나 (`@aidlc-dungeon/shared`)
- **스키마**: 없다. 순수 타입이다 (CORE-NFR-20)

---

## 3. `engine` 패키지

### 3.1 내부 모듈

```text
engine/src/
├── index.ts               공개 진입점
├── rules.ts               규칙 목록 (패턴 7)
├── limits.ts              안전 상한: 기본값, 절대 한계, 조정 가능 여부 (패턴 6)
├── result.ts              Result 타입, 위반과 입력 오류의 생성
├── schema/                스키마 (패턴 1의 1겹)
│   ├── primitives.ts
│   ├── character.ts       캐릭터 생성 입력
│   ├── rules-data.ts      룰 선언
│   ├── scenario.ts        시나리오 선언
│   ├── state.ts           게임 상태
│   └── ruling.ts          연산, 주사위 판정, 판정
├── dice/
│   ├── dice.ts            Dice 인터페이스, 고정 주사위
│   ├── crypto-dice.ts     실제 주사위. 난수를 쓸 수 있는 유일한 파일
│   └── expression.ts      주사위 식의 해석, 최댓값 계산
├── calc/                  계산 규칙 (CALC)
│   ├── abilities.ts       수정치, 숙련 보너스, 판정의 수정치
│   ├── armor.ts           방어도
│   └── hp.ts              최대 HP, 레벨 상승 증가량
├── character/
│   ├── validate.ts        입력 검증 (CHAR)
│   └── derive.ts          시트 만들기
├── state/
│   ├── initial.ts         시작 상태 만들기
│   └── reducer.ts         상태 적용기. 복사본을 고치는 유일한 곳
├── ruling/
│   ├── validate.ts        구조 검증 (패턴 1의 2겹)
│   ├── checks.ts          판정 하나의 처리: 건너뛰기, 수정치, 굴림, 결과
│   └── resolve.ts         판정 해결의 전체 절차
└── visible/
    ├── state.ts           플레이어에게 보이는 상태로 변환
    └── rolls.ts           화면용 굴림으로 변환
```

### 3.2 application-design의 네 부분과의 대응

| application-design | 이 구성 |
|---|---|
| A6a 주사위 (DiceRoller) | `dice/` |
| A6b 연산 검증기 (OperationValidator) | `schema/ruling.ts`, `ruling/validate.ts` |
| A6c 상태 적용기 (StateReducer) | `state/reducer.ts` |
| A6d 판정 해결기 (RulingResolver) | `ruling/resolve.ts`, `ruling/checks.ts` |

### 3.3 모듈의 의존 방향

```text
index
  |
  +--> ruling/resolve --> ruling/validate --> schema
  |         |                   |
  |         +--> ruling/checks -+--> calc --> (shared의 타입)
  |         |         |
  |         |         +--> dice
  |         +--> state/reducer --> calc, dice/expression
  |
  +--> character --> schema, calc
  +--> state/initial
  +--> visible --> calc
  +--> dice

rules, limits, result: 어디서나 쓴다. 이들은 다른 모듈을 쓰지 않는다
```

- `calc`는 상태를 고치지 않고 주사위를 쓰지 않는다. 숫자를 받아 숫자를 낸다.
- `state/reducer`만 복사본을 고친다.
- `dice/crypto-dice`만 난수를 쓴다.
- 순환 의존은 없다.

### 3.4 공개 진입점

진입점은 하나다 (`@aidlc-dungeon/engine`). 내보내는 것:

| 종류 | 내보내는 것 |
|---|---|
| 함수 | `resolveRuling`, `validateRuling`, `validateCharacterInput`, `deriveCharacter`, `buildInitialState`, `toPlayerVisible`, `toPublicRolls`, `derivedStats`, `parseScenarioDeclaration`, `parseCharacterRules`, `parseGameState` |
| 주사위 | `Dice` 인터페이스, `createCryptoDice`, `createFixedDice` |
| 타입 | 게임 상태, 판정, 연산, 주사위 판정, 해결된 판정, 굴림, 위반, 선언, `Result`, `RuleId` |
| 스키마 | 판정의 스키마 (`rulingSchema`). U2가 LLM의 출력 형식을 만드는 데 쓴다 |
| 값 | 규칙 목록, 상한의 기본값과 절대 한계 |

내보내지 않는 것: 상태 적용기, 판정 하나의 처리, 계산 함수의 내부, 판정 외의 스키마. 패키지 설정이 내부 파일의 직접 가져오기를 막는다 (CORE-NFR-19).

판정의 스키마를 내보내는 이유: U2가 같은 정의에서 LLM의 출력 형식을 만들어야 판정자와 엔진이 어긋나지 않는다. 내보내도 `resolveRuling`은 여전히 스스로 검사한다.

- **실행 의존성**: `@aidlc-dungeon/shared`, Zod
- **Node.js 내장 모듈**: `crypto` (주사위 파일에서만)

---

## 4. 빌드

### 4.1 모듈 방식

ESM만 낸다 (Q1=A).

| 항목 | 설정 |
|---|---|
| 패키지 종류 | ESM (`"type": "module"`) |
| 컴파일 대상 | Node.js 24가 지원하는 문법 그대로 |
| 모듈 해석 | Node.js의 ESM 규칙. 가져오기 경로에 확장자를 적는다 |
| 결과물 | `dist/`에 JavaScript, 타입 정의, 소스 맵 |
| 공개 진입점 | 패키지 설정의 `exports`에 `.` 하나 |

**U2에 넘기는 확인**: NestJS 12와 U2가 고를 테스트 도구가 이 패키지를 설정 없이 불러오는지. Node.js 24는 CommonJS에서 ESM을 불러올 수 있지만, 테스트 도구가 자체 모듈 처리를 하면 설정이 필요할 수 있다. 막히면 `exports`에 CommonJS 결과물을 더한다. `shared`와 `engine`의 소스는 바꿀 필요가 없다.

### 4.2 빌드 순서

```text
shared  -->  engine  -->  (U2) api
   |                         ^
   +--------> (U3) web       |
                             |
               content 파일 --+
```

TypeScript의 프로젝트 참조로 순서를 선언한다. `engine`을 빌드하면 `shared`가 먼저 빌드된다.

### 4.3 개발 중의 흐름

- 테스트는 빌드 없이 소스에서 돈다. Vitest가 TypeScript를 직접 다룬다. `engine`의 테스트가 `shared`를 찾을 때는 소스를 가리키도록 테스트 설정에서 별칭을 둔다.
- 빌드한 결과물은 U2와 U3가 쓴다. 감시 모드의 빌드 스크립트를 둔다.

---

## 5. 저장소 루트의 스크립트

로컬과 CI가 같은 명령을 쓴다 (CORE-NFR-22).

| 명령 | 하는 일 |
|---|---|
| `pnpm install` | 의존성 설치 |
| `pnpm format:check` | 서식 검사 |
| `pnpm lint` | 코드 검사. 경고도 실패 |
| `pnpm check:deps` | 패키지 의존 규칙 검사 |
| `pnpm typecheck` | 타입 검사 |
| `pnpm build` | 모든 패키지 빌드 |
| `pnpm test` | 모든 패키지의 테스트. 커버리지 기준 포함 |
| `pnpm check:rules` | 규칙과 테스트의 대응 검사 |
| `pnpm verify` | 위의 검사를 차례로 모두 실행 |

저장소를 받은 뒤 `pnpm install`과 `pnpm test`로 엔진의 테스트가 돈다 (CORE-NFR-24).

### 검사 스크립트

| 스크립트 | 하는 일 |
|---|---|
| `scripts/check-deps` | 각 패키지 설정의 의존 목록을 읽어 허용 목록과 비교한다. `shared`의 실행 의존성은 비어 있어야 하고, `engine`은 `shared`와 Zod만이어야 한다. U2, U3에서 `api`와 `web`의 규칙을 더한다 |
| `scripts/check-rules` | 테스트 실행 결과에서 규칙 번호를 모아 규칙 목록과 비교한다 (패턴 7) |

스크립트는 Node.js만으로 돈다. 외부 패키지를 쓰지 않는다.

---

## 6. 코드 검사 규칙의 구성

| 범위 | 규칙 |
|---|---|
| 저장소 전체 | TypeScript 권장 규칙(타입 정보를 쓰는 것 포함), `any` 금지, 쓰지 않는 변수 금지, 서식 규칙은 끔 |
| `shared` | 다른 워크스페이스 패키지와 외부 패키지의 가져오기 금지 |
| `engine` | `shared`와 Zod 외의 가져오기 금지. Node.js 내장 모듈 금지. `Math.random`, `Date`, `performance`, `process` 금지. 모듈 최상위의 `let` 금지. `Math.trunc`, `Math.round` 금지 |
| `engine/src/dice/crypto-dice.ts` | 위에서 `crypto` 가져오기만 허용 |
| `engine`의 테스트 | 위의 금지 가운데 가져오기 제한만 푼다 (테스트 도구) |
| `engine/src/visible/` | 객체 펼침(`...`)과 `delete` 금지 (패턴 4) |

`web`이 `engine`을 가져오지 못하게 하는 규칙은 U3에서 `web`이 생길 때 더한다. 그때까지는 `web` 자체가 없다.

---

## 7. CI 워크플로

| 항목 | 내용 |
|---|---|
| 실행 시점 | `main`과 `dev`로의 푸시, 풀 리퀘스트 |
| 실행 환경 | Ubuntu 최신, Node.js 24, 저장소에 적힌 버전의 pnpm |
| 작업 | 하나. 단계를 차례로 돌린다 |
| 단계 | 코드 받기 → Node.js와 pnpm 준비(의존성 캐시) → 잠금 파일대로 설치 → `pnpm verify` |
| 권한 | 저장소 읽기만 |
| 비밀 값 | 없음 (CORE-NFR-27) |
| 같은 브랜치의 겹친 실행 | 앞의 것을 취소한다 |

작업을 하나로 둔 이유: 엔진 전체의 검사가 1분 안팎이다. 나누면 준비 시간이 더 든다. U2, U3에서 길어지면 그때 나눈다.

`pnpm verify`가 실패한 단계에서 멈추므로, 어느 관문에서 걸렸는지는 로그의 마지막 명령으로 안다.

**현재 상태**: `dev` 브랜치가 로컬에만 있다. 워크플로는 푸시한 뒤부터 돈다.

---

## 8. Docker Compose와 환경 변수

| 파일 | U1의 내용 | 뒤에 더해지는 것 |
|---|---|---|
| `docker-compose.yml` | 서비스가 비어 있는 뼈대와 설명 주석 | U2: 데이터베이스, API. U3: 웹 |
| `.env.example` | 설명 주석만 | U2: 데이터베이스 접속, 로그인 설정, 로컬용 LLM 키 |
| `.gitignore` | `.env`와 그 변형, `node_modules`, `dist`, 커버리지 결과 | |

`.env.example`만 커밋하고 실제 `.env`는 제외한다 (CORE-NFR-28).

Dockerfile은 U1에 없다. 띄울 것이 없기 때문이다. 빌드 순서(4.2)가 U2와 U3의 Dockerfile이 따를 순서다.

---

## 9. U1에 없는 인프라 컴포넌트

| 컴포넌트 | 판단 |
|---|---|
| 데이터베이스, 캐시, 큐 | 없음. U2에서 필요한 것을 정한다 |
| 차단기, 재시도 | 없음. 엔진은 외부를 부르지 않는다 |
| 로그 수집, 지표 | 없음. 엔진은 로그를 남기지 않고 결과값에 정보를 담는다 |
| 비밀 값 보관 | 없음. U1에는 비밀 값이 없다 |
