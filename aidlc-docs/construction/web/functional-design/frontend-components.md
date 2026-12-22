# U3 `web` 화면 구성 요소 (Frontend Components)

화면의 구성 요소, 각각이 받는 것과 가지는 상태, 상호작용, 폼 검증, 부르는 API를 적는다.
이름은 설계의 이름이다. 파일의 나눔과 상태를 두는 도구는 NFR 단계와 코드 생성 단계에서 정한다.

application-design의 W1 ~ W7을 따르고, 기능 설계에서 생긴 것은 뒤에 글자를 붙였다(W4l, W4s, W5h).

---

## 1. 계층

```text
App
├── Landing (W1)                       /  ,  /login
│   ├── ExampleDialogue
│   └── HowItWasBuilt
└── AuthGate (W2)                      로그인이 필요한 화면 전부
    ├── TopNav
    ├── Home (W5h)                     /home
    │   ├── TodoList
    │   ├── AdventureCard
    │   ├── CharacterCard
    │   └── KeyCard
    ├── CharacterList (W4l)            /characters
    ├── CharacterCreator (W4)          /characters/new
    │   ├── StepClass
    │   ├── StepBackground
    │   ├── StepAbilities
    │   ├── StepSkillsSpells
    │   │   └── SpellPicker
    │   └── StepConfirm
    ├── CharacterSheetPage (W4s)       /characters/:id
    │   ├── StatusPanel (W6c)
    │   └── SpellChoiceDialog
    ├── Adventures (W5)                /adventures
    │   ├── SessionRow
    │   ├── NewAdventure
    │   ├── StartingScreen
    │   └── DeleteSessionDialog
    ├── PlayScreen (W6)                /play/:sessionId
    │   ├── ChatLog (W6a)
    │   │   ├── PlayerMessage
    │   │   ├── RollCard (W6d)
    │   │   ├── ChangeLines
    │   │   ├── GmNarration
    │   │   ├── NoteLine
    │   │   ├── StageIndicator
    │   │   └── TurnFailure
    │   ├── SpellChoiceBanner
    │   ├── Suggestions
    │   ├── ActionInput (W6b)
    │   ├── EndingBar
    │   ├── StatusPanel (W6c)
    │   │   └── RollCard (W6d)
    │   └── SpellChoiceDialog
    └── KeySettings (W3)               /settings/key

ApiClient (W7)                         화면이 아니다. 모든 화면이 쓴다
```

**글로 풀어 쓴 것**: 시작 화면만 로그인 없이 열린다. 나머지 화면은 로그인 상태 관리(AuthGate) 아래에 있고 위쪽 메뉴를 함께 쓴다. 플레이 화면은 대화 기록, 입력창, 상태 패널로 이루어지고, 굴림 카드는 대화 기록과 패널 두 곳에서 쓰인다. 상태 패널은 캐릭터 시트 화면에서도 쓰인다. 주문 고르기 창은 캐릭터 시트와 플레이 화면이 함께 쓴다.

---

## 2. 구성 요소

### W1. Landing

| | |
|---|---|
| 받는 것 | `error: boolean` (`/login?error=1`이면 참) |
| 상태 | `AuthState` (홈으로 넘길지 보려고) |
| 상호작용 | 로그인 버튼 → `/api/auth/kakao/start` (링크) |
| API | `GET /me` |
| 규칙 | W-NAV-1, W-NAV-4, W-NAV-5, W-TEXT-2, W-TEXT-3 |

하위: `ExampleDialogue`(고정된 예시 대화 네 토막), `HowItWasBuilt`(AI-DLC, 구조 그림, 저장소 링크). 둘 다 받는 것도 상태도 없다.

### W2. AuthGate, TopNav

| | AuthGate | TopNav |
|---|---|---|
| 받는 것 | 감싸는 화면 | `me: Me`, `compact: boolean` (플레이 화면에서 참) |
| 상태 | `AuthState` | 좁은 화면에서 메뉴가 열렸는가 |
| 상호작용 | `signed_out`이면 시작 화면으로 | 홈, 캐릭터, 모험, API 키, 로그아웃 |
| API | `GET /me` | `POST /auth/logout` |
| 규칙 | W-NAV-2, W-NAV-3 | W-NAV-5 |

