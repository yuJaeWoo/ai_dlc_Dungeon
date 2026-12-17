# U1 `core` 도메인 엔티티 (Domain Entities)

U1이 정의하는 데이터의 모양이다. 표기는 TypeScript 형식을 빌렸다.
규칙은 [business-rules.md](business-rules.md), 처리 절차는 [business-logic-model.md](business-logic-model.md)에 있다.

## 설계에 반영한 답

| 질문 | 답 | 반영 |
|---|---|---|
| Q1 능력치 | A | SRD의 여섯 능력치 |
| Q2 능력치 배정 | A | 표준 배열 15, 14, 13, 12, 10, 8 |
| Q3 캐릭터 구분 | B + C | 배경 하나와 클래스 하나를 함께 고른다 |
| Q4 난이도 | A | 여섯 단계: 5, 10, 15, 20, 25, 30 |
| Q5 유불리 | A | 판정마다 보통, 유리함, 불리함 |
| Q6 전투 계산 | B | 공격 굴림, 피해, HP, 자연 20 치명타, 자연 1 자동 실패 |
| Q7 소지품 | B | 이름, 수량, 설명, 장비의 수치 효과 |
| Q8 세계 상태 | C | 시나리오가 선언한 것 + 덧붙이기만 가능한 사건 기록 |
| Q9 범위 초과 | A | 범위 안으로 잘라 적용 |
| Q10 안전 상한 | A | 능력치는 바꿀 수 없다. 연산 수와 수치에 상한 |
| Q11 여러 판정 | A | 순서 있는 독립 목록 |
| Q12 주사위 식 | A | 연산의 수치에 주사위 식을 쓸 수 있다 |
| FQ1 클래스 | C | 전사, 도적, 마법사, 성직자 |
| FQ2 클래스 능력 | B | 엔진은 클래스가 정하는 수치와 횟수 제한 자원의 수량만 안다 |
| FQ3 레벨 | B | 레벨 상승을 지원한다. 최대 HP는 레벨 상승으로만 바뀐다 |

## 타입이 놓이는 곳

| 패키지 | 놓이는 타입 | 웹이 볼 수 있는가 |
|---|---|---|
| `shared` | 1장(기본 값), 2장(캐릭터), 3장(소지품), 7장(플레이어에게 보이는 것), 8장(이벤트와 요청·응답) | 예 |
| `engine` | 4장(룰과 시나리오의 선언), 5장(게임 상태 전체), 6장(연산과 판정) | 아니오 |

숨겨야 하는 정보(난이도, 내부 근거, NPC의 수치, 숨은 진행 표지, 사건 기록)는 모두 `engine`의 타입에만 있다.

---

## 1. 기본 값

```ts
type AbilityId = "str" | "dex" | "con" | "int" | "wis" | "cha";
// 근력, 민첩, 건강, 지능, 지혜, 매력

type SkillId =
  | "athletics"                                          // 근력
  | "acrobatics" | "sleight_of_hand" | "stealth"         // 민첩
  | "arcana" | "history" | "investigation" | "nature" | "religion"            // 지능
  | "animal_handling" | "insight" | "medicine" | "perception" | "survival"    // 지혜
  | "deception" | "intimidation" | "performance" | "persuasion";              // 매력

type Attitude = "hostile" | "unfriendly" | "neutral" | "friendly" | "allied";
// 적대, 비우호, 중립, 우호, 동맹

type AdvantageMode = "normal" | "advantage" | "disadvantage";

type DifficultyTier = 5 | 10 | 15 | 20 | 25 | 30;

type RecoveryKind = "short_rest" | "long_rest";
```

기술과 능력치의 대응은 SRD를 따르며 엔진에 고정한다. 기술 이름의 한국어 표기는 U2의 룰 문서에서 정한다.

---

## 2. 캐릭터

