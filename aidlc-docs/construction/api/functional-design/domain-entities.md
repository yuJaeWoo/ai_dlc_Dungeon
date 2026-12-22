# U2 `api` 도메인 엔티티 (Domain Entities)

U2가 다루는 데이터의 모양이다. 저장하는 것, 콘텐츠 파일, GM과 주고받는 것, API로 오가는 것 순으로 적는다.
표기는 TypeScript 형식을 빌렸다. 데이터베이스의 종류와 테이블의 세부는 NFR 단계에서 정한다.

**결정의 근거**: `aidlc-docs/construction/plans/api-functional-design-plan.md`의 Q1~Q19와 추가 질문 FQ1~FQ7.

---

## 1. 전체 그림

```text
User ──< Character ──< Session ──< Turn
                          │
                          └──> ContentVersion (룰 + 시나리오 한 묶음)
```

| 엔티티 | 한 줄 설명 |
|---|---|
| User | 소셜 로그인으로 만들어진 계정 |
| Character | 플레이어가 만든 캐릭터. 모험이 끝날 때마다 레벨과 소지품이 갱신된다 |
| ContentVersion | 어느 시점의 룰과 시나리오 한 묶음. 세션은 시작할 때의 묶음으로 끝까지 진행한다 |
| Session | 한 번의 모험. 게임 상태와 열린 장면을 가진다 |
| Turn | 플레이어의 행동 하나와 그 판정, 굴림, 서술 |

API 키의 보관 형태는 NFR Requirements에서 정한다(미결 사항 O-1). 여기서는 "사용자마다 키가 있거나 없다"까지만 전제한다.

---

## 2. 저장하는 것

### 2.1 User

```ts
type User = {
  id: string;
  provider: string;          // 소셜 로그인 제공자
  providerUserId: string;    // 제공자가 준 식별자. (provider, providerUserId)는 유일하다
  displayName: string;       // 제공자가 준 표시 이름
  createdAt: string;
};
```

구현 순서의 1, 2단계(판정 루프, 캐릭터)에서는 고정된 개발용 사용자 하나만 있다. 3단계에서 로그인이 붙는다.

### 2.2 Character

```ts
type Character = {
  id: string;
  ownerId: string;                 // User.id
  sheet: CharacterSheet;           // shared의 타입. 모험 밖에서는 HP와 자원이 언제나 가득 차 있다
  items: CarriedItem[];            // 모험에 가지고 들어갈 소지품
  adventuresCompleted: number;     // 결말에 이른 모험의 수
  createdAt: string;
  updatedAt: string;
};

type CarriedItem = { item: ItemSpec; quantity: number };   // 엔진의 StartingItem과 같은 모양
```

- 캐릭터를 만들 때 `sheet`와 `items`는 엔진의 `deriveCharacter`가 낸 값이다.
- 모험이 결말에 이르면 `sheet`와 `items`가 그 모험의 마지막 상태로 바뀐다(4.6절, CARRY 규칙).
- 캐릭터를 지우는 기능은 없다(Q18=B).

### 2.3 ContentVersion

```ts
type ContentVersion = {
  id: string;                  // 내용에서 계산한 식별자. 내용이 같으면 식별자도 같다
  scenarioId: string;
  ruleText: string;            // GM이 읽는 룰 문서
  rulesData: unknown;          // 룰 데이터 (3.2절). 읽을 때 엔진의 parseCharacterRules로 검사한다
  scenario: unknown;           // 시나리오 파일 (3.3절). 읽을 때 형식을 검사한다
  createdAt: string;
};
```

- 서버가 시작할 때 저장소의 콘텐츠 파일로 묶음을 만들고, 같은 식별자가 없으면 저장한다.
- 한번 저장된 묶음은 고치지 않는다. 세션이 가리키고 있기 때문이다.
- GM의 지시문은 콘텐츠가 아니라 코드다. 묶음에 들어가지 않으며, 지시문을 고치면 진행 중인 세션에도 곧바로 적용된다.