AuthGate는 `me`를 아래 화면에 내려 준다. 어느 화면이든 `unauthenticated`를 받으면 AuthGate에 알리고, AuthGate가 시작 화면으로 보낸다.

### W5h. Home

| | |
|---|---|
| 상태 | `Loaded<CharacterSummary[]>`, `Loaded<SessionSummary[]>`, `Loaded<CredentialStatus>` (따로 불러오고 따로 실패한다) |
| 상호작용 | 할 일과 카드를 누르면 그 화면으로 |
| API | `GET /characters`, `GET /sessions`, `GET /credential` |
| 규칙 | W-NAV-7 |

- `TodoList`: 받는 것은 `credential`, 캐릭터 수, 모험 수. 보여 줄 할 일을 정한다 (business-logic-model.md 2.3절).
- `AdventureCard`: 진행 중인 세션을 셋까지. `CharacterCard`: 캐릭터를 셋까지. `KeyCard`: 키의 상태.
- 세 목록 가운데 하나라도 불러오는 중이면 `TodoList`는 그리지 않는다. 없는 것을 있는 것처럼 보이지 않게 하려는 것이다.

### W4l. CharacterList

| | |
|---|---|
| 상태 | `Loaded<CharacterSummary[]>` |
| 상호작용 | 행 → 시트, "새 캐릭터" → 만들기, 모험 중 표시 → 그 플레이 화면 |
| API | `GET /characters` |

### W4. CharacterCreator

| | |
|---|---|
| 상태 | `Loaded<CharacterOptions>`, `CharacterDraft` |
| 상호작용 | "다음", "이전", 단계 표시를 눌러 끝낸 단계로 이동, 5단계의 "만들기" |
| API | `GET /character-options`, `POST /characters` |
| 규칙 | W-CHR-1 ~ W-CHR-9 |

단계 구성 요소는 모두 `options`, `draft`, 그리고 초안을 바꾸는 함수를 받는다. 자기 상태는 가지지 않는다.

| 구성 요소 | 입력 | 화면에서 미리 거르는 것 |
|---|---|---|
| `StepClass` | 클래스 카드 가운데 하나 | 없음 |
| `StepBackground` | 배경 카드 가운데 하나 | 없음 |
| `StepAbilities` | 능력치마다 표준 배열의 수 하나, 배경의 상승 | 이미 쓴 수는 다른 능력치에서 고를 수 없다. 상승은 배경이 허용한 능력치에만 줄 수 있고 합이 3이다 |
| `StepSkillsSpells` | 클래스 기술, 전문화, 주문 | 배경이 준 기술은 고른 것으로 표시되고 바꿀 수 없다. 정해진 수를 채우면 나머지는 고를 수 없다. 전문화는 숙련된 기술에서만 고른다 |
| `StepConfirm` | 이름 | 비어 있으면 "만들기"가 눌리지 않는다 |

- `SpellPicker`: 받는 것은 후보(`{ id, name, level, description }[]`), 레벨별로 고를 수, 고른 것. 상태는 검색어 하나. 이름으로 거르고 레벨별로 묶어 보여 준다. 만들 때와 `SpellChoiceDialog`에서 함께 쓴다.
- 능력치의 배치 방식: 능력치마다 고르는 칸 하나. 끌어 놓기는 쓰지 않는다. 좁은 화면과 키보드에서 같은 방식으로 쓸 수 있다.
- API의 길이 제한(이름 등)은 화면이 알지 못한다. 넘으면 `invalid_input`으로 돌아오고 W-CHR-6대로 보여 준다.

### W4s. CharacterSheetPage

| | |
|---|---|
| 상태 | `Loaded<CharacterDetail>`, `SpellPickState \| null` |
| 상호작용 | 주문 고르기 카드 → `SpellChoiceDialog`, 모험 중이면 그 모험으로 가는 링크 |
| API | `GET /characters/:id`, `POST /characters/:id/spells` |
| 규칙 | W-STATE-4, W-CHR-9 |

`CharacterDetail`의 `sheet`, `derived`, `items`를 `StatusPanel`에 넘긴다 (`mode: "sheet"`).

### W5. Adventures

