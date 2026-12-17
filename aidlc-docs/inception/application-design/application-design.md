# 애플리케이션 설계 (Application Design)

이 문서는 아래 네 문서를 하나로 모은 통합본이다. 내용은 각 문서와 같으며, 끝에 스토리 대조표와 검증 결과를 더했다.

| 부 | 원본 문서 | 내용 |
|---|---|---|
| 1부 | components.md | 컴포넌트와 책임 |
| 2부 | component-methods.md | 데이터 형태와 메서드 |
| 3부 | services.md | 서비스 계층과 처리 흐름 |
| 4부 | component-dependency.md | 의존 관계와 데이터 흐름 |
| 5부 | (이 문서에만 있음) | 스토리 대조, 확장 가능성, 검증, 남은 결정 |

## 설계 요약

- 저장소는 `web`(Next.js), `api`(NestJS), `shared`(공유 타입), `content`(룰과 시나리오)로 이루어진다.
- API 서버는 업무 모듈 일곱 개(인증, 자격 증명, 캐릭터, 세션, GM, 게임 엔진, 콘텐츠)와 저장 계층으로 나뉜다.
- 한 턴은 **판정 호출 → 코드의 검증·굴림·상태 반영 → 저장(확정) → 서술 호출 → 저장(마무리)** 순서로 처리한다.
- AI는 정해진 범용 연산의 목록만 제안하고, 상태를 바꾸는 것은 게임 엔진뿐이다. 서술자는 상태를 바꿀 수단이 없다.
- 판정과 상태는 서술보다 먼저 확정된다. 서술이 끊겨도 주사위는 다시 굴리지 않고 서술만 다시 받는다.
- 난이도, 룰 근거, 시나리오의 숨겨진 내용은 브라우저로 내려가지 않는다.

---

# 1부. 컴포넌트

설계 계획의 답에 따른 큰 구조다.

| 결정 | 내용 | 근거 |
|---|---|---|
| 턴 처리 | 판정 호출과 서술 호출을 분리한다 | 설계 계획 Q1=B |
| 맥락 전달 | 대화 전체와 현재 게임 상태를 매 턴 전달한다 | Q2=A |
| API 모듈 | 도메인별로 나눈다 | Q3=A |
| 저장 | 현재 상태와 턴별 기록을 함께 저장한다 | Q4=C |
| 상태 변경 | AI는 정해진 범용 연산의 목록만 제안한다 | Q5=A |
| 통신 | REST와 SSE | Q6=A |
| LLM 호출 | API 서버가 호출한다 | Q7=A |
| 콘텐츠 | 저장소 안의 파일로 둔다 | Q8=A |
| 로그인 | API 서버가 처리한다 | Q9=A |
| 계약 | 공유 패키지의 타입을 웹과 API가 함께 쓴다 | Q10=A |

### 전체 구성

저장소는 네 부분으로 이루어진다.

| 부분 | 역할 |
|---|---|
| `web` | Next.js 웹 클라이언트. 화면만 담당한다 |
| `api` | NestJS API 서버. 인증, 판정, 상태, 저장, LLM 호출을 담당한다 |
| `shared` | 웹과 API가 함께 쓰는 타입 정의 |
| `content` | 룰 발췌본(문서)과 샘플 시나리오(데이터) |

여기에 데이터베이스와 외부 서비스 둘(소셜 로그인 제공자, Claude API)이 더해진다.

---

### 1. 웹 클라이언트 (`web`)

웹은 게임 규칙을 알지 못한다. API가 준 상태와 이벤트를 그리기만 한다.

#### W1. 시작 화면 (Landing)
- **목적**: 서비스를 소개하고 로그인으로 이끈다.
- **책임**: 로그인 버튼 제공, 로그인 실패 안내.
- **관련 스토리**: US-1

#### W2. 로그인 상태 관리 (AuthGate)
- **목적**: 로그인 여부에 따라 화면 접근을 가른다.
- **책임**: 현재 사용자 조회, 로그인하지 않은 접근을 시작 화면으로 돌려보냄, 로그아웃.
- **관련 스토리**: US-1

#### W3. API 키 설정 (KeySettings)
- **목적**: 플레이어가 자기 Claude API 키를 등록, 변경, 삭제한다.
- **책임**: 키 보관 위치와 전송 경로 안내, 키 입력과 확인 결과 표시, 가려진 형태로 키 표시.
- **관련 스토리**: US-2

#### W4. 캐릭터 만들기 (CharacterCreator)
- **목적**: 이름과 능력치를 입력해 캐릭터를 만든다.
- **책임**: 능력치 설명 표시, 입력 폼, API가 돌려준 검증 오류 표시. 능력치 규칙 자체는 API에서 받아 온다.
- **관련 스토리**: US-3

#### W5. 모험 목록 (SessionList)
- **목적**: 새 모험을 시작하거나 진행 중인 모험을 이어 연다.
- **책임**: 시나리오 표시, 진행 중·완료 세션 목록, 새 세션 시작.
- **관련 스토리**: US-4, US-14, US-15

#### W6. 플레이 화면 (PlayScreen)
- **목적**: 채팅과 상태 패널로 플레이한다.
- **책임**: 아래 네 하위 컴포넌트를 배치하고 턴 이벤트를 각각에 전달한다. 좁은 화면에서는 배치를 바꾼다.
- **하위 컴포넌트**
  - **W6a. 대화 기록 (ChatLog)**: 플레이어의 제안과 GM의 서술을 차례로 보여 준다. 서술은 도착하는 대로 이어 붙인다.
  - **W6b. 행동 입력 (ActionInput)**: 자유 문장 입력창. 턴이 처리되는 동안에는 보내기를 막는다.
  - **W6c. 상태 패널 (StatusPanel)**: 캐릭터 시트와 인벤토리를 읽기 전용으로 보여 준다.
  - **W6d. 주사위 결과 (DiceResult)**: 가장 최근 굴림의 주사위 눈, 수정치, 합계를 보여 준다. 난이도는 받지도 표시하지도 않는다.
- **관련 스토리**: US-4 ~ US-15

#### W7. API 연결 (ApiClient)
- **목적**: API 서버와의 통신을 한곳에 모은다.
- **책임**: REST 호출, 턴 이벤트 스트림 수신과 해석, 오류를 화면이 쓸 수 있는 형태로 변환.
- **관련 스토리**: 전체

---

### 2. API 서버 (`api`)

업무 모듈 일곱 개와 저장 계층으로 이루어진다.