### 2.4 Session

```ts
type Session = {
  id: string;
  ownerId: string;
  characterId: string;
  contentVersionId: string;
  status: "active" | "completed";
  endingId: string | null;         // 완료됐을 때의 결말
  state: GameState;                // 엔진의 타입. 마지막으로 확정된 턴까지의 상태
  revealedSceneIds: string[];      // 열린 장면. 열린 순서대로 쌓이고 줄어들지 않는다
  opening: string;                 // 첫 장면의 서술
  turnCount: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};
```

- 캐릭터 하나는 `active` 세션을 하나만 가진다(FQ7=A).
- `state.character`는 세션을 시작할 때 `Character.sheet`를 복사한 것이다. 모험 중의 변화는 여기에만 쌓이고, 결말에 이르렀을 때 한 번 `Character`로 옮겨진다.
- `revealedSceneIds`는 엔진의 상태가 아니라 API가 관리하는 값이다. 엔진은 장면을 모른다(FQ4=A).

### 2.5 Turn

```ts
type Turn = {
  id: string;
  sessionId: string;
  seq: number;                         // 세션 안의 순번. 1부터
  playerText: string;
  attempts: RulingAttempt[];           // 판정자가 낸 것 전부. 거부된 것도 남긴다
  resolved: ResolvedRuling;            // 엔진의 타입. 근거, 굴림(난이도 포함), 적용된 연산
  narrationHint: string;               // 판정자가 서술자에게 남긴 이야기 속 이유
  revealedSceneIds: string[];          // 이 턴으로 새로 열린 장면
  narration: string | null;            // 서술이 끝나기 전에는 null
  status: "resolved" | "narrated";
  createdAt: string;
  narratedAt: string | null;
};

type RulingAttempt = {
  ruling: unknown;                     // 판정자가 낸 그대로
  violations: Violation[];             // 통과했으면 빈 배열
};
```

- `status`가 `resolved`인 턴은 "판정과 상태는 확정됐고 서술이 아직 없다"는 뜻이다. 세션마다 많아야 하나다.
- 턴 기록에는 `nextState`를 두 번 저장하지 않는다. 턴마다의 상태는 `resolved.nextState`에 들어 있고, 세션의 `state`는 마지막 턴의 그것과 같다.
- 이의 제기는 `resolved.ruling.revisesTurnId`로 앞선 턴을 가리킨다. 원래 판정, 플레이어의 근거(`playerText`), 재검토 결과가 모두 턴 기록에 남는다(US-9 기준 5).

### 2.6 개수의 상한

| 대상 | 상한 | 넘으면 |
|---|---|---|
| 사용자 한 명의 캐릭터 | 10 | 새로 만들 수 없다는 안내 |
| 캐릭터 하나의 진행 중인 세션 | 1 | "이 캐릭터는 이미 모험 중이다" |
| 사용자 한 명의 세션 (완료 포함) | 50 | 지난 세션을 지우라는 안내 |

---

## 3. 콘텐츠 파일

저장소의 `content/` 아래에 둔다. 파일의 문법(YAML, JSON 등)은 NFR 단계에서 정한다.

```text
content/
├── rules/
│   ├── rule-text.md        GM이 읽는 룰 문서
│   └── rules-data          엔진과 캐릭터 만들기 화면이 쓰는 데이터
└── scenarios/
    └── abandoned-mill      샘플 시나리오
```

### 3.1 룰 문서 (`rule-text.md`)

사람이 읽는 글이며 통째로 GM의 입력에 들어간다. 장의 구성과 넣고 빼는 것은 business-logic-model.md 2장에 있다. 맨 앞에 SRD 5.2의 출처 표기 문구를 둔다.

### 3.2 룰 데이터

엔진의 `CharacterRules`(U1)에 화면용 설명을 더한 것이다. U1의 타입에서 바뀌는 부분은 7장에 따로 적었다.