| | |
|---|---|
| 상태 | `Loaded<SessionSummary[]>`, `Loaded<ScenarioSummary[]>`, `Loaded<CharacterSummary[]>`, `Loaded<CredentialStatus>`, `NewAdventureDraft`, `DeleteConfirm \| null` |
| 상호작용 | 이어 하기, 다시 읽기, 지우기, 시나리오와 캐릭터 고르기, 시작 |
| API | `GET /sessions`, `GET /scenarios`, `GET /characters`, `GET /credential`, `POST /sessions`, `DELETE /sessions/:id` |
| 규칙 | W-ADV-1 ~ W-ADV-7 |

- `SessionRow`: 받는 것은 `SessionSummary`. 진행 중이면 "이어 하기"와 "지우기", 끝났으면 결말의 이름, "다시 읽기", "지우기".
- `NewAdventure`: 시나리오 카드(이름, 소개, 예상 시간)와 캐릭터 고르기. 시나리오가 하나뿐이면 골라 둔다. 시작 버튼이 눌리지 않는 까닭을 버튼 아래에 보여 준다 (W-ADV-3).
- `StartingScreen`: `starting`이 참인 동안 화면 전체를 덮는다. 상호작용이 없다.
- `DeleteSessionDialog`: 받는 것은 `DeleteConfirm`. "지우기"와 "그만두기". 문구는 세션의 `status`에 따라 다르다 (W-ADV-6).
- 시작에 성공하면 응답(`SessionDetail`)을 플레이 화면에 넘기며 이동한다.

### W3. KeySettings

| | |
|---|---|
| 상태 | `KeyFormState` |
| 상호작용 | 등록, 바꾸기, 지우기(확인 한 번), "모험으로 돌아가기"(`from`이 있을 때) |
| API | `GET /credential`, `PUT /credential`, `DELETE /credential` |
| 규칙 | W-KEY-1 ~ W-KEY-7, W-NAV-6 |

**폼 검증**: 값이 비어 있으면 "등록"이 눌리지 않는다. 키의 모양은 화면이 검사하지 않는다. 서버가 실제로 확인한다.

### W6. PlayScreen

| | |
|---|---|
| 받는 것 | `sessionId`, 모험 화면에서 넘어온 `SessionDetail`(있으면) |
| 상태 | `Loaded<PlayState>` |
| 하는 일 | 세션을 불러와 `PlayState`를 만든다. 턴 이벤트를 받아 `PlayState`를 바꾼다. 하위 구성 요소는 `PlayState`의 조각을 받아 그리기만 한다 |
| API | `GET /sessions/:id`, `POST /sessions/:id/turns`, `POST /sessions/:id/turns/:turnId/narration`, `POST /sessions/:id/spells` |
| 규칙 | W-PLAY-1, W-PLAY-5, W-PLAY-10, W-BOUND-5, W-FAIL-7, W-RESUME-2 |

**상태를 바꾸는 곳은 하나다.** 이벤트 하나와 지금의 `PlayState`를 받아 다음 `PlayState`를 내는 순수한 함수로 둔다. 시간(연출의 길이)과 통신은 그 밖에 둔다. 이렇게 두면 business-rules.md의 규칙 대부분을 화면을 띄우지 않고 테스트할 수 있다.

| 들어오는 것 | 어디서 | 바꾸는 것 |
|---|---|---|
| 세션을 받음 | `GET /sessions/:id`, 주문 고르기의 응답 | `PlayState` 전체를 새로 만든다 |
| 보내기, 다시 보내기, 고쳐 쓰기 | `ActionInput`, `TurnFailure` | `entries`, `phase`, `draft` |
| 스트림 전의 거절 | W7 | `entries`, `draft`, `inputNotice` |
| `TurnEvent` | W7 | business-logic-model.md 4.2절의 표 |
| 연출 하나가 끝남, 건너뛰기 | `RollCard`의 시계, 누름 | `RollCard.display`, `reveal` |
| 스트림이 끝남 (완료도 실패도 없이) | W7 | 세션을 다시 받는다 |

