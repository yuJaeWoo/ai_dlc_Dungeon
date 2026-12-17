# U3 `web` 도메인 엔티티 (Domain Entities)

웹은 저장하는 것이 없다. 여기서 엔티티는 **화면이 가지는 상태의 모양**이다. 서버가 주는 것의 모양은 `shared`에 있고 다시 적지 않는다.

표기는 TypeScript를 닮았지만 설계의 표기다. 이름과 나누는 방식은 코드 생성 단계에서 달라질 수 있다.

---

## 1. 서버에서 받아 그대로 쓰는 것 (`shared`)

| 타입 | 쓰는 화면 |
|---|---|
| `Me` | 모든 로그인 화면 |
| `CredentialStatus` | 홈, 모험, API 키 설정 |
| `CharacterOptions` | 캐릭터 만들기 |
| `CharacterSummary`, `CharacterDetail`, `SpellChoiceOffer` | 홈, 캐릭터 목록, 캐릭터 시트, 모험 |
| `ScenarioSummary`, `SessionSummary` | 홈, 모험 |
| `SessionDetail`, `TranscriptEntry`, `PlayerVisibleState`, `PublicRoll` | 플레이 |
| `TurnEvent`, `TurnFailureReason`, `RetryKind`, `TurnStage` | 플레이 |
| `ApiError`, `ApiErrorCode`, `FieldError` | 모든 화면 |

## 2. 불러온 것의 상태

화면이 서버에서 무엇을 불러올 때의 공통 모양이다.

```ts
type Loaded<T> =
  | { status: "loading" }
  | { status: "ready"; value: T }
  | { status: "failed"; error: UiError };
```

구현에서는 TanStack Query가 주는 상태(불러오는 중, 자료, 오류)를 이 모양으로 읽는다 (NFR 요구사항 Q3=B, NFR 설계 WP-7). 화면이 보는 세 갈래는 같다.

| 상태 | 화면 |
|---|---|
| `loading` | 그 자리에 불러오는 표시 |
| `ready` | 내용. 목록이 비어 있으면 빈 상태의 문구 |
| `failed` | 까닭과 "다시 시도" (W-ERR-6) |

## 3. 화면이 쓰는 오류 (`UiError`)

W7이 API의 오류와 통신의 실패를 하나의 모양으로 바꿔 준다.

```ts
interface UiError {
  code: ApiErrorCode;        // 서버에 닿지 못했으면 "internal"
  message: string;           // 화면에 보여 줄 글
  fields: FieldError[];      // 없으면 빈 배열
  network: boolean;          // 서버에 닿지 못했거나 응답을 읽지 못했다 (W-ERR-3)
}
```

## 4. 로그인 상태

```ts
type AuthState =
  | { status: "checking" }
  | { status: "signed_in"; me: Me }
  | { status: "signed_out" };
```

`checking`인 동안 로그인이 필요한 화면은 내용을 그리지 않는다 (W-NAV-2).

## 5. 캐릭터 만들기의 초안 (`CharacterDraft`)

```ts
type CreatorStep = "class" | "background" | "abilities" | "skills_spells" | "confirm";

interface CharacterDraft {
  step: CreatorStep;
  classId: string | null;
  backgroundId: string | null;
  /** 능력치마다 배치한 표준 배열의 수. 아직 안 놓았으면 null */
  abilities: Record<AbilityId, number | null>;
  backgroundBonus: Partial<Record<AbilityId, 1 | 2>>;
  classSkills: SkillId[];
  expertise: SkillId[];
  spellIds: string[];
  name: string;
  /** 앞 단계를 바꿔 지워진 것의 안내. 한 번 보여 주고 지운다 (W-CHR-4) */
  cleared: string[];
  /** API가 돌려준 검증 오류 */
  fieldErrors: FieldError[];
  submitting: boolean;
}
```

- 초안은 화면이 열려 있는 동안만 있다. 저장하지 않는다.
- 모든 입력이 채워졌을 때 `CharacterInput`(`shared`)으로 바꿔 보낸다.
- **단계별 완료 조건** (W-CHR-2, W-CHR-5):

| 단계 | 조건 |
|---|---|
| `class` | `classId`가 있다 |
| `background` | `backgroundId`가 있다 |
| `abilities` | 여섯 능력치에 표준 배열의 수가 한 번씩 놓였다. `backgroundBonus`의 값이 {2, 1} 또는 {1, 1, 1}이고 모두 배경의 `abilityOptions` 안이다 |
| `skills_spells` | `classSkills`의 수가 클래스의 `skillChoices.count`와 같다. `expertise`의 수가 `expertiseCount`와 같다. 주문을 쓰는 클래스면 소마법과 1레벨 주문의 수가 `spellChoices`와 같다 |
| `confirm` | `name`이 다듬은 뒤 비어 있지 않다 |