```ts
// 플레이어가 캐릭터를 만들 때 내는 입력
type CharacterInput = {
  name: string;
  classId: string;
  backgroundId: string;
  abilities: Record<AbilityId, number>;  // 표준 배열을 하나씩 배치한 결과
  classSkills: SkillId[];                // 클래스가 허용한 목록에서 고른 기술
  expertise: SkillId[];                  // 전문화할 기술. 클래스가 허용할 때만
  spellIds: string[];                    // 고른 주문. 주문을 쓰는 클래스만
};

// 완성된 캐릭터 시트
type CharacterSheet = {
  name: string;
  classId: string;
  className: string;
  backgroundId: string;
  backgroundName: string;
  level: number;
  abilities: Record<AbilityId, number>;  // 만든 뒤에는 바뀌지 않는다
  proficiencyBonus: number;              // 레벨에서 계산
  skillProficiencies: SkillId[];         // 배경 2개 + 클래스에서 고른 것
  expertise: SkillId[];                  // 숙련 보너스를 두 배로 받는 기술
  saveProficiencies: AbilityId[];        // 클래스가 정한 내성 굴림 숙련
  armorProficiencies: ArmorCategory[];   // 클래스가 정한 입을 수 있는 방어구
  castingAbility: AbilityId | null;      // 주문 능력치. 주문이 없으면 null
  hitDie: 6 | 8 | 10 | 12;
  maxHp: number;                         // 레벨 상승으로만 바뀐다
  hp: number;                            // 0 이상 maxHp 이하
  resources: Resource[];                 // 횟수 제한이 있는 능력
  spells: KnownSpell[];                  // 아는 주문. 효과는 룰 문서의 글이다
};

// 횟수 제한 자원. 엔진은 이것이 무엇인지 모르고 수량만 관리한다
type Resource = {
  id: string;          // 예: "spell_slot_1", "second_wind"
  name: string;        // 예: "1레벨 주문 슬롯", "재기의 바람"
  current: number;     // 0 이상 max 이하
  max: number;
  recoversOn: RecoveryKind;
};

type KnownSpell = {
  id: string;
  name: string;
  level: number;       // 0은 소마법
};
```

**시트에 저장하지 않고 계산하는 값**: 능력 수정치, 기술 판정의 수정치, 내성 굴림의 수정치, 방어도, 주문 내성 난이도. 이들은 시트와 소지품에서 그때그때 계산한다(business-rules.md 1장). 방어도는 가진 방어구에 따라 달라지므로 저장하지 않는다.

---

## 3. 소지품

```ts
type ItemKind = "weapon" | "armor" | "shield" | "gear" | "consumable";
type ArmorCategory = "light" | "medium" | "heavy" | "shield";

type InventoryItem = {
  id: string;            // 엔진이 붙인다
  name: string;
  quantity: number;      // 1 이상
  description: string;
  kind: ItemKind;
  weapon?: WeaponStats;  // kind가 weapon일 때만
  armor?: ArmorStats;    // kind가 armor일 때만
  shield?: ShieldStats;  // kind가 shield일 때만
};

type WeaponStats = {
  damage: string;                          // 주사위 식. 예: "1d8"
  ability: "str" | "dex" | "finesse";      // finesse는 근력과 민첩 중 높은 쪽
};

type ArmorStats = {
  category: "light" | "medium" | "heavy";
  baseAc: number;
  dexCap: number | null;   // 민첩 수정치 상한. null은 상한 없음, 0은 민첩을 더하지 않음
};

type ShieldStats = { bonus: number };

// 아직 id가 없는 물건의 명세. 시나리오 목록과 AI가 즉석에서 만드는 물건에 쓴다
type ItemSpec = Omit<InventoryItem, "id" | "quantity">;
```

"장착 중"이라는 상태는 두지 않는다. 방어구는 가진 것 가운데 입을 수 있고 가장 좋은 것을 입은 것으로 본다. 무기는 GM이 판정마다 어느 무기를 쓰는지 적는다.

돈은 별도 필드가 아니라 `gear` 종류의 소지품("금화")으로 다룬다.

---

## 4. 룰과 시나리오의 선언

엔진은 룰 문서와 시나리오의 본문을 읽지 않는다. 계산과 검증에 필요한 최소한의 선언만 받는다. 파일의 형식과 나머지 내용은 U2에서 정한다.