```ts
type RulesDataFile = {
  standardArray: number[];
  classes: (ClassDefinition & { description: string; features: FeatureText[] })[];
  backgrounds: (BackgroundDefinition & { description: string })[];
  spells: (SpellDefinition & { description: string })[];
  abilities: { id: AbilityId; name: string; description: string }[];   // 캐릭터 만들기 화면의 설명
  skills: { id: SkillId; name: string; ability: AbilityId }[];
};

type FeatureText = { level: number; name: string; summary: string };   // 화면에 보여 줄 한 줄 설명
```

- 엔진에는 `description`, `features`, `abilities`, `skills`를 뺀 부분만 넘긴다. 엔진의 스키마는 모르는 필드를 거부한다.
- 주문의 효과는 룰 문서에만 있다. 룰 데이터의 `description`은 고르는 화면에 쓰는 한두 문장이다.

### 3.3 시나리오 파일

```ts
type ScenarioFile = {
  id: string;
  title: string;
  summary: string;                    // 모험 목록에 보이는 소개. 숨길 내용을 쓰지 않는다
  estimatedMinutes: number;

  // GM이 언제나 보는 것
  premise: string;                    // 배경, 분위기, 플레이어의 목표
  gmGuidance: string;                 // 진행의 원칙: 목표로 이끄는 방법, 금지할 것
  onCharacterDown: string;            // 캐릭터가 쓰러졌을 때의 처리 (Q6=A). 필수
  endings: EndingDefinition[];        // 둘 (Q8=B)
  limits?: LimitOverrides;            // 엔진의 안전 상한 조정

  startLocationId: string;
  scenes: SceneDefinition[];
};

type EndingDefinition = {
  id: string;
  title: string;
  condition: string;                  // 이 결말이 되는 조건. GM이 읽는다
};

type SceneDefinition = {
  id: string;
  title: string;
  revealWhen: RevealCondition;        // 이 장면이 열리는 조건
  locations: { id: string; name: string }[];
  description: string;                // GM이 읽는 장면 설명
  secrets: string;                    // 숨겨진 사정. 판정자만 읽고 서술자는 읽지 않는다
  exits: string;                      // 여기서 보이는 다른 곳. 닫힌 장면의 내용은 쓰지 않는다
  connectedLocationIds: string[];     // 여기서 갈 수 있는 장소. 닫힌 장면의 것이어도 이름은 GM에게 준다
  npcs: SceneNpc[];
  flags: FlagDeclaration[];           // 엔진의 타입
  items: { catalogId: string; item: ItemSpec; note: string }[];
  milestones: { id: string; condition: string }[];   // 레벨 상승 지점과 그 조건
};

type RevealCondition =
  | { kind: "start" }
  | { kind: "location"; locationId: string }                          // 그 장소에 가 본 적이 있다
  | { kind: "flag"; key: string; equals: boolean | number | string }; // 그 표지가 그 값이 된 적이 있다

type SceneNpc = {
  id: string;
  name: string;
  initialAttitude: Attitude;
  combat: { maxHp: number; armorClass: number } | null;   // 엔진이 쓰는 수치
  profile: string;                                        // 성격, 말투, 원하는 것
  secrets: string;                                        // 숨겨진 사정. 판정자만 읽는다
  combatNotes: string | null;   // 공격 보너스, 피해 식, 내성 보너스, 날램(선제권의 난이도). 판정자가 읽고 판정 데이터로 옮긴다
};
```

**엔진에 넘기는 선언**은 시나리오 파일에서 만들어 낸다. 모든 장면의 장소, NPC, 표지, 물건, 레벨 상승 지점을 모으고 결말의 id와 `limits`를 붙이면 엔진의 `ScenarioDeclaration`이 된다. 엔진은 장면의 구분 없이 전체를 안다. 장면을 가리는 것은 GM에게 주는 글뿐이다.