#### A1. 인증 모듈 (AuthModule)
- **목적**: 소셜 로그인과 접근 검사.
- **책임**: 소셜 로그인 절차 처리, 처음 로그인한 사용자의 계정 생성, 로그인 상태 발급과 확인, 요청마다 현재 사용자 식별, 자원 소유자 검사 수단 제공.
- **관련 요구사항**: FR-7.1, FR-7.4, NFR-5.3

#### A2. 자격 증명 모듈 (CredentialModule)
- **목적**: LLM 호출에 쓸 API 키를 다룬다.
- **책임**: 키 등록·변경·삭제, 키 유효성 확인, 가려진 형태 제공, 턴 처리 시 사용할 키 결정(사용자의 키, 또는 로컬 실행에서는 환경 변수의 키). 키가 로그와 오류 메시지에 남지 않게 한다.
- **관련 요구사항**: FR-8.2, FR-8.3, NFR-5.2
- **비고**: 키를 서버에 저장할지, 요청마다 받아 쓰고 버릴지는 NFR Requirements에서 정한다(미결 사항 O-1). 이 모듈의 인터페이스는 어느 쪽이든 수용한다.

#### A3. 캐릭터 모듈 (CharacterModule)
- **목적**: 캐릭터 생성과 조회.
- **책임**: 캐릭터 생성 규칙 제공(콘텐츠 모듈에서 읽음), 입력 검증, 파생 수치 계산을 게임 엔진에 위임, 저장과 조회.
- **관련 요구사항**: FR-5.1, FR-5.2

#### A4. 세션 모듈 (SessionModule)
- **목적**: 플레이 세션의 수명과 한 턴의 처리 흐름을 조율한다.
- **책임**: 세션 시작·목록·이어 열기·완료, 턴 처리 조율(판정 → 굴림과 상태 반영 → 서술 → 저장), 이의 제기 처리, 한 세션에서 턴이 동시에 둘 처리되지 않게 함, 턴 이벤트 스트림 제공.
- **관련 요구사항**: FR-2 전체, FR-4.2, FR-7.2, FR-7.3, FR-6.3
- **비고**: 이 모듈은 흐름만 조율한다. 판단은 GM 모듈이, 계산은 게임 엔진이 한다.

#### A5. GM 모듈 (GmModule)
- **목적**: AI의 판단과 서술. LLM을 부르는 유일한 모듈이다.
- **책임**과 하위 컴포넌트
  - **A5a. 판정자 (Adjudicator)**: 플레이어의 제안을 받아 구조화된 판정을 낸다. 서술은 하지 않는다.
  - **A5b. 서술자 (Narrator)**: 확정된 결과를 받아 한국어 서술을 흘려보낸다. 상태를 바꿀 수단이 없다.
  - **A5c. 맥락 조립기 (ContextBuilder)**: 룰 발췌본, 시나리오, 현재 게임 상태, 대화 전체, 판정 기록으로 LLM 입력을 만든다. 변하지 않는 부분을 앞에 두어 재사용할 수 있게 한다. 플레이어 입력을 지시문과 분리해 담는다.
  - **A5d. LLM 연결 (LlmClient)**: Claude API 호출, 구조화된 출력과 스트리밍 처리, 키 오류·한도 초과·일시 장애를 구분해 알린다.
- **관련 요구사항**: FR-1 전체, FR-2.2, FR-2.3, FR-2.5, FR-2.6, FR-3.2, NFR-5.4, NFR-6.1

#### A6. 게임 엔진 모듈 (EngineModule)
- **목적**: 룰과 무관한 기본 연산. LLM과 데이터베이스에 의존하지 않는 순수한 코드다.
- **책임**과 하위 컴포넌트
  - **A6a. 주사위 (DiceRoller)**: 주사위 굴림과 수정치 합산.
  - **A6b. 연산 검증기 (OperationValidator)**: AI가 제안한 상태 변경 연산이 현재 상태에서 유효한지 검사한다(없는 물건을 지우는가, 수치가 범위를 벗어나는가 등).
  - **A6c. 상태 적용기 (StateReducer)**: 검증된 연산을 상태에 적용해 새 상태를 만든다. 원래 상태는 건드리지 않는다.
  - **A6d. 판정 해결기 (RulingResolver)**: 판정에 주사위 판정이 들어 있으면 굴리고, 결과에 따라 적용할 연산을 고른다.
- **관련 요구사항**: FR-2.4, FR-3.2, FR-4.2, NFR-4.1, NFR-7.2

#### A7. 콘텐츠 모듈 (ContentModule)
- **목적**: 룰 발췌본과 시나리오를 읽어 제공한다.
- **책임**: `content`의 파일을 읽고 형식을 검사, 룰 본문·캐릭터 생성 규칙·시나리오(장면, NPC, 숨겨진 정보, 종료 조건, 시작 상태)를 제공, 콘텐츠의 판 식별자 제공.
- **관련 요구사항**: FR-3.1, FR-3.2, FR-6.1, FR-6.2
- **비고**: 다른 모듈은 "콘텐츠를 가져오는 인터페이스"만 안다. 이후 데이터베이스로 옮길 때 이 모듈의 구현만 바꾼다.

#### A8. 저장 계층 (Persistence)
- **목적**: 데이터베이스 접근.
- **책임**: 사용자, 캐릭터, 세션(현재 상태 포함), 턴 기록(대화, 판정 내부 기록, 적용된 연산)의 저장과 조회. 한 턴의 상태 변경과 기록을 한 번에 저장하는 수단 제공.
- **관련 요구사항**: FR-4.1, FR-2.7, FR-7.3

---

### 3. 공유 타입 (`shared`)

- **목적**: 웹과 API의 계약을 한곳에서 정의한다.
- **내용**: 게임 상태, 상태 변경 연산, 턴 이벤트, 화면에 내려가는 주사위 결과, 요청과 응답의 형태.
- **규칙**: 플레이어에게 숨겨야 하는 정보(난이도, 룰 근거, 시나리오의 숨겨진 내용)는 웹으로 내려가는 타입에 넣지 않는다. 판정의 전체 구조는 API 내부 타입으로만 둔다.

### 4. 콘텐츠 (`content`)

- **룰 발췌본**: D&D 5판 SRD 핵심 발췌의 한국어 문서. AI가 읽는 본문과, 캐릭터 생성에 쓰는 구조화된 규칙(능력치 종류와 배분 방식)으로 이루어진다.
- **샘플 시나리오**: 구조화된 데이터 파일 하나. 장면, NPC, 숨겨진 정보, 종료 조건, 시작 상태를 담는다.
- 세부 형식은 Functional Design에서 정한다.