좁은 화면의 배치(패널을 어떻게 여닫는가)는 NFR Design에서 정한다. 여기서 정하는 것은 넓은 화면에서 대화 기록과 패널이 나란히 있다는 것, 좁은 화면에서 패널이 대화 기록과 입력창을 가리지 않는다는 것이다 (US-11 기준 6).

#### W6a. ChatLog

| | |
|---|---|
| 받는 것 | `entries`, `phase`, 다시 보내기·고쳐 쓰기·서술 이어 받기·연출 건너뛰기를 알리는 함수 |
| 상태 | 맨 아래에 붙어 있는가, "새 내용" 단추를 보여 주는가 (W-PLAY-9) |

| 하위 | 그리는 것 | 규칙 |
|---|---|---|
| `PlayerMessage` | 플레이어의 글. `sending`이면 흐리게, `failed`면 "보내지 못함" | W-PLAY-7 |
| `RollCard` | 굴림 하나 (아래) | W-ROLL-* |
| `ChangeLines` | 변화 줄의 목록 | W-CHANGE-3 |
| `GmNarration` | GM의 서술. `streaming`이면 끝에 커서, `interrupted`면 "서술이 끊겼습니다" | W-PLAY-6, W-PLAY-7 |
| `NoteLine` | 턴이 아닌 일의 한 줄 (주문 고르기) | |
| `StageIndicator` | 지금 단계의 글. `phase`에서 정한다 | W-PLAY-4 |
| `TurnFailure` | 까닭과 단추. `phase`가 `failed`, `interrupted`, `needs_key`일 때 | W-FAIL-2, W-FAIL-5, W-FAIL-6 |

`opening`과 `gm`은 같은 구성 요소(`GmNarration`)로 그린다.

#### W6d. RollCard

| | |
|---|---|
| 받는 것 | `roll: PublicRoll`, `display`, `size: "chat" \| "panel"`, 연출이 끝났음을 알리는 함수 |
| 상태 | 없다. 구르는 그림은 `display`가 `rolling`인 동안 보인다 |
| 상호작용 | `rolling`일 때 누르면 건너뛴다 (W-ROLL-6) |

| `roll.kind` | 보여 주는 것 |
|---|---|
| `test`, 캐릭터 | 라벨, 주사위 눈(`mode`가 `normal`이 아니면 둘, `kept` 표시), 수정치(부호와 함께), 합계, 성패 |
| `test`, NPC | `actorName`, 라벨, 주사위 눈, 성패 |
| `amount` | "피해" 또는 "회복", 주사위 눈, 수정치, 합계, `critical`이면 "치명타" |

패널에서는 `display`가 언제나 `shown`이다. 연출은 대화 기록에서만 한다.

#### W6b. ActionInput

| | |
|---|---|
| 받는 것 | `draft`, `enabled`, 막힌 까닭, `inputNotice`, 글을 바꾸고 보내는 함수 |
| 상태 | 글자를 조합하는 중인가 (W-PLAY-3) |
| 상호작용 | Enter 보내기, Shift+Enter 줄바꿈, 보내기 단추 |

**폼 검증** (W-PLAY-2): 다듬은 글이 비어 있거나 500자를 넘으면 보내기가 눌리지 않는다. 글자 수는 "123 / 500"으로 보이고 넘으면 강조된다. 500자를 넘는 입력을 잘라 내지는 않는다. 붙여 넣은 글을 조용히 자르지 않으려는 것이다.

#### W6c. StatusPanel

| | |
|---|---|
| 받는 것 | `mode: "play" \| "sheet"`, `character`, `derived`, `inventory`, (`play`일 때) `location`, `npcs`, `progress`, `latestRolls`, `highlights` |
| 상태 | 구역마다 접혔는가 |
| 상호작용 | 구역의 제목을 눌러 접고 편다. 값을 바꾸는 것은 없다 (W-STATE-1) |