### 4.1 캐릭터 규칙

```ts
type CharacterRules = {
  standardArray: number[];             // [15, 14, 13, 12, 10, 8]
  classes: ClassDefinition[];
  backgrounds: BackgroundDefinition[];
  spells: SpellDefinition[];
};

type ClassDefinition = {
  id: string;                          // "fighter" | "rogue" | "wizard" | "cleric"
  name: string;
  hitDie: 6 | 8 | 10 | 12;
  saveProficiencies: AbilityId[];
  armorProficiencies: ArmorCategory[];
  castingAbility: AbilityId | null;
  skillChoices: { count: number; from: SkillId[] };
  expertiseCount: number;              // 1레벨에 전문화할 기술 수. 도적만 2, 나머지 0
  spellChoices: { cantrips: number; level1: number } | null;
  startingItems: StartingItem[];
  levels: ClassLevel[];                // 1레벨부터 차례로. 길이가 이 클래스의 최대 레벨
};

type ClassLevel = {
  level: number;
  resources: { id: string; name: string; max: number; recoversOn: RecoveryKind }[];
};

type BackgroundDefinition = {
  id: string;
  name: string;
  skillProficiencies: [SkillId, SkillId];
  startingItems: StartingItem[];
};

type SpellDefinition = {
  id: string;
  name: string;
  level: number;
  classIds: string[];                  // 이 주문을 고를 수 있는 클래스
};

type StartingItem = { item: ItemSpec; quantity: number };
```

클래스 능력의 설명과 주문의 효과는 여기에 없다. 그것은 룰 문서의 글이며 GM이 읽고 해석한다.

### 4.2 시나리오 선언

```ts
type ScenarioDeclaration = {
  id: string;
  startLocationId: string;
  locations: { id: string; name: string }[];
  npcs: NpcDeclaration[];
  flags: FlagDeclaration[];
  items: { catalogId: string; item: ItemSpec }[];   // 시나리오가 미리 정한 물건
  milestones: string[];                             // 레벨 상승이 허용되는 지점
  endings: string[];                                // 결말의 id
  limits?: LimitOverrides;                          // 안전 상한의 조정. 없으면 기본값
};

// 조정할 수 있는 상한만 받는다. 값은 엔진의 절대 한계 안이어야 한다
type LimitOverrides = Partial<{
  maxOperations: number;          // LIMIT-1
  maxChecks: number;              // LIMIT-2
  maxBranchOperations: number;    // LIMIT-3
  maxAmount: number;              // LIMIT-6
  maxAddItemCount: number;        // LIMIT-8
  maxAddItemQuantity: number;     // LIMIT-8
  maxAdhocWeaponDamage: number;   // LIMIT-9
  maxNpcBonus: number;            // LIMIT-12
}>;

type NpcDeclaration = {
  id: string;
  name: string;
  initialAttitude: Attitude;
  combat: { maxHp: number; armorClass: number } | null;   // 싸울 수 없는 NPC는 null
};

type FlagDeclaration = {
  key: string;
  label: string;                 // 상태 패널에 보일 이름
  visible: boolean;              // 플레이어에게 보이는가
  type:
    | { kind: "boolean" }
    | { kind: "number"; min: number; max: number }
    | { kind: "enum"; values: string[] };
  initial: boolean | number | string;
};
```

NPC의 공격 보너스와 내성 굴림 보너스는 선언에 두지 않는다. GM이 시나리오 본문을 보고 판정에 적고, 엔진은 그 값의 범위만 검사한다.

---

## 5. 게임 상태

```ts
type GameState = {
  character: CharacterSheet;
  inventory: InventoryItem[];
  world: WorldState;
  nextItemSeq: number;           // 다음에 붙일 소지품 번호
};

type WorldState = {
  locationId: string;
  visitedLocationIds: string[];
  npcs: Record<string, NpcState>;
  flags: Record<string, boolean | number | string>;
  events: EventEntry[];          // 사건 기록. 덧붙이기만 한다
  usedMilestones: string[];
  ending: string | null;         // 결말에 이르면 그 id
};

type NpcState = {
  attitude: Attitude;
  met: boolean;                  // 플레이어가 만난 적이 있는가
  hp: number | null;             // 싸울 수 없는 NPC는 null
  defeated: boolean;             // hp가 0이 되면 true
};

type EventEntry = {
  seq: number;
  text: string;
};
```