**형식 검사**(서버가 시작할 때): 장면이 하나 이상이고 `start` 조건인 장면이 정확히 하나다. 시작 장소가 그 장면에 있다. `revealWhen`과 `connectedLocationIds`가 가리키는 장소와 표지가 어딘가에 선언돼 있다. 모든 장면이 시작 장면에서 조건을 따라 닿을 수 있다. `onCharacterDown`이 비어 있지 않다. 결말이 하나 이상이다. 전투 수치가 있는 NPC는 `combatNotes`가 있다. 그리고 만들어 낸 선언이 엔진의 `parseScenarioDeclaration`을 통과한다.

---

## 4. GM과 주고받는 것

### 4.1 판정자의 출력

```ts
type AdjudicatorOutput = {
  ruling: Ruling;            // 엔진의 타입. 그대로 엔진에 넘긴다
  narrationHint: string;     // 서술자에게 전할 이야기 속 이유. 수치와 룰 이름을 쓰지 않는다. 300자 이하
};
```

`ruling.rationale`은 내부 근거이고(난이도를 그렇게 본 이유, 적용한 룰), `narrationHint`는 이야기 속 이유다("사다리가 삭아서 체중을 못 버틴다"). 서술자는 뒤의 것만 받는다(Q13=A).

`narrationHint`는 엔진의 타입 밖에 둔다. 엔진의 판정 스키마는 고치지 않는다.

### 4.2 서술자의 입력

서술자가 받는 것은 4.3의 맥락 가운데 서술자용 부분과, 아래의 "이번 턴에 일어난 일"이다.

```ts
type NarrationBrief = {
  kind: "allowed" | "conditional" | "denied" | "out_of_game";
  playerText: string;
  hint: string;                       // 판정자의 narrationHint
  condition: string | null;           // conditional일 때의 조건
  revised: boolean;                   // 앞선 판정을 재검토한 턴인가
  rolls: NarrationRoll[];
  effects: NarrationEffect[];         // 실제로 일어난 변화를 글로 옮긴 것
  characterDown: boolean;             // 이 턴이 끝난 뒤 캐릭터의 HP가 0인가
  ending: { id: string; title: string } | null;
  leveledUp: { level: number; featureNames: string[]; spellPicks: number } | null;
};

type NarrationRoll = {
  label: string;
  actor: string;                      // "캐릭터" 또는 NPC의 이름
  outcome: "success" | "failure" | "critical_success" | "critical_failure" | "skipped";
  margin: "narrow" | "clear" | null;  // 아슬아슬했는가. 눈과 목표값은 주지 않는다
};

type NarrationEffect =
  | { kind: "character_hp"; change: "damaged" | "healed"; amount: number; hpNow: number; hpMax: number }
  | { kind: "npc_condition"; npcName: string; condition: "unhurt" | "hurt" | "badly_hurt" | "down" }
  | { kind: "item"; change: "gained" | "lost"; name: string; quantity: number }
  | { kind: "moved"; locationName: string }
  | { kind: "attitude"; npcName: string; attitude: Attitude }
  | { kind: "resource"; name: string; left: number }
  | { kind: "rested"; restKind: RecoveryKind };
```

- 난이도, 방어도, NPC의 HP 수치는 이 타입에 자리가 없다(NAR-2).
- 캐릭터 자신의 HP는 수치로 준다. 플레이어가 상태 패널에서 보는 값이고, 서술이 그 값과 어긋나면 안 된다(US-11 기준 3).
- `margin`은 합계와 목표값의 차가 2 이하면 `narrow`다. 계산은 코드가 한다.
- NPC의 상태는 HP의 비율로 정한다: 가득이면 `unhurt`, 절반 넘게 남았으면 `hurt`, 절반 이하면 `badly_hurt`, 0이면 `down`.

### 4.3 맥락