| 구역 | 내용 | 출처 |
|---|---|---|
| 맨 위 (늘 펼침) | 이름, 클래스와 레벨, HP(지금 / 최대와 막대), 방어도 | `character`, `derived.armorClass` |
| 최근 굴림 (늘 펼침, `play`만) | 가장 최근 턴의 굴림 카드 | `latestRolls` |
| 능력치와 기술 | 능력치 여섯의 값과 수정치, 숙련 보너스, 내성 숙련, 숙련된 기술(전문화 표시) | `character.abilities`, `derived.abilityModifiers` |
| 자원과 주문 | 자원의 이름과 지금 / 최대, 언제 회복되는가. 아는 주문(레벨별), 주문 내성 난이도 | `character.resources`, `character.spells`, `derived.spellSaveDc` |
| 소지품 | 이름, 수량, 종류 | `inventory` |
| 장소와 NPC (`play`만) | 지금 있는 곳, 만난 NPC와 태도 | `location`, `npcs` |
| 진행 (`play`만) | 보이는 표지의 이름과 값 | `progress` |

- 주문 내성 난이도(`spellSaveDc`)는 캐릭터 자신의 수치라 서버가 준다. 판정의 난이도와는 다른 것이고 W-BOUND-4에 걸리지 않는다.
- 기술의 수정치는 서버가 주지 않는다. 화면은 숙련된 기술의 이름만 보여 주고 수치를 계산하지 않는다 (W-BOUND-1).
- 비어 있는 구역(주문이 없는 클래스의 주문, 만난 NPC가 없을 때)은 제목 없이 숨긴다.

#### 그 밖의 플레이 화면 구성 요소

| 구성 요소 | 받는 것 | 보이는 때 | 상호작용 |
|---|---|---|---|
| `Suggestions` | 고정 문구 | `showSuggestions`가 참 | 누르면 `draft`에 채운다. 마지막 것은 안내라 누를 수 없다 |
| `SpellChoiceBanner` | 누를 수 있는가 | `spellChoiceAvailable`이 참 | 누르면 세션을 다시 받아 `SpellChoiceDialog`를 연다 |
| `SpellChoiceDialog` | `SpellPickState` | 열었을 때 | `SpellPicker`로 고르고 보낸다. 닫을 수 있다 |
| `EndingBar` | `summary.endingTitle`, `characterId` | `phase`가 `ended` | "캐릭터 보기", "새 모험 시작" |

### W7. ApiClient

화면이 아니다. 통신을 한곳에 모은다 (W-BOUND-3).

| 함수 | 부르는 것 | 돌려주는 것 |
|---|---|---|
| `getMe` | `GET /me` | `Me` |
| `logout` | `POST /auth/logout` | 없음 |
| `getCharacterOptions` | `GET /character-options` | `CharacterOptions` |
| `listCharacters`, `getCharacter`, `createCharacter`, `chooseCharacterSpells` | `/characters…` | `CharacterSummary[]`, `CharacterDetail` |
| `listScenarios` | `GET /scenarios` | `ScenarioSummary[]` |
| `listSessions`, `getSession`, `startSession`, `deleteSession`, `chooseSessionSpells` | `/sessions…` | `SessionSummary[]`, `SessionDetail`, 없음 |
| `getCredential`, `registerCredential`, `deleteCredential` | `/credential` | `CredentialStatus` |
| `submitAction(sessionId, text)` | `POST /sessions/:id/turns` | 턴 스트림 |
| `resumeNarration(sessionId, turnId)` | `POST …/turns/:turnId/narration` | 턴 스트림 |

- 보통의 함수는 성공하면 값을 주고, 실패하면 `UiError`를 준다. 화면이 응답의 상태 코드를 직접 보지 않는다.
- **턴 스트림**은 세 가지를 알린다: 스트림 전에 거절됨(`UiError`), 이벤트 하나(`TurnEvent`), 스트림이 끝남. 이벤트의 모양이 `TurnEvent`가 아니면 버리고 스트림이 끊긴 것으로 다룬다. `: ping` 줄은 화면에 올리지 않는다.
- 요청은 같은 출처의 `/api`로 보낸다. 쿠키는 브라우저가 붙인다. 화면이 쿠키를 읽거나 쓰지 않는다.
- 스트림을 어떤 수단으로 읽는가, 끊겼을 때 몇 번 어떻게 다시 받는가는 NFR 단계에서 정한다.

---

## 3. 상호작용 흐름

### 3.1 처음 온 사람이 첫 턴을 보내기까지