### 5. 외부 서비스

| 서비스 | 쓰는 곳 | 용도 |
|---|---|---|
| 소셜 로그인 제공자 | A1 인증 모듈 | 사용자 신원 확인 |
| Claude API | A5d LLM 연결 | 판정과 서술 |

---

# 2부. 컴포넌트 메서드

컴포넌트마다 주요 메서드의 이름, 목적, 입력과 출력의 형태를 적는다.
표기는 TypeScript 형식을 빌린 것이며, 필드의 세부와 업무 규칙은 단위별 Functional Design에서 정한다.

---

### 1. 핵심 데이터 형태

#### 1.1 공유 타입 (`shared`, 웹으로 내려가도 되는 것)

```ts
// 게임 상태. 세부 필드는 Functional Design에서 정한다
type GameState = {
  character: CharacterSheet;   // 능력치, HP 등
  inventory: InventoryItem[];
  world: WorldState;           // 현재 위치, NPC 관계, 일어난 사건, 진행 상황
};

// 화면에 보여 주는 굴림 결과. 난이도는 들어가지 않는다
type PublicRoll = {
  label: string;       // 예: "민첩 판정"
  die: number;         // 주사위 눈
  modifier: number;    // 수정치
  total: number;       // 합계
};

// 턴 처리 중 서버가 흘려보내는 이벤트
type TurnEvent =
  | { type: "turn_started"; turnId: string }
  | { type: "roll"; roll: PublicRoll }
  | { type: "narration_delta"; text: string }
  | { type: "state_updated"; state: PlayerVisibleState }
  | { type: "turn_completed"; turnId: string; sessionStatus: SessionStatus }
  | { type: "turn_failed"; reason: TurnFailureReason; retry: RetryKind };

type SessionStatus = "active" | "completed";
type TurnFailureReason = "key_invalid" | "key_limit" | "gm_unavailable" | "internal";
type RetryKind = "resend_action" | "resume_narration" | "fix_key";
```

`PlayerVisibleState`는 `GameState`에서 플레이어에게 숨길 부분을 뺀 것이다.

#### 1.2 API 내부 타입 (웹으로 내려가지 않는 것)

```ts
// AI가 제안하는 상태 변경. 룰과 무관한 범용 연산의 집합이다
// 연산의 정확한 목록은 Functional Design에서 정한다
type StateOperation =
  | { op: "adjust_number"; target: string; delta: number }
  | { op: "add_item"; item: InventoryItem }
  | { op: "remove_item"; itemId: string }
  | { op: "set_location"; locationId: string }
  | { op: "set_relation"; npcId: string; value: string }
  | { op: "set_flag"; key: string; value: string | number | boolean }
  | { op: "end_session"; endingId: string };

// 판정자의 출력. 서술은 들어 있지 않다
type Ruling = {
  kind: "allowed" | "conditional" | "denied" | "out_of_game";
  rationale: string;            // 내부 근거. 화면에 보이지 않는다
  condition?: string;           // conditional일 때 필요한 조건
  checks: RulingCheck[];        // 주사위 판정. 없으면 빈 배열
  operations: StateOperation[]; // 주사위와 무관하게 적용할 연산
  revisesTurnId?: string;       // 이의 제기로 앞선 판정을 재검토한 경우
};

type RulingCheck = {
  label: string;                // 예: "민첩 판정"
  modifierSource: string;       // 수정치를 가져올 능력치
  difficulty: number;           // 난이도. 화면에 보이지 않는다
  onSuccess: StateOperation[];
  onFailure: StateOperation[];
};

// 게임 엔진이 판정을 해결한 결과
type ResolvedRuling = {
  ruling: Ruling;
  rolls: ResolvedRoll[];           // 주사위 눈, 수정치, 합계, 난이도, 성공 여부
  appliedOperations: StateOperation[];
  nextState: GameState;
};

// 턴 기록. 판정의 내부 근거를 포함한다 (FR-2.7)
type TurnRecord = {
  turnId: string;
  sessionId: string;
  playerText: string;
  resolved: ResolvedRuling;
  narration: string | null;        // 서술이 끝나기 전에는 null
  status: "resolved" | "narrated";
};
```

**설계 메모**: `out_of_game`은 게임과 무관하거나 부적절한 입력, 상태나 지시문을 조작하려는 입력에 대한 판정 유형이다(US-10). 이 유형은 연산을 가질 수 없다.

---

### 2. 웹 클라이언트

#### W7. ApiClient

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `getMe()` | 현재 로그인한 사용자 조회 | 없음 | `User \| null` |
| `logout()` | 로그아웃 | 없음 | `void` |
| `getKeyStatus()` | 키 등록 여부와 가려진 형태 조회 | 없음 | `KeyStatus` |
| `saveKey(key)` | 키 등록 또는 변경 | `string` | `KeyStatus` |
| `deleteKey()` | 키 삭제 | 없음 | `void` |
| `getCharacterRules()` | 캐릭터 생성 규칙과 능력치 설명 조회 | 없음 | `CharacterRules` |
| `createCharacter(input)` | 캐릭터 생성 | `CharacterInput` | `Character` |
| `listCharacters()` | 내 캐릭터 목록 | 없음 | `Character[]` |
| `listScenarios()` | 플레이할 수 있는 시나리오 목록 | 없음 | `ScenarioSummary[]` |
| `listSessions()` | 내 세션 목록 | 없음 | `SessionSummary[]` |
| `startSession(input, onEvent)` | 새 세션 시작. 첫 장면을 스트림으로 받는다 | `{ characterId, scenarioId }`, 이벤트 처리 함수 | `SessionSummary` |
| `getSession(id)` | 세션의 대화 기록과 현재 상태 조회 | `string` | `SessionView` |
| `sendAction(id, text, onEvent)` | 행동 제안. 턴 이벤트를 스트림으로 받는다 | 세션 ID, `string`, 이벤트 처리 함수 | `void` |
| `resumeNarration(id, turnId, onEvent)` | 서술이 끊긴 턴의 서술을 다시 받는다 | 세션 ID, 턴 ID, 이벤트 처리 함수 | `void` |

#### W6. PlayScreen

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `handleTurnEvent(event)` | 턴 이벤트를 종류에 따라 대화 기록, 주사위 결과, 상태 패널에 반영 | `TurnEvent` | `void` |
| `submitAction(text)` | 입력을 보내고 처리 중에는 입력을 막는다 | `string` | `void` |

