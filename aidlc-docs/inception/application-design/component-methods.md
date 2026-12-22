# 컴포넌트 메서드 (Component Methods)

컴포넌트마다 주요 메서드의 이름, 목적, 입력과 출력의 형태를 적는다.
표기는 TypeScript 형식을 빌린 것이며, 필드의 세부와 업무 규칙은 단위별 Functional Design에서 정한다.

---

## 1. 핵심 데이터 형태

### 1.1 공유 타입 (`shared`, 웹으로 내려가도 되는 것)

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

### 1.2 API 내부 타입 (웹으로 내려가지 않는 것)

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

## 2. 웹 클라이언트

### W7. ApiClient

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

### W6. PlayScreen

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `handleTurnEvent(event)` | 턴 이벤트를 종류에 따라 대화 기록, 주사위 결과, 상태 패널에 반영 | `TurnEvent` | `void` |
| `submitAction(text)` | 입력을 보내고 처리 중에는 입력을 막는다 | `string` | `void` |

나머지 화면 컴포넌트(W1~W5)는 ApiClient의 메서드를 호출해 결과를 그리는 것이 전부이므로 따로 적지 않는다.

---

## 3. API 서버

### A1. AuthModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `beginSocialLogin()` | 소셜 로그인 제공자로 보낸다 | 없음 | 이동할 주소 |
| `completeSocialLogin(callback)` | 제공자의 응답을 확인하고 사용자를 찾거나 만든 뒤 로그인 상태를 발급 | 제공자 응답 | 로그인 상태 |
| `getCurrentUser(request)` | 요청에서 현재 사용자를 식별 | 요청 | `User \| null` |
| `logout(request)` | 로그인 상태 폐기 | 요청 | `void` |
| `assertOwner(user, resource)` | 자원의 소유자가 아니면 거부 | `User`, 소유자 정보를 가진 자원 | `void` 또는 거부 |

### A2. CredentialModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `getKeyStatus(user)` | 키 등록 여부와 가려진 형태 | `User` | `KeyStatus` |
| `saveKey(user, key)` | 키의 유효성을 확인한 뒤 등록 | `User`, `string` | `KeyStatus` 또는 유효하지 않음 |
| `deleteKey(user)` | 키 삭제 | `User` | `void` |
| `resolveKey(user)` | 턴 처리에 쓸 키를 결정 | `User` | `LlmCredential` 또는 키 없음 |

`LlmCredential`은 문자열로 출력하거나 기록할 때 값이 드러나지 않는 형태로 다룬다.

### A3. CharacterModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `getRules()` | 캐릭터 생성 규칙과 능력치 설명 | 없음 | `CharacterRules` |
| `create(user, input)` | 입력을 검증하고 파생 수치를 계산해 저장 | `User`, `CharacterInput` | `Character` 또는 검증 오류 목록 |
| `list(user)` | 내 캐릭터 목록 | `User` | `Character[]` |
| `get(user, id)` | 캐릭터 조회. 소유자만 가능 | `User`, `string` | `Character` |

### A4. SessionModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `start(user, characterId, scenarioId)` | 시작 상태를 만들고 첫 장면을 서술 | `User`, `string`, `string` | `TurnEvent`의 스트림 |
| `list(user)` | 내 세션 목록(진행 중, 완료) | `User` | `SessionSummary[]` |
| `getView(user, sessionId)` | 대화 기록, 플레이어에게 보이는 상태, 마무리되지 않은 턴 여부 | `User`, `string` | `SessionView` |
| `processTurn(user, sessionId, text)` | 한 턴의 처리 흐름을 조율 | `User`, `string`, `string` | `TurnEvent`의 스트림 |
| `resumeNarration(user, sessionId, turnId)` | 판정은 끝났으나 서술이 끊긴 턴의 서술을 다시 생성 | `User`, `string`, `string` | `TurnEvent`의 스트림 |

이의 제기는 별도 메서드가 아니다. 플레이어의 반론도 `processTurn`으로 들어오며, 판정자가 앞선 판정을 재검토하는 입력인지 판단한다.

### A5. GmModule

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

### A6. EngineModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `DiceRoller.roll(spec)` | 주사위를 굴린다 | 주사위 명세 | 주사위 눈 |
| `OperationValidator.validate(state, operations)` | 연산이 현재 상태에서 유효한지 검사 | `GameState`, `StateOperation[]` | 통과 또는 위반 목록 |
| `StateReducer.apply(state, operations)` | 연산을 적용한 새 상태를 만든다 | `GameState`, `StateOperation[]` | `GameState` |
| `RulingResolver.resolve(state, ruling)` | 판정을 검증하고, 주사위 판정이 있으면 굴려 적용할 연산을 고른 뒤 적용 | `GameState`, `Ruling` | `ResolvedRuling` 또는 위반 목록 |
| `deriveCharacter(rules, input)` | 능력치에서 파생 수치를 계산 | `CharacterRules`, `CharacterInput` | `CharacterSheet` |
| `toPlayerVisible(state)` | 플레이어에게 숨길 부분을 뺀다 | `GameState` | `PlayerVisibleState` |

게임 엔진의 메서드는 모두 같은 입력에 같은 출력을 낸다. 단, 주사위만 예외이며 테스트에서는 주사위를 고정 값으로 바꿔 끼울 수 있어야 한다.

### A7. ContentModule

| 메서드 | 목적 | 입력 | 출력 |
|---|---|---|---|
| `getRuleText()` | AI가 읽을 룰 발췌본 본문 | 없음 | `string` |
| `getCharacterRules()` | 캐릭터 생성 규칙 | 없음 | `CharacterRules` |
| `listScenarios()` | 시나리오 목록(숨겨진 내용 제외) | 없음 | `ScenarioSummary[]` |
| `getScenario(id)` | 시나리오 전체(숨겨진 내용 포함) | `string` | `Scenario` |
| `getBundle(scenarioId)` | 한 세션에 필요한 룰과 시나리오 묶음, 판 식별자 포함 | `string` | `ContentBundle` |

### A8. Persistence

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