- **오류의 `field`와 단계의 대응** (W-CHR-6): `classId` → `class`, `backgroundId` → `background`, `abilities…`와 `backgroundBonus…` → `abilities`, `classSkills…`, `expertise…`, `spellIds…` → `skills_spells`, `name` → `confirm`. 맞는 것이 없으면 `confirm`.

## 6. 플레이 화면의 상태 (`PlayState`)

```ts
interface PlayState {
  sessionId: string;
  summary: SessionSummary;
  entries: ChatEntry[];
  /** 패널이 그리는 상태. 연출이 끝난 뒤에 바뀐다 */
  state: PlayerVisibleState;
  /** 패널에서 강조할 자리. 잠깐 뒤에 비운다 */
  highlights: string[];
  /** 패널의 "최근 굴림" */
  latestRolls: PublicRoll[];
  phase: TurnPhase;
  /** 서술이 끊긴 턴. 서버의 pendingTurnId와 같다 */
  pendingTurnId: string | null;
  /** 그 턴에 대해 자동으로 다시 받기를 이미 불렀다 (W-RESUME-2) */
  autoResumed: string | null;
  /** 고를 주문이 있다 (W-PLAY-13) */
  spellChoiceAvailable: boolean;
  /** 입력창의 글 */
  draft: string;
  /** 입력창 위의 안내. 스트림 전의 거절 (W-FAIL-1) */
  inputNotice: string | null;
  /** 제안 예시를 보여 주는가 (W-PLAY-11) */
  showSuggestions: boolean;
  /** 굴림 연출의 줄 (7장) */
  reveal: RevealQueue;
  /** 입체 주사위의 상태 (NFR 설계 WP-10). off는 움직임 줄이기라 받지 않은 것 */
  dice: "off" | "loading" | "ready" | "unavailable";
  /** 화면이 보이는가 (다른 탭에 가려지지 않았는가) */
  visible: boolean;
  /** 좁은 화면에서 지금 보는 탭 (NFR 설계 WP-13). 넓은 화면에서는 쓰이지 않는다 */
  narrowTab: "chat" | "sheet";
  /** 캐릭터 탭을 보는 동안 대화에 새 내용이 왔다 */
  chatUnread: boolean;
  /** 턴마다 하나씩 느는 번호. 지난 턴에서 늦게 온 사건을 버리는 데 쓴다 (NFR 설계 WP-1) */
  runId: number;
}
```

### 6.1 턴의 단계 (`TurnPhase`)

```ts
type TurnPhase =
  | { kind: "idle" }
  | { kind: "submitting" }
  | { kind: "adjudicating"; retrying: boolean }
  | { kind: "rolling" }
  | { kind: "narrating" }
  | { kind: "failed"; reason: TurnFailureReason }             // 다시 보내기
  | { kind: "interrupted"; reason: TurnFailureReason | null } // 서술 다시 받기. 이어 열어서 알게 됐으면 null
  | { kind: "needs_key"; reason: TurnFailureReason; then: "resend" | "resume" }
  | { kind: "reconnecting"; attempt: number }                 // 끊긴 스트림. 세션을 다시 받는 중 (NFR 설계 WP-6)
  | { kind: "disconnected" }                                  // 다시 받기가 모두 실패했다. "다시 연결"
  | { kind: "ended" };
```

| 단계 | 입력창 | 대화 기록 끝에 보이는 것 |
|---|---|---|
| `idle` | 열림 | 없음 (턴이 0개면 제안 예시) |
| `submitting` | 막힘 | "보내는 중" |
| `adjudicating` | 막힘 | "GM이 판정하고 있습니다" / "판정을 다시 살피고 있습니다" |
| `rolling` | 막힘 | 굴림의 연출 |
| `narrating` | 막힘 | "GM이 서술하고 있습니다" (첫 글이 오기 전까지) |
| `failed` | 열림 | 까닭, "다시 보내기", "고쳐 쓰기" |
| `interrupted` | 막힘 (까닭 표시) | 까닭, "서술 이어 받기". 자동으로 다시 받는 중이면 "서술을 이어 받고 있습니다" |
| `needs_key` | `then`이 `resend`면 열림, `resume`이면 막힘 | 까닭, "API 키 설정으로" |
| `reconnecting` | 막힘 | "연결이 끊겼습니다. 다시 연결하고 있습니다" |
| `disconnected` | 막힘 | "연결이 끊겼습니다", "다시 연결" |
| `ended` | 없음 | 결말의 이름, "캐릭터 보기", "새 모험 시작" |

행동을 보낼 수 있는 단계는 `idle`, `failed`, 그리고 `then`이 `resend`인 `needs_key`다 (W-PLAY-1).

### 6.2 대화 기록의 항목 (`ChatEntry`)

서버의 `TranscriptEntry`에 화면만 아는 상태와 항목을 더한 것이다.