나머지 화면 컴포넌트(W1~W5)는 ApiClient의 메서드를 호출해 결과를 그리는 것이 전부이므로 따로 적지 않는다.

---

### 3. API 서버

#### A1. AuthModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `beginSocialLogin()` | 소셜 로그인 제공자로 보낸다 | 없음 | 이동할 주소 |
| `completeSocialLogin(callback)` | 제공자의 응답을 확인하고 사용자를 찾거나 만든 뒤 로그인 상태를 발급 | 제공자 응답 | 로그인 상태 |
| `getCurrentUser(request)` | 요청에서 현재 사용자를 식별 | 요청 | `User \| null` |
| `logout(request)` | 로그인 상태 폐기 | 요청 | `void` |
| `assertOwner(user, resource)` | 자원의 소유자가 아니면 거부 | `User`, 소유자 정보를 가진 자원 | `void` 또는 거부 |

#### A2. CredentialModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `getKeyStatus(user)` | 키 등록 여부와 가려진 형태 | `User` | `KeyStatus` |
| `saveKey(user, key)` | 키의 유효성을 확인한 뒤 등록 | `User`, `string` | `KeyStatus` 또는 유효하지 않음 |
| `deleteKey(user)` | 키 삭제 | `User` | `void` |
| `resolveKey(user)` | 턴 처리에 쓸 키를 결정 | `User` | `LlmCredential` 또는 키 없음 |

`LlmCredential`은 문자열로 출력하거나 기록할 때 값이 드러나지 않는 형태로 다룬다.

#### A3. CharacterModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `getRules()` | 캐릭터 생성 규칙과 능력치 설명 | 없음 | `CharacterRules` |
| `create(user, input)` | 입력을 검증하고 파생 수치를 계산해 저장 | `User`, `CharacterInput` | `Character` 또는 검증 오류 목록 |
| `list(user)` | 내 캐릭터 목록 | `User` | `Character[]` |
| `get(user, id)` | 캐릭터 조회. 소유자만 가능 | `User`, `string` | `Character` |

#### A4. SessionModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `start(user, characterId, scenarioId)` | 시작 상태를 만들고 첫 장면을 서술 | `User`, `string`, `string` | `TurnEvent`의 스트림 |
| `list(user)` | 내 세션 목록(진행 중, 완료) | `User` | `SessionSummary[]` |
| `getView(user, sessionId)` | 대화 기록, 플레이어에게 보이는 상태, 마무리되지 않은 턴 여부 | `User`, `string` | `SessionView` |
| `processTurn(user, sessionId, text)` | 한 턴의 처리 흐름을 조율 | `User`, `string`, `string` | `TurnEvent`의 스트림 |
| `resumeNarration(user, sessionId, turnId)` | 판정은 끝났으나 서술이 끊긴 턴의 서술을 다시 생성 | `User`, `string`, `string` | `TurnEvent`의 스트림 |

이의 제기는 별도 메서드가 아니다. 플레이어의 반론도 `processTurn`으로 들어오며, 판정자가 앞선 판정을 재검토하는 입력인지 판단한다.

#### A5. GmModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `Adjudicator.adjudicate(context, playerText, credential)` | 제안을 검토해 구조화된 판정을 낸다 | `GmContext`, `string`, `LlmCredential` | `Ruling` |
| `Narrator.narrateOpening(context, credential)` | 첫 장면을 서술 | `GmContext`, `LlmCredential` | 서술 조각의 스트림 |
| `Narrator.narrateTurn(context, playerText, resolved, credential)` | 확정된 결과를 서술 | `GmContext`, `string`, `ResolvedRuling`, `LlmCredential` | 서술 조각의 스트림 |
| `ContextBuilder.build(session, content)` | 룰, 시나리오, 현재 상태, 대화 전체, 판정 기록으로 맥락을 조립 | `Session`, `ContentBundle` | `GmContext` |
| `LlmClient.completeStructured(request, credential)` | 정해진 구조의 출력을 받는다 | LLM 요청, `LlmCredential` | 구조화된 결과 또는 `LlmError` |
| `LlmClient.streamText(request, credential)` | 글을 스트림으로 받는다 | LLM 요청, `LlmCredential` | 글 조각의 스트림 또는 `LlmError` |
| `LlmClient.verifyKey(credential)` | 키가 유효한지 확인 | `LlmCredential` | 유효 여부 |

`LlmError`는 키 무효, 한도 초과, 일시 장애를 구분한다.

#### A6. EngineModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `DiceRoller.roll(spec)` | 주사위를 굴린다 | 주사위 명세 | 주사위 눈 |
| `OperationValidator.validate(state, operations)` | 연산이 현재 상태에서 유효한지 검사 | `GameState`, `StateOperation[]` | 통과 또는 위반 목록 |
| `StateReducer.apply(state, operations)` | 연산을 적용한 새 상태를 만든다 | `GameState`, `StateOperation[]` | `GameState` |
| `RulingResolver.resolve(state, ruling)` | 판정을 검증하고, 주사위 판정이 있으면 굴려 적용할 연산을 고른 뒤 적용 | `GameState`, `Ruling` | `ResolvedRuling` 또는 위반 목록 |
| `deriveCharacter(rules, input)` | 능력치에서 파생 수치를 계산 | `CharacterRules`, `CharacterInput` | `CharacterSheet` |
| `toPlayerVisible(state)` | 플레이어에게 숨길 부분을 뺀다 | `GameState` | `PlayerVisibleState` |

게임 엔진의 메서드는 모두 같은 입력에 같은 출력을 낸다. 단, 주사위만 예외이며 테스트에서는 주사위를 고정 값으로 바꿔 끼울 수 있어야 한다.

#### A7. ContentModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `getRuleText()` | AI가 읽을 룰 발췌본 본문 | 없음 | `string` |
| `getCharacterRules()` | 캐릭터 생성 규칙 | 없음 | `CharacterRules` |
| `listScenarios()` | 시나리오 목록(숨겨진 내용 제외) | 없음 | `ScenarioSummary[]` |
| `getScenario(id)` | 시나리오 전체(숨겨진 내용 포함) | `string` | `Scenario` |
| `getBundle(scenarioId)` | 한 세션에 필요한 룰과 시나리오 묶음, 판 식별자 포함 | `string` | `ContentBundle` |