게임 상태는 그대로 직렬화해 저장할 수 있는 값으로만 이루어진다. 세션 id, 턴 번호, 저장 시각은 게임 상태가 아니라 U2의 세션과 턴 기록에 둔다.

---

## 6. 연산과 판정

### 6.1 수치의 표현

```ts
// 피해량과 회복량
type Amount =
  | number                                        // 고정값
  | { dice: string; ability?: AbilityId }         // 주사위 식. ability를 적으면 그 수정치를 더한다
  | { weaponItemId: string };                     // 그 무기의 피해 주사위 + 무기의 능력 수정치
```

주사위 식의 문법은 `NdS`, `NdS+K`, `NdS-K`다. 예: `1d8`, `2d6+3`.

### 6.2 상태 변경 연산

application-design의 `adjust_number`는 대상이 문자열이어서 검증이 느슨했다. 대상별 연산으로 나눈다.

```ts
type StateOperation =
  // 수치
  | { op: "damage"; target: HpTarget; amount: Amount }
  | { op: "heal"; target: HpTarget; amount: Amount }
  | { op: "spend_resource"; resourceId: string; amount: number }
  | { op: "rest"; kind: RecoveryKind }
  // 소지품
  | { op: "add_item"; source: { catalogId: string } | { adhoc: ItemSpec }; quantity: number }
  | { op: "remove_item"; itemId: string; quantity: number }
  // 세계
  | { op: "set_location"; locationId: string }
  | { op: "meet_npc"; npcId: string }
  | { op: "set_attitude"; npcId: string; attitude: Attitude }
  | { op: "set_flag"; key: string; value: boolean | number | string }
  | { op: "append_event"; text: string }
  // 진행
  | { op: "level_up"; milestoneId: string }
  | { op: "end_session"; endingId: string };

type HpTarget = { kind: "character" } | { kind: "npc"; npcId: string };
```

엔진은 이 연산들이 "무슨 룰 때문에" 일어나는지 모른다. 연산은 룰과 무관한 일반 동작이다.

### 6.3 주사위 판정

```ts
type RulingCheck =
  // 캐릭터의 능력 판정, 기술 판정, 내성 굴림
  | {
      type: "check";
      label: string;                         // 화면에 보인다. 예: "민첩(곡예) 판정"
      ability: AbilityId;
      proficiency: { kind: "none" } | { kind: "skill"; skill: SkillId } | { kind: "save" };
      difficulty: DifficultyTier;            // 숨김
      mode: AdvantageMode;
      onSuccess: StateOperation[];
      onFailure: StateOperation[];
    }
  // 캐릭터의 공격 (무기 공격, 주문 공격)
  | {
      type: "attack";
      label: string;
      ability: AbilityId;
      targetNpcId: string;                   // 방어도는 시나리오 선언에서 가져온다
      mode: AdvantageMode;
      onSuccess: StateOperation[];
      onFailure: StateOperation[];
    }
  // NPC가 캐릭터를 공격
  | {
      type: "npc_attack";
      label: string;
      npcId: string;
      attackBonus: number;                   // 숨김
      mode: AdvantageMode;
      onSuccess: StateOperation[];           // 명중했을 때
      onFailure: StateOperation[];
    }
  // NPC가 캐릭터의 주문이나 능력에 저항
  | {
      type: "npc_save";
      label: string;
      npcId: string;
      saveBonus: number;                     // 숨김
      dcAbility: AbilityId;                  // 난이도는 8 + 숙련 보너스 + 이 능력의 수정치
      mode: AdvantageMode;
      onSuccess: StateOperation[];           // NPC가 저항에 성공했을 때
      onFailure: StateOperation[];
    };
```