1. 시작 화면에서 로그인 → 카카오 → `/` → 홈.
2. 홈의 할 일 "Claude API 키를 등록해 주세요" → 키 설정에서 등록 → 홈.
3. 할 일 "첫 캐릭터를 만들어 보세요" → 다섯 단계 → 시트 → 위쪽 메뉴의 모험.
4. 모험 화면에서 시나리오와 캐릭터를 고르고 시작 → 기다리는 화면 → 플레이 화면.
5. 첫 장면의 서술을 읽고, 제안 예시를 눌러 고치거나 직접 적어 보낸다.

### 3.2 굴림이 있는 한 턴

1. 글을 보낸다 → "보내는 중" → `turn_started` → "GM이 판정하고 있습니다".
2. `roll`이 둘 온다(명중, 피해) → 첫 주사위가 1.5초 구르고 멈춘다 → 둘째가 1초 구르고 멈춘다.
3. 그 사이에 온 `state_updated`, `stage: narrating`, `narration_delta`는 붙잡혀 있다.
4. 연출이 끝나면 변화 줄(예: "HP 11 → 7")과 패널의 강조가 나타나고, 모아 둔 서술이 이어 붙고, 그 뒤로는 도착하는 대로 붙는다.
5. `turn_completed` → 입력창이 열린다.

NPC의 HP는 화면에 오지 않으므로 변화 줄에 적의 피해는 나오지 않는다. 적이 어떻게 됐는지는 서술이 전한다.

### 3.3 서술이 끊긴 모험을 이어 여는 경우

1. 모험 화면에서 "이어 하기" → 세션을 받는다. `pendingTurnId`가 있다.
2. 대화 기록이 그려진다. 마지막 턴은 굴림 카드와 끊긴 서술이 보인다. 패널은 그 턴의 결과가 반영된 상태다.
3. 화면이 서술 다시 받기를 한 번 부른다 → "서술을 이어 받고 있습니다" → 끊겼던 글이 지워지고 새 서술이 흐른다.
4. `turn_completed` → 입력창이 열린다. 실패하면 "서술 이어 받기" 단추가 남는다.

### 3.4 키가 거절된 턴

1. 글을 보낸다 → `turn_failed` (`key_invalid`, `fix_key`). 판정 단계였다.
2. 글이 "보내지 못함"으로 남고 "API 키가 거절됐습니다…"와 "API 키 설정으로"가 보인다.
3. 키 설정(`from=/play/…`)에서 키를 바꾼다 → "모험으로 돌아가기".
4. 플레이 화면이 세션을 다시 받는다. `pendingTurnId`가 없으므로 판정 단계의 실패였다. 다만 새로 받은 화면은 실패했던 글을 모른다.

**4번의 처리**: 키 설정으로 갈 때 실패한 글을 주소나 저장소에 싣지 않는다. 돌아오면 그 글은 사라져 있고 입력창이 비어 있다. 글을 잃지 않게 하려면 키 설정을 플레이 화면 위의 창으로 열어야 하는데, 키 화면의 네 가지 안내(W-KEY-1)를 창에 넣기에는 많다. 그래서 키 설정으로 가는 링크 옆에 "보낸 글을 복사해 두세요"와 복사 단추를 둔다. 서술 단계의 실패는 서버에 남아 있으므로 돌아오면 3.3절과 같되 자동으로 부르지 않고 단추를 보여 준다 (W-FAIL-5, W-RESUME-3).

---

## 4. 구성 요소와 스토리

| 스토리 | 구성 요소 |
|---|---|
| US-1 | Landing, AuthGate, TopNav |
| US-2 | KeySettings, KeyCard, TurnFailure(키 문구) |
| US-3 | CharacterCreator와 단계들, SpellPicker, CharacterSheetPage |
| US-4 | Adventures, NewAdventure, StartingScreen, PlayScreen, GmNarration, ActionInput |
| US-5 ~ US-7, US-9, US-10, US-12 | ChatLog, PlayerMessage, GmNarration, TurnFailure |
| US-8 | RollCard |
| US-11 | StatusPanel, RollCard, ChangeLines |
| US-13 | RollCard, ChangeLines, StatusPanel(HP) |
| US-14 | Adventures, SessionRow, PlayScreen(이어 열기와 재개) |
| US-15 | EndingBar, SessionRow, DeleteSessionDialog |