#### A8. Persistence

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `users.findOrCreate(identity)` | 소셜 신원으로 사용자를 찾거나 만든다 | 소셜 신원 | `User` |
| `characters.save / find / listByUser` | 캐릭터 저장과 조회 | | |
| `sessions.create(session)` | 세션 생성 | `Session` | `Session` |
| `sessions.find(id) / listByUser(userId)` | 세션 조회 | | |
| `sessions.acquireTurnLock(sessionId)` | 한 세션에서 턴이 동시에 처리되지 않게 한다 | `string` | 잠금 또는 이미 처리 중 |
| `turns.commitResolved(sessionId, record, nextState, status)` | 턴 기록과 새 상태, 세션 상태를 한 번에 저장 | | `void` |
| `turns.attachNarration(turnId, narration)` | 서술을 턴 기록에 붙이고 턴을 마무리 | `string`, `string` | `void` |
| `turns.listBySession(sessionId)` | 세션의 턴 기록 | `string` | `TurnRecord[]` |

---

# 3부. 서비스 계층

서비스는 컴포넌트들을 엮어 하나의 사용자 흐름을 완성한다.
스스로 판단하거나 계산하지 않고, 순서와 실패 처리만 책임진다.

| 서비스 | 속한 모듈 | 조율하는 흐름 |
|---|---|---|
| S1. TurnService | A4 세션 모듈 | 한 턴의 처리, 이의 제기, 끊긴 서술의 재개 |
| S2. SessionService | A4 세션 모듈 | 세션 시작, 목록, 이어 열기, 완료 |
| S3. CharacterService | A3 캐릭터 모듈 | 캐릭터 생성 |
| S4. AuthService | A1 인증 모듈 | 로그인과 접근 검사 |
| S5. CredentialService | A2 자격 증명 모듈 | API 키 등록과 사용 |

---

### S1. TurnService: 한 턴의 처리

제품의 핵심 흐름이다. 플레이어의 제안 하나를 받아 판정, 굴림과 상태 반영, 서술, 저장까지 끝낸다.

#### 처리 순서

| 단계 | 하는 일 | 맡는 컴포넌트 | 실패하면 |
|---|---|---|---|
| 1 | 로그인과 세션 소유자를 확인한다 | A1 | 거부 |
| 2 | 세션이 진행 중인지, 마무리되지 않은 턴이 없는지 확인한다 | A8 | 완료된 세션이면 거부. 마무리되지 않은 턴이 있으면 서술 재개로 안내 |
| 3 | 세션의 턴 잠금을 얻는다 | A8 | 이미 처리 중이면 거부 |
| 4 | 사용할 API 키를 결정한다 | A2 | `turn_failed(fix_key)` |
| 5 | 맥락을 조립한다 | A5c, A7 | `turn_failed(resend_action)` |
| 6 | **판정**: 구조화된 판정을 받는다 | A5a | `turn_failed`. 상태는 바뀌지 않았다 |
| 7 | **해결**: 판정을 검증하고, 주사위를 굴리고, 새 상태를 만든다 | A6d | 위반이 있으면 6단계를 한 번 다시 시도하고, 그래도 안 되면 `turn_failed(resend_action)` |
| 8 | **확정**: 턴 기록, 새 상태, 세션 상태를 한 번에 저장한다 | A8 | `turn_failed(resend_action)`. 저장되지 않았으므로 상태는 바뀌지 않았다 |
| 9 | 굴림이 있었으면 `roll` 이벤트를 보낸다 | | |
| 10 | **서술**: 확정된 결과를 서술로 흘려보낸다 (`narration_delta`) | A5b | `turn_failed(resume_narration)`. 판정과 상태는 이미 확정되어 있다 |
| 11 | 서술을 턴 기록에 붙여 턴을 마무리한다 | A8 | `turn_failed(resume_narration)` |
| 12 | `state_updated`와 `turn_completed`를 보낸다 | A6 | |
| 13 | 턴 잠금을 푼다 (실패한 경우에도 항상) | A8 | |

#### 확정 시점에 대한 결정

턴은 두 번에 걸쳐 저장된다. 8단계에서 판정과 상태가 확정되고, 11단계에서 서술이 붙는다.

- **6~8단계에서 실패**하면 아무것도 저장되지 않는다. 상태는 행동을 보내기 전과 같고, 플레이어는 같은 행동을 다시 보낼 수 있다.
- **10~11단계에서 실패**하면 판정, 굴림 결과, 상태 변화는 이미 확정되어 있다. 플레이어는 같은 행동을 다시 보내는 것이 아니라 **서술만 다시 받는다**. 주사위는 다시 굴리지 않는다.

이렇게 한 이유는 두 가지다. 첫째, 서술이 끝난 뒤에야 저장하면 플레이어가 주사위 결과를 본 뒤 화면을 닫아 다시 굴릴 수 있다. 둘째, 어느 시점에 끊겨도 상태는 "그 턴 이전"이거나 "그 턴의 결과가 전부 반영된 뒤" 둘 중 하나다(US-14 기준 6).

**스토리와의 차이**: US-5 기준 5는 "GM 호출이 실패하면 상태는 행동을 보내기 전과 같고 같은 행동을 다시 보낼 수 있다"고 적었다. 이 설계에서는 그 문장이 판정 단계의 실패에만 해당하고, 서술 단계의 실패에서는 "결과는 확정되고 서술만 다시 받는다"가 된다. 설계 승인 뒤 stories.md의 US-5를 이에 맞게 고쳤다(기준 5를 좁히고 기준 6을 추가).

#### 판정이 유효하지 않을 때

AI가 낸 판정이 검증을 통과하지 못하는 경우(없는 물건을 지우려 한다, `denied`인데 연산이 있다 등)의 처리다.

1. 위반 내용을 붙여 판정을 한 번 더 요청한다.
2. 두 번째도 통과하지 못하면 턴을 실패로 끝내고 아무것도 저장하지 않는다.

유효하지 않은 판정은 어떤 경우에도 상태에 반영되지 않는다(FR-4.2).

#### 이의 제기

이의 제기는 별도 흐름이 아니라 같은 턴 처리다. 차이는 판정자의 입력과 출력에만 있다.

- 맥락 조립기가 넘기는 판정 기록에 직전 판정의 내부 근거가 들어 있다.
- 판정자는 플레이어의 입력이 앞선 판정에 대한 반론인지 판단하고, 반론이면 근거가 현재 게임 상태와 맞는지 검토해 판정을 유지하거나 바꾼다. 어느 쪽이든 `revisesTurnId`에 앞선 턴을 적는다.
- 새로운 근거가 없는 반복이면 판정을 유지하고, 서술자가 이야기 안에서 논의를 끝낸다(스토리 계획 Q7=C).
- 이미 굴린 주사위의 결과는 재검토 대상이 아니다. 굴림 결과는 턴 기록에 확정되어 있고 바꾸는 연산이 없다(US-9 기준 6).