```ts
type GmContext = {
  // 변하지 않는 부분 (세션 내내 같다)
  ruleText: string;
  scenarioCommon: { title; premise; gmGuidance; onCharacterDown; endings };

  // 덧붙기만 하는 부분
  scenes: SceneForGm[];               // 열린 장면. 열린 순서대로
  history: HistoryEntry[];            // 지난 턴. 오래된 것부터

  // 매 턴 바뀌는 부분
  state: StateForGm;                  // 현재 게임 상태
  declaredNames: DeclaredNames;       // 이번 판정에서 쓸 수 있는 이름
};
```

- `SceneForGm`은 판정자용과 서술자용이 다르다. 서술자용에는 `secrets`와 `combatNotes`가 없다.
- `StateForGm`도 다르다. 판정자는 게임 상태 전체(NPC의 HP 포함)를 받고, 서술자는 `PlayerVisibleState`에 해당하는 것만 받는다.
- `DeclaredNames`는 열린 장면의 장소, NPC, 표지, 물건, 레벨 상승 지점과, 열린 장면에서 이어진 장소의 이름, 그리고 결말의 id다. 판정자만 받는다.
- `HistoryEntry`의 모양과 줄이는 규칙은 business-rules.md의 CTX 규칙에 있다.

---

## 5. API로 오가는 것

`shared`에 U1이 초안으로 둔 타입을 확정한다. 바뀌거나 늘어나는 것만 적는다.

```ts
// 캐릭터 만들기 화면의 선택지. 배경의 능력치 상승과 화면용 설명이 늘었다
type CharacterOptions = {
  standardArray: number[];
  abilities: { id: AbilityId; name: string; description: string }[];
  skills: { id: SkillId; name: string; ability: AbilityId }[];
  classes: { id; name; description; hitDie; skillChoices; expertiseCount; spellChoices; features: FeatureText[] }[];
  backgrounds: { id; name; description; skillProficiencies; abilityOptions: AbilityId[] }[];
  spells: { id; name; level; classIds; description }[];
};

type CharacterDetail = {
  id: string;
  sheet: CharacterSheet;
  derived: { abilityModifiers; armorClass; spellSaveDc };
  items: CarriedItem[];
  activeSessionId: string | null;     // 모험 중이면 그 세션
  adventuresCompleted: number;
  spellChoice: SpellChoiceOffer | null;   // 고를 주문이 남아 있으면
};

type SpellChoiceOffer = {
  picks: number;                      // 고를 수 있는 수
  maxSpellLevel: number;
  candidates: { id; name; level; description }[];   // 아직 모르는 주문 가운데 고를 수 있는 것
};

type ChooseSpellsRequest = { spellIds: string[] };

type ScenarioSummary = { id: string; title: string; summary: string; estimatedMinutes: number };

type SessionSummary = {
  id: string;
  scenarioTitle: string;
  characterId: string;
  characterName: string;
  status: SessionStatus;
  endingTitle: string | null;
  turnCount: number;
  updatedAt: string;
};

type SessionDetail = {
  summary: SessionSummary;
  transcript: TranscriptEntry[];      // 첫 장면의 서술, 그리고 턴마다 플레이어의 글, 굴림, 서술
  state: PlayerVisibleState;
  pendingTurnId: string | null;       // 서술이 끊긴 턴이 있으면
  spellChoice: SpellChoiceOffer | null;
};

type SubmitActionRequest = { text: string };   // 다듬은 뒤 1자 이상 500자 이하 (Q15=A)

type CredentialStatus = { registered: boolean; masked: string | null; source: "user" | "environment" | "none" };
```

턴 이벤트(`TurnEvent`)에 실패의 이유가 하나 는다.

```ts
type TurnFailureReason = "key_missing" | "key_invalid" | "key_limit" | "gm_unavailable" | "ruling_rejected" | "internal";
```

요청이 거절될 때의 오류 응답은 한 가지 모양이다.