### 6.4 판정

```ts
type Ruling = {
  kind: "allowed" | "conditional" | "denied" | "out_of_game";
  rationale: string;              // 내부 근거. 숨김
  condition?: string;             // conditional일 때 필요한 조건
  operations: StateOperation[];   // 주사위와 무관하게 적용할 연산. 판정보다 먼저 적용된다
  checks: RulingCheck[];          // 차례로 굴린다
  revisesTurnId?: string;         // 이의 제기로 앞선 판정을 재검토한 경우
};
```

### 6.5 해결된 판정

```ts
type ResolvedRuling = {
  ruling: Ruling;                       // 판정자가 낸 그대로
  rolls: ResolvedRoll[];                // 일어난 굴림을 순서대로
  appliedOperations: AppliedOperation[];
  nextState: GameState;
};

type ResolvedRoll =
  | {
      kind: "test";                     // 성공과 실패가 갈리는 굴림
      checkIndex: number;
      checkType: RulingCheck["type"];
      label: string;
      actor: { kind: "character" } | { kind: "npc"; npcId: string };
      mode: AdvantageMode;
      dice: number[];                   // 굴린 d20. 유불리가 있으면 2개
      kept: number;                     // 쓴 눈
      modifier: number;
      total: number;
      target: number;                   // 난이도 또는 방어도. 숨김
      outcome: "success" | "failure" | "critical_success" | "critical_failure";
    }
  | {
      kind: "skipped";                  // 굴리지 않고 넘어간 판정
      checkIndex: number;
      label: string;
      reason: "actor_defeated" | "target_defeated" | "character_down";
    }
  | {
      kind: "amount";                   // 피해량과 회복량의 굴림
      operationRef: string;             // 어느 연산의 굴림인가
      purpose: "damage" | "heal";
      expression: string;               // 실제로 굴린 식. 치명타면 주사위 수가 두 배
      dice: number[];
      modifier: number;
      total: number;
      critical: boolean;
    };

type AppliedOperation = {
  operation: StateOperation;            // 판정자가 낸 그대로
  origin: "unconditional" | { checkIndex: number; branch: "success" | "failure" };
  effect: OperationEffect;              // 실제로 일어난 변화
};

type OperationEffect = {
  requested?: number;                   // 요청된 수치 (굴림 결과 포함)
  applied?: number;                     // 범위 안으로 잘린 뒤 실제 적용된 수치
  note?: string;                        // 예: "npc_defeated", "stacked", "no_change"
};
```

`requested`와 `applied`를 함께 남기는 것은 Q9의 결과다. 수치가 잘려 적용돼도 원래 값이 기록에 남는다.

### 6.6 위반

```ts
type Violation = {
  code: ViolationCode;
  rule: string | null; // 걸린 규칙의 번호. 예: "KIND-1". 모양 검사에서 걸렸으면 null
  path: string;        // 판정 안의 위치. 예: "checks[1].onSuccess[0]"
  message: string;     // 판정자에게 다시 보낼 설명
};

type ViolationCode =
  | "kind_constraint"       // 판정 유형이 가질 수 없는 것을 가졌다
  | "unknown_reference"     // 선언되지 않았거나 없는 대상
  | "invalid_value"         // 형식이나 값의 범위가 틀렸다
  | "limit_exceeded"        // 안전 상한을 넘었다
  | "insufficient"          // 수량이나 자원이 모자란다
  | "not_allowed";          // 지금 상태에서 허용되지 않는다
```

---

## 7. 플레이어에게 보이는 것