#### 전투

전투도 같은 턴 처리로 다룬다. 한 턴의 판정이 주사위 판정을 여러 개 가질 수 있으므로(`Ruling.checks`), 내 공격과 상대의 반격을 한 턴에 담을 수 있다. 전투 규칙을 어디까지 넣을지와 그에 따른 판정 구조의 세부는 Functional Design에서 정한다(미결 사항 O-2).

#### 시나리오의 끝

판정의 연산에 `end_session`이 들어 있고 검증을 통과하면, 8단계에서 세션 상태를 완료로 함께 저장한다. 서술자는 결말을 서술한다. 완료된 세션은 2단계에서 새 행동을 거부한다(US-15 기준 3).

#### 끊긴 서술의 재개 (`resumeNarration`)

1. 로그인과 소유자를 확인하고 턴 잠금을 얻는다.
2. 턴 기록이 "판정은 확정, 서술은 없음" 상태인지 확인한다.
3. 저장된 판정 결과로 서술만 다시 생성해 흘려보낸다. 굴림 결과는 저장된 값을 `roll` 이벤트로 다시 보낸다.
4. 서술을 붙여 턴을 마무리하고 `state_updated`, `turn_completed`를 보낸다.

---

### S2. SessionService

#### 세션 시작

| 단계 | 하는 일 | 맡는 컴포넌트 |
|---|---|---|
| 1 | 로그인, 캐릭터 소유자, API 키를 확인한다 | A1, A3, A2 |
| 2 | 시나리오와 룰 묶음을 가져온다 | A7 |
| 3 | 시나리오의 시작 상태와 캐릭터로 첫 게임 상태를 만든다 | A6 |
| 4 | 첫 장면을 서술로 흘려보낸다 | A5b |
| 5 | 서술이 끝나면 세션, 첫 상태, 첫 서술을 한 번에 저장한다 | A8 |
| 6 | `state_updated`와 `turn_completed`를 보낸다 | |

첫 장면에는 굴림도 상태 변화도 없으므로 턴 처리와 달리 **서술이 끝난 뒤 한 번만 저장**한다. 서술 도중 실패하면 세션이 만들어지지 않으며, 절반만 만들어진 세션이 남지 않는다(US-4 기준 5).

#### 이어 열기

`getView`가 대화 기록 전체, 플레이어에게 보이는 현재 상태, 마무리되지 않은 턴의 유무를 돌려준다. 마무리되지 않은 턴이 있으면 웹이 서술 재개를 요청한다. 별도의 저장 조작은 없다. 턴이 확정될 때마다 저장되기 때문이다(US-14 기준 1).

#### 콘텐츠의 판

세션은 시작할 때의 콘텐츠 판 식별자를 기록한다. 파일이 바뀐 뒤 진행 중이던 세션을 어떻게 다룰지는 Functional Design에서 정한다.

---

### S3. CharacterService: 캐릭터 생성

1. 로그인을 확인한다 (A1).
2. 캐릭터 생성 규칙을 가져온다 (A7).
3. 입력을 규칙에 비추어 검증한다. 위반이 있으면 위반 목록을 돌려준다.
4. 파생 수치를 계산한다 (A6).
5. 저장한다 (A8).

LLM을 쓰지 않는다. API 키가 없어도 캐릭터를 만들 수 있다.

### S4. AuthService: 로그인과 접근 검사

- 소셜 로그인 절차를 처리하고, 처음 온 사용자의 계정을 만든다.
- 모든 요청에서 현재 사용자를 식별한다.
- 캐릭터, 세션, 턴에 대한 모든 접근은 소유자 검사를 거친다. 검사는 서비스의 첫 단계에서 한다.

### S5. CredentialService: API 키

- 키를 등록할 때 LLM 연결로 유효성을 확인한다.
- 턴 처리와 세션 시작 때 사용할 키를 결정해 GM 모듈에 넘긴다. GM 모듈은 키를 받아 쓰기만 하고 보관하지 않는다.
- 키의 보관 방식은 NFR Requirements에서 정한다(미결 사항 O-1).

---

### 서비스 사이의 호출 규칙

- 서비스는 다른 모듈의 저장소에 직접 접근하지 않고 그 모듈의 서비스를 거친다.
- LLM을 부르는 것은 GM 모듈뿐이다.
- 게임 상태를 바꾸는 것은 게임 엔진의 상태 적용기뿐이고, 그 결과를 저장하는 것은 TurnService와 SessionService뿐이다.
- 게임 엔진은 다른 어떤 모듈도 호출하지 않는다.

---

# 4부. 의존 관계

### 1. 의존 관계 표

행의 컴포넌트가 열의 컴포넌트를 사용하면 ●로 표시한다.

| 사용하는 쪽 \ 사용되는 쪽 | A1 인증 | A2 자격 증명 | A3 캐릭터 | A4 세션 | A5 GM | A6 엔진 | A7 콘텐츠 | A8 저장 | shared |
|---|---|---|---|---|---|---|---|---|---|
| **web** |   |   |   |   |   |   |   |   | ● |
| **A1 인증** |   |   |   |   |   |   |   | ● | ● |
| **A2 자격 증명** | ● |   |   |   | ● |   |   | ● | ● |
| **A3 캐릭터** | ● |   |   |   |   | ● | ● | ● | ● |
| **A4 세션** | ● | ● | ● |   | ● | ● | ● | ● | ● |
| **A5 GM** |   |   |   |   |   |   |   |   | ● |
| **A6 엔진** |   |   |   |   |   |   |   |   | ● |
| **A7 콘텐츠** |   |   |   |   |   |   |   |   | ● |
| **A8 저장** |   |   |   |   |   |   |   |   | ● |

- **web**은 API 서버의 모듈을 직접 참조하지 않는다. REST와 SSE로만 통신하고, 타입만 `shared`에서 가져온다.
- **A2 자격 증명**이 A5 GM을 쓰는 것은 키의 유효성을 확인하기 위해서다(`LlmClient.verifyKey`).
- **A5 GM**은 맥락을 조립할 때 세션과 콘텐츠의 **데이터**를 인자로 받는다. 세션 모듈이나 콘텐츠 모듈을 호출하지 않는다.
- **A6 엔진**, **A7 콘텐츠**, **A8 저장**은 다른 업무 모듈에 의존하지 않는다.
- 순환 의존은 없다.

### 2. 의존 방향의 규칙