```ts
type ApiError = {
  code: ApiErrorCode;
  message: string;                    // 화면에 보여 줄 수 있는 한국어 안내
  fields?: FieldError[];              // 입력 검증 오류일 때
};

type ApiErrorCode =
  | "unauthenticated" | "not_found" | "invalid_input" | "limit_reached"
  | "key_missing" | "key_invalid"
  | "character_busy" | "character_incompatible"
  | "session_completed" | "turn_in_progress" | "narration_pending" | "nothing_to_resume"
  | "no_spell_choice";
```

남의 것에 접근했을 때도 `not_found`를 돌려준다. "있지만 당신 것이 아니다"를 알려 주지 않는다(AUTH-3).

---

## 6. 엔티티의 상태 변화

**세션**

```text
(없음) ──시작 성공──> active ──end_session이 든 턴이 확정──> completed
   ▲                     │
   └──시작 실패 (남지 않음)   └──삭제──> (없음)        completed ──삭제──> (없음)
```

**턴**

```text
(없음) ──판정이 통과해 확정──> resolved ──서술이 끝남──> narrated
   ▲                              │
   └──판정 단계의 실패 (남지 않음)     └──서술이 끊김: resolved에 머문다. 서술 다시 받기로 narrated가 된다
```

---

## 7. U1 변경 사항 (엔진과 공유 타입)

SRD 5.2(Q1=B), 3레벨(Q2=B), 레벨 상승 때의 주문 선택(FQ3=B), 캐릭터로의 반영(Q17=B)에 따라 U1에서 승인한 타입이 바뀐다. U2의 코드 생성에서 엔진의 규칙 번호, 테스트와 함께 고친다.

```ts
// 배경: 능력치 상승이 늘었다 (FQ1=A)
type BackgroundDefinition = {
  id; name; skillProficiencies; startingItems;
  abilityOptions: [AbilityId, AbilityId, AbilityId];   // 올릴 수 있는 능력치 셋
};

// 캐릭터 만들기 입력: 능력치 상승의 배분이 늘었다
type CharacterInput = {
  name; classId; backgroundId;
  abilities: Record<AbilityId, number>;                // 표준 배열의 배치. 그대로다
  backgroundBonus: Partial<Record<AbilityId, 1 | 2>>;  // 배경의 셋 안에서 +2와 +1, 또는 +1씩 셋
  classSkills; expertise; spellIds;
};

// 클래스: 하위 유형과 레벨별 주문이 늘었다 (FQ2=A, FQ3=B)
type ClassDefinition = {
  ...;                                                 // 그대로
  subclass: { id: string; name: string; level: number } | null;   // 그 레벨에 자동으로 받는다
  levels: ClassLevel[];
};
type ClassLevel = {
  level; resources;
  spellPicks: number;        // 이 레벨이 될 때 새로 고를 주문의 수. 주문이 없는 클래스는 0
  maxSpellLevel: number;     // 이 레벨에서 고를 수 있는 주문의 최고 단계. 주문이 없는 클래스는 0
};

// 캐릭터 시트: 두 필드가 늘었다
type CharacterSheet = {
  ...;                                                 // 그대로
  subclassName: string | null;
  pendingSpellPicks: number;                           // 아직 고르지 않은 주문의 수
};
```

늘어나는 엔진의 공개 함수:

```ts
// 레벨이 올라 생긴 주문 선택을 적용한다. GM의 판정이 아니라 플레이어의 선택이다
chooseSpells(state: GameState, input: unknown, { rules }): Result<GameState, FieldError>

// 고를 수 있는 주문을 알려 준다
spellChoiceOffer(sheet: CharacterSheet, rules): { picks; maxSpellLevel; candidateIds } | null

// 모험의 마지막 상태에서 캐릭터로 옮길 것을 만든다
toCarriedCharacter(state: GameState): { sheet: CharacterSheet; items: { item: ItemSpec; quantity: number }[] }
```

규칙의 변화는 business-rules.md 12장에 있다. 판정의 구조, 연산 13종, 주사위, 숨김 규칙은 바뀌지 않는다.