```ts
type ChatEntry =
  | { kind: "opening"; text: string }
  | { kind: "player"; turnId: string | null; text: string; delivery: "sending" | "sent" | "failed" }
  | { kind: "rolls"; turnId: string; rolls: RollCard[] }
  | { kind: "changes"; turnId: string; lines: string[] }           // 화면이 만든 것 (W-CHANGE-1)
  | { kind: "gm"; turnId: string; text: string; status: "streaming" | "complete" | "interrupted" }
  | { kind: "note"; text: string };

interface RollCard {
  roll: PublicRoll;
  /** 진행 중에 받은 굴림만 연출을 거친다 */
  display: "waiting" | "rolling" | "shown";
}
```

- **서버의 항목에서 만드는 법**: `opening` → `opening`. `player` → `player`(`sent`). `gm` → 굴림이 있으면 `rolls`(모두 `shown`)를 먼저, 그다음 `gm`(`complete`면 `complete`, 아니면 `interrupted`). `note` → `note`.
- **한 턴의 항목의 차례**: `player` → `rolls` → `changes` → `gm`.
- `delivery`가 `failed`인 `player`는 한 번에 하나다 (W-FAIL-4). `turnId`가 `null`인 것은 서버에 없는 것이다.
- `changes`는 서버에 없다. 세션을 다시 받아 `entries`를 새로 만들면 사라진다.

## 7. 굴림 연출의 줄 (`RevealQueue`)

연출이 끝날 때까지 뒤에 온 이벤트를 붙잡아 두는 곳이다 (W-ROLL-3, W-PLAY-5).

```ts
interface RevealQueue {
  /** 이 턴에서 연출에 쓴 시간 (ms). 6000을 넘기지 않는다 (W-ROLL-4) */
  spentMs: number;
  /** 연출이 끝나기를 기다리는 이벤트. 받은 차례 그대로 */
  held: TurnEvent[];
}
```

- `roll`을 받으면 카드를 `waiting`으로 넣는다. 앞의 카드가 `shown`이 되면 다음 카드가 `rolling`이 된다.
- `waiting`이나 `rolling`인 카드가 있는 동안 받은 `state_updated`, `stage`, `narration_delta`, `turn_completed`, `turn_failed`는 `held`에 쌓는다.
- 모든 카드가 `shown`이 되면 `held`를 차례대로 반영하고 비운다.
- 연출을 하는가(`animate`)는 따로 두는 값이 아니라 굴림을 받은 때의 상태에서 계산한다: `dice`가 `ready`이고, `visible`이 참이고, 좁은 화면이면 `narrowTab`이 `chat`이고, 진행 중인 턴이고, 굴림에 면 수가 있을 때만 참이다 (W-ROLL-5, NFR 설계 WP-10).
- `animate`가 거짓이면 카드는 곧바로 `shown`이고 `held`에는 아무것도 쌓이지 않는다.
- 턴이 끝나면 `spentMs`를 0으로 돌린다.

## 8. 그 밖의 화면 상태

```ts
/** 모험 화면의 새 모험 시작 */
interface NewAdventureDraft {
  scenarioId: string | null;
  characterId: string | null;
  starting: boolean;          // 기다리는 화면 (W-ADV-4)
  error: UiError | null;      // 실패해도 고른 것은 남는다 (W-ADV-5)
}

/** 지우기의 확인 창 */
interface DeleteConfirm {
  session: SessionSummary;
  deleting: boolean;
  error: UiError | null;
}

/** API 키 설정 */
interface KeyFormState {
  status: Loaded<CredentialStatus>;
  editing: boolean;           // 입력 칸이 열려 있는가
  value: string;              // 키. 이 값은 여기에만 있다 (W-KEY-2)
  submitting: boolean;
  error: UiError | null;
  from: string | null;        // 돌아갈 곳 (W-NAV-6)
}

/** 주문 고르기 창 (캐릭터 시트와 플레이 화면이 함께 쓴다) */
interface SpellPickState {
  offer: SpellChoiceOffer;
  selected: string[];         // offer.picks를 넘지 않는다 (W-CHR-9)
  submitting: boolean;
  error: UiError | null;
}
```

## 9. 화면이 가지지 않는 것

| 무엇 | 까닭 |
|---|---|
| 난이도, 방어도, 룰 근거, 판정 유형 | 서버가 보내지 않는다 (W-BOUND-4, W-PLAY-12) |
| 턴별 상태의 기록 | 서버가 주지 않는다. 그래서 지난 턴의 변화 줄은 없다 (W-CHANGE-1) |
| API 키 | 입력 칸의 값으로만 잠깐 있다 (W-KEY-2) |
| 브라우저의 저장소에 두는 것 | 없다. 로그인은 서버가 준 쿠키로 유지되고 화면이 읽지 않는다 |
| 클래스, 배경, 주문, 시나리오의 목록 | API에서 받는다 (W-CHR-1) |