| 규칙 | 이유 |
|---|---|
| A6 엔진은 어떤 모듈에도 의존하지 않는다 | LLM과 데이터베이스 없이 단위 테스트할 수 있어야 한다 (NFR-7.2) |
| A5 GM은 A6 엔진과 A8 저장에 의존하지 않는다 | AI는 상태를 직접 바꾸거나 저장할 수 없다 (FR-4.2) |
| LLM을 부르는 코드는 A5 GM 안에만 있다 | 키의 사용처와 지시문 구성을 한곳에서 관리한다 (NFR-5.2, NFR-5.4) |
| 흐름의 조율은 A4 세션에만 있다 | 판단(A5)과 계산(A6)이 서로를 모른 채 조율자를 통해서만 만난다 |
| 숨겨야 할 정보는 `shared`의 웹용 타입에 없다 | 난이도, 룰 근거, 시나리오의 숨겨진 내용이 브라우저로 내려가지 않는다 (FR-2.5) |

### 3. 통신 방식

| 구간 | 방식 | 내용 |
|---|---|---|
| web → api | REST | 로그인 상태 조회, 키 관리, 캐릭터, 세션 목록과 조회 |
| web → api | 요청 하나에 SSE 응답 | 세션 시작, 행동 제안, 서술 재개. 응답은 `TurnEvent`의 흐름이다 |
| api → 소셜 로그인 제공자 | 표준 로그인 절차 | 사용자 신원 확인 |
| api → Claude API | HTTPS | 판정은 구조화된 출력, 서술은 스트리밍 |
| api → 데이터베이스 | 데이터베이스 연결 | 저장과 조회 |
| api 내부 모듈 사이 | 프로세스 안의 직접 호출 | 모듈의 공개 서비스를 통해서만 |

### 4. 구성 도식

```mermaid
flowchart LR
    Player(["Player"])

    subgraph WEB["web"]
        Screens["Screens W1-W6"]
        ApiClient["ApiClient W7"]
    end

    subgraph API["api"]
        Auth["A1 Auth"]
        Cred["A2 Credential"]
        Char["A3 Character"]
        Sess["A4 Session"]
        Gm["A5 GM"]
        Eng["A6 Engine"]
        Cont["A7 Content"]
        Pers["A8 Persistence"]
    end

    Shared["shared types"]
    Files["content files"]
    Db[("Database")]
    Social["Social login provider"]
    Claude["Claude API"]

    Player --> Screens
    Screens --> ApiClient
    ApiClient -->|"REST and SSE"| Auth
    ApiClient -->|"REST and SSE"| Cred
    ApiClient -->|"REST and SSE"| Char
    ApiClient -->|"REST and SSE"| Sess

    Sess --> Auth
    Sess --> Cred
    Sess --> Char
    Sess --> Gm
    Sess --> Eng
    Sess --> Cont
    Sess --> Pers
    Char --> Auth
    Char --> Eng
    Char --> Cont
    Char --> Pers
    Cred --> Auth
    Cred --> Gm
    Cred --> Pers
    Auth --> Pers

    Auth --> Social
    Gm --> Claude
    Cont --> Files
    Pers --> Db

    WEB -.-> Shared
    API -.-> Shared
```

#### 텍스트 대체 표현

```text
Player -> web (화면 W1-W6 -> ApiClient W7) -> [REST, SSE] -> api

api 내부
  A4 Session    -> A1 Auth, A2 Credential, A3 Character, A5 GM, A6 Engine, A7 Content, A8 Persistence
  A3 Character  -> A1 Auth, A6 Engine, A7 Content, A8 Persistence
  A2 Credential -> A1 Auth, A5 GM, A8 Persistence
  A1 Auth       -> A8 Persistence
  A5 GM, A6 Engine, A7 Content, A8 Persistence -> 다른 업무 모듈에 의존하지 않음

api 외부
  A1 Auth        -> 소셜 로그인 제공자
  A5 GM          -> Claude API
  A7 Content     -> content 파일
  A8 Persistence -> 데이터베이스

web 과 api 는 shared 의 타입을 함께 쓴다
```

### 5. 한 턴의 데이터 흐름

```mermaid
sequenceDiagram
    participant W as web
    participant S as A4 Session
    participant C as A2 Credential
    participant G as A5 GM
    participant E as A6 Engine
    participant P as A8 Persistence
    participant L as Claude API

    W->>S: sendAction(sessionId, text)
    S->>P: load session and acquire turn lock
    S->>C: resolveKey(user)
    S->>G: build context and adjudicate
    G->>L: structured request
    L-->>G: Ruling
    G-->>S: Ruling
    S->>E: resolve(state, ruling)
    E-->>S: ResolvedRuling with rolls and next state
    S->>P: commitResolved(record, next state)
    S-->>W: event roll
    S->>G: narrateTurn(resolved)
    G->>L: streaming request
    L-->>G: text chunks
    G-->>S: text chunks
    S-->>W: event narration_delta
    S->>P: attachNarration(turnId, narration)
    S-->>W: event state_updated
    S-->>W: event turn_completed
    S->>P: release turn lock
```

#### 텍스트 대체 표현

```text
 1. web      -> Session     : 행동 제안 (세션 ID, 문장)
 2. Session  -> Persistence : 세션을 읽고 턴 잠금을 얻는다
 3. Session  -> Credential  : 사용할 API 키를 결정한다
 4. Session  -> GM          : 맥락을 조립하고 판정을 요청한다
 5. GM       -> Claude API  : 구조화된 출력 요청
 6. GM       -> Session     : 판정 (Ruling)
 7. Session  -> Engine      : 판정을 검증하고 주사위를 굴리고 새 상태를 만든다
 8. Session  -> Persistence : 턴 기록과 새 상태를 한 번에 저장한다 (확정)
 9. Session  -> web         : roll 이벤트
10. Session  -> GM          : 확정된 결과의 서술을 요청한다
11. GM       -> Claude API  : 스트리밍 요청
12. Session  -> web         : narration_delta 이벤트 (여러 번)
13. Session  -> Persistence : 서술을 턴 기록에 붙인다 (마무리)
14. Session  -> web         : state_updated, turn_completed 이벤트
15. Session  -> Persistence : 턴 잠금을 푼다
```

8번이 끝나기 전에 실패하면 아무것도 저장되지 않는다. 8번 뒤에 실패하면 결과는 확정된 채로 남고 서술만 다시 받는다.

### 6. 숨겨야 할 정보의 경계