```ts
type PlayerVisibleState = {
  character: CharacterSheet;
  derived: {
    abilityModifiers: Record<AbilityId, number>;
    armorClass: number;
    spellSaveDc: number | null;
  };
  inventory: InventoryItem[];
  location: { id: string; name: string };
  npcs: { id: string; name: string; attitude: Attitude }[];   // 만난 NPC만
  progress: { key: string; label: string; value: boolean | number | string }[];  // 보이는 표지만
  ended: boolean;
};

// 화면에 보여 주는 굴림 결과
type PublicRoll =
  | {
      kind: "test";
      label: string;
      actor: "character" | "npc";
      actorName: string | null;         // NPC일 때 이름
      mode: AdvantageMode;
      dice: number[];
      kept: number;
      modifier: number | null;          // NPC의 굴림은 null
      total: number | null;             // NPC의 굴림은 null
      outcome: "success" | "failure" | "critical_success" | "critical_failure";
    }
  | {
      kind: "amount";
      purpose: "damage" | "heal";
      dice: number[];
      modifier: number;
      total: number;
      critical: boolean;
    };
```

`PlayerVisibleState`에 없는 것: NPC의 HP와 방어도, 만나지 않은 NPC, 보이지 않는 표지, 사건 기록, 가 보지 않은 장소의 목록, 쓰인 레벨 상승 지점, 결말의 id.

`PublicRoll`에 없는 것: 난이도와 방어도(`target`), NPC의 수정치와 합계, 건너뛴 판정.

---

## 8. 이벤트와 요청·응답

### 8.1 턴 이벤트

application-design의 정의를 그대로 쓴다. `PublicRoll`의 모양만 7장으로 바뀐다.

```ts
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

### 8.2 요청과 응답

U1에서 먼저 정하는 초안이다. 경로와 세부는 U2의 Functional Design에서 확정하며, 그때 바뀌면 `shared`를 함께 고친다.

```ts
// 캐릭터 만들기 화면이 받는 선택지. 룰의 숨길 것이 없는 부분이다
type CharacterOptions = {
  standardArray: number[];
  classes: {
    id: string; name: string; description: string;
    hitDie: number;
    skillChoices: { count: number; from: SkillId[] };
    expertiseCount: number;
    spellChoices: { cantrips: number; level1: number } | null;
  }[];
  backgrounds: { id: string; name: string; description: string; skillProficiencies: SkillId[] }[];
  spells: { id: string; name: string; level: number; classIds: string[]; description: string }[];
};

type CreateCharacterRequest = CharacterInput;

type CharacterSummary = {
  id: string; name: string; className: string; backgroundName: string; level: number;
};

type FieldError = { field: string; message: string };   // 입력 검증 오류

type StartSessionRequest = { characterId: string; scenarioId: string };

type SessionSummary = {
  id: string; scenarioTitle: string; characterName: string;
  status: SessionStatus; updatedAt: string;
};

type TranscriptEntry =
  | { role: "player"; turnId: string; text: string }
  | { role: "gm"; turnId: string; text: string; rolls: PublicRoll[]; complete: boolean };
  // complete가 false면 서술이 끊긴 턴이다

type SessionDetail = {
  summary: SessionSummary;
  state: PlayerVisibleState;
  transcript: TranscriptEntry[];
  pendingNarrationTurnId: string | null;   // 서술을 다시 받아야 하는 턴
};

type SubmitActionRequest = { text: string };

type CredentialStatus = { registered: boolean; maskedKey: string | null };
```

`description` 필드는 U2의 콘텐츠에서 오는 글이며 엔진은 다루지 않는다.

---

## 9. 엔티티 사이의 관계

```text
CharacterRules --+
                 +--> deriveCharacter --> CharacterSheet --+
CharacterInput --+                                         |
                                                           v
ScenarioDeclaration ------------------------------> GameState
                                                           |
Ruling (StateOperation, RulingCheck) ---> resolveRuling ---+--> ResolvedRuling
                                                                    |
                                          +-------------------------+
                                          v                         v
                                 PlayerVisibleState            PublicRoll
```

- `CharacterRules`와 `CharacterInput`에서 `CharacterSheet`가 만들어진다.
- `CharacterSheet`와 `ScenarioDeclaration`에서 시작 `GameState`가 만들어진다.
- `GameState`와 `Ruling`에서 `ResolvedRuling`이 만들어지고, 그 안에 다음 `GameState`가 있다.
- 웹으로 내려가는 것은 `PlayerVisibleState`와 `PublicRoll`뿐이다.