| 정보 | 있는 곳 | 브라우저로 내려가는가 |
|---|---|---|
| GM 지시문, 룰 발췌본 본문 | A5 GM, A7 콘텐츠 | 아니오 |
| 시나리오의 숨겨진 내용 | A7 콘텐츠 | 아니오 |
| 판정의 내부 근거와 난이도 | A4 세션, A8 저장 (턴 기록) | 아니오 |
| 주사위 눈, 수정치, 합계 | `PublicRoll` | 예 |
| 캐릭터 시트, 인벤토리 | `PlayerVisibleState` | 예 |
| GM의 서술 | `narration_delta` | 예 |
| 플레이어의 API 키 | A2 자격 증명 | 가려진 형태로만 |

---

# 5부. 대조와 검증

## 스토리 대조표

| 스토리 | 웹 | API 모듈 | 서비스 |
|---|---|---|---|
| US-1 소셜 로그인 | W1, W2 | A1, A8 | S4 |
| US-2 API 키 등록 | W3 | A2, A5d | S5 |
| US-3 캐릭터 생성 | W4 | A3, A6, A7, A8 | S3 |
| US-4 모험 시작 | W5, W6 | A4, A5b, A5c, A6, A7, A8 | S2 |
| US-5 자유 제안과 허용 | W6 | A4, A5, A6, A8 | S1 |
| US-6 조건부 가능 | W6 | A4, A5a, A6 | S1 |
| US-7 불가능 | W6 | A4, A5a, A6 | S1 |
| US-8 주사위 판정 | W6d | A4, A5, A6a, A6d, A8 | S1 |
| US-9 이의 제기 | W6 | A4, A5a, A5c, A8 | S1 |
| US-10 세계 안에서 거절 | W6 | A5a, A5c, A6b | S1 |
| US-11 상태 패널 | W6c, W6d | A4, A6 | S1 |
| US-12 세계의 기억 | W6 | A5c, A6, A8 | S1 |
| US-13 전투 | W6 | A4, A5a, A6 | S1 |
| US-14 이어 하기 | W5, W6 | A4, A8 | S1, S2 |
| US-15 결말 | W5, W6 | A4, A5, A6, A7 | S1, S2 |

15개 스토리 모두 맡는 컴포넌트가 있다.

## MVP 이후 에픽에 대한 확장 가능성

| 에픽 | 설계가 막지 않는 이유 | 그때 바뀌는 곳 |
|---|---|---|
| Epic 6 함께 플레이하기 | 턴 결과가 `TurnEvent`의 흐름으로 정의되어 있어 전송 수단을 바꿔도 이벤트는 다시 쓴다. 턴 잠금이 이미 세션 단위다 | 통신 방식(실시간 통로 추가), 세션의 참가자 모델, 턴 순서 조율 |
| Epic 7 시나리오 만들기 | 시나리오가 데이터이고 콘텐츠 모듈의 인터페이스 뒤에 있다 | A7의 구현(파일에서 데이터베이스로), 편집 화면 |
| Epic 8 룰 올리기 | 룰은 AI가 읽는 문서이고 게임 엔진에는 특정 룰에 묶인 코드가 없다 | A7의 구현, 캐릭터 생성 규칙의 형식 |
| Epic 9 캠페인 | 캐릭터가 세션과 따로 저장된다 | 세션 사이에 상태를 넘기는 규칙, 맥락 전달 방식(요약 도입) |
| Epic 10 공개 배포 | 키가 사용자별로 다뤄지고 LLM 호출이 서버에 있다 | Infrastructure Design 단계 실행 |

## 설계 검증

| 점검 항목 | 결과 |
|---|---|
| 모든 기능 요구(FR-1 ~ FR-8)를 맡는 컴포넌트가 있는가 | 있다. FR-1·FR-2는 A4·A5·A6, FR-3은 A7·A5·A6, FR-4는 A6·A8, FR-5는 A3, FR-6은 A7, FR-7은 A1·A4·A8, FR-8은 A2·A5d |
| 순환 의존이 없는가 | 없다 |
| "상태 변경은 코드를 거쳐서만"(FR-4.2)이 구조로 지켜지는가 | 지켜진다. A5 GM은 A6·A8에 의존하지 않고, 상태를 만드는 것은 A6의 상태 적용기뿐이다 |
| 숨겨야 할 정보가 브라우저로 내려가지 않는가 | 내려가지 않는다. 판정의 전체 구조는 API 내부 타입이다 |
| 게임 엔진을 LLM 없이 테스트할 수 있는가 | 할 수 있다. A6은 어떤 모듈에도 의존하지 않는다 |
| 턴이 절반만 반영되는 경우가 없는가 | 없다. 판정과 상태는 한 번에 저장되고, 서술은 그 뒤에 붙는다 |
| 네 문서의 용어와 메서드 이름이 서로 일치하는가 | 일치한다 |

## 스토리 수정 제안

| 대상 | 현재 문장 | 제안 | 이유 |
|---|---|---|---|
| US-5 기준 5 | GM 호출이 실패하면 상태는 행동을 보내기 전과 같고 같은 행동을 다시 보낼 수 있다 | 판정 단계에서 실패하면 상태는 행동을 보내기 전과 같고 같은 행동을 다시 보낼 수 있다. 서술 단계에서 실패하면 판정과 굴림 결과는 확정된 채로 남고, 플레이어는 서술만 다시 받는다 | 3부 "확정 시점에 대한 결정". 주사위 결과를 본 뒤 다시 굴리는 것을 막는다 |

이 수정은 설계 승인 뒤 stories.md에 반영했다. US-5의 기준 5를 판정 단계의 실패로 좁히고, 서술 단계의 실패를 기준 6으로 추가했다.

## 이후 단계로 넘긴 결정

| 항목 | 결정 단계 |
|---|---|
| 상태 변경 연산의 정확한 목록과 검증 규칙 | Functional Design |
| `GameState`, `Ruling`, 시나리오 파일의 세부 필드 | Functional Design |
| SRD 발췌 범위와 전투 규칙 (O-2) | Functional Design |
| 콘텐츠가 바뀐 뒤 진행 중이던 세션의 처리 | Functional Design |
| API 키의 보관 방식 (O-1) | NFR Requirements |
| 데이터베이스 종류, 소셜 로그인 제공자, 로그인 상태의 형태 | NFR Requirements |
| 구조화된 출력을 받는 구체적 방식, 변하지 않는 입력의 재사용 방식 | NFR Requirements / NFR Design |
| 지시문과 플레이어 입력을 분리하는 구체적 방식 (NFR-5.4) | NFR Design |
