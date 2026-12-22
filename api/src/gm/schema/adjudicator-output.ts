// 판정자의 출력 (AP-8).
//
// LLM에게는 손으로 쓴 JSON Schema를 준다. 필드마다 언제 쓰고 무엇을 넣는지 설명이 있다.
// 구조화된 출력이 받지 않는 제약(수의 범위, 문자열 길이)은 넣지 않는다. 그 검사는 아래의 Zod 스키마와 엔진이 한다.
// 두 스키마가 어긋나지 않는지는 테스트가 묶는다 (test/unit/adjudicator-schema.test.ts).

import { rulingSchema, type Ruling } from "@aidlc-dungeon/engine";
import { z } from "zod";

type Json = Record<string, unknown>;

const str = (description: string): Json => ({ type: "string", description });
const int = (description: string): Json => ({ type: "integer", description });
const oneOf = (values: readonly (string | number)[], description: string): Json => ({
  enum: [...values],
  description,
});
const object = (
  properties: Json,
  optional: readonly string[] = [],
  description?: string,
): Json => ({
  type: "object",
  ...(description === undefined ? {} : { description }),
  properties,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
  additionalProperties: false,
});
const tagged = (
  tag: string,
  value: string,
  description: string,
  properties: Json,
  optional: readonly string[] = [],
): Json => object({ [tag]: { const: value }, ...properties }, optional, description);

const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
const SKILLS = [
  "athletics",
  "acrobatics",
  "sleight_of_hand",
  "stealth",
  "arcana",
  "history",
  "investigation",
  "nature",
  "religion",
  "animal_handling",
  "insight",
  "medicine",
  "perception",
  "survival",
  "deception",
  "intimidation",
  "performance",
  "persuasion",
] as const;

const ability = (description: string): Json => oneOf(ABILITIES, description);

const hpTarget: Json = {
  description: "누구의 HP인가",
  anyOf: [
    tagged("kind", "character", "플레이어의 캐릭터", {}),
    tagged("kind", "npc", "NPC", { npcId: str("NPC의 id") }),
  ],
};

const amount: Json = {
  description:
    "피해량 또는 회복량. 정해진 수면 정수, 굴려야 하면 주사위 식, 캐릭터가 가진 무기의 피해면 그 무기를 가리킨다. 주사위는 코드가 굴린다. 직접 굴린 결과를 정수로 넣지 않는다.",
  anyOf: [
    int("정해진 수. 0 이상"),
    object(
      {
        dice: str(
          '주사위 식. "NdS", "NdS+K", "NdS-K" 꼴. S는 4, 6, 8, 10, 12, 20 가운데 하나. 예: "2d6+2"',
        ),
        ability: ability(
          "이 능력치의 수정치를 더한다. 캐릭터의 주문이나 능력이 수정치를 더하라고 할 때만 쓴다",
        ),
      },
      ["ability"],
      "굴려서 정하는 양",
    ),
    object(
      {
        weaponItemId: str("캐릭터 소지품의 무기 id. 그 무기의 피해 식과 능력치 수정치로 계산된다"),
      },
      [],
      "무기의 피해",
    ),
  ],
};

const itemSpec: Json = object(
  {
    name: str("물건의 이름"),
    description: str("한 문장의 설명"),
    kind: oneOf(
      ["weapon", "armor", "shield", "gear", "consumable"],
      "종류. 무기나 갑옷이 아니면 gear 또는 consumable",
    ),
    weapon: object(
      {
        damage: str('피해의 주사위 식. 예: "1d6"'),
        ability: oneOf(
          ["str", "dex", "finesse"],
          "공격에 쓰는 능력치. finesse는 근력과 민첩 가운데 높은 쪽",
        ),
      },
      [],
      "kind가 weapon일 때만",
    ),
    armor: object(
      {
        category: oneOf(["light", "medium", "heavy"], "갑옷의 분류"),
        baseAc: int("기본 방어도"),
        dexCap: {
          type: ["integer", "null"],
          description: "민첩 수정치의 상한. 상한이 없으면 null, 민첩을 더하지 않으면 0",
        },
      },
      [],
      "kind가 armor일 때만",
    ),
    shield: object({ bonus: int("방어도 보너스") }, [], "kind가 shield일 때만"),
  },
  ["weapon", "armor", "shield"],
  "시나리오에 선언되지 않은, 즉석에서 생긴 물건",
);

const operation: Json = {
  description:
    "게임 상태를 바꾸는 연산 하나. 수치와 상태의 변화는 모두 연산으로 낸다. 연산으로 내지 않은 변화는 일어나지 않은 것이다.",
  anyOf: [
    tagged("op", "damage", "HP를 깎는다", { target: hpTarget, amount }),
    tagged("op", "heal", "HP를 회복시킨다", { target: hpTarget, amount }),
    tagged(
      "op",
      "spend_resource",
      "캐릭터의 횟수 제한 자원(주문 슬롯, 클래스 능력)을 쓴다. 자원을 쓰는 능력이나 주문에는 반드시 함께 낸다",
      {
        resourceId: str("캐릭터 시트의 자원 id"),
        amount: int("쓰는 수. 보통 1"),
      },
    ),
    tagged(
      "op",
      "rest",
      "휴식한다. 그 휴식으로 돌아오는 자원이 채워지고, 긴 휴식이면 HP도 가득 찬다",
      {
        kind: oneOf(["short_rest", "long_rest"], "짧은 휴식 또는 긴 휴식"),
      },
    ),
    tagged("op", "add_item", "캐릭터가 물건을 얻는다", {
      source: {
        description: "시나리오에 선언된 물건이면 catalogId, 아니면 즉석에서 만든 명세",
        anyOf: [
          object({ catalogId: str("쓸 수 있는 이름 목록에 있는 물건의 id") }),
          object({ adhoc: itemSpec }),
        ],
      },
      quantity: int("수량. 1 이상"),
    }),
    tagged("op", "remove_item", "캐릭터가 물건을 잃거나 써 버린다", {
      itemId: str("캐릭터 소지품의 id"),
      quantity: int("수량. 1 이상, 가진 수 이하"),
    }),
    tagged("op", "set_location", "캐릭터가 다른 장소로 간다", {
      locationId: str("쓸 수 있는 이름 목록에 있는 장소의 id"),
    }),
    tagged(
      "op",
      "meet_npc",
      "캐릭터가 NPC를 처음 만나거나 알아본다. 상태 패널에 그 NPC가 보이게 된다",
      { npcId: str("NPC의 id") },
    ),
    tagged("op", "set_attitude", "NPC의 태도가 바뀐다", {
      npcId: str("NPC의 id"),
      attitude: oneOf(["hostile", "unfriendly", "neutral", "friendly", "allied"], "새 태도"),
    }),
    tagged("op", "set_flag", "시나리오의 표지를 바꾼다. 실제로 그 일이 일어났을 때만 쓴다", {
      key: str("쓸 수 있는 이름 목록에 있는 표지의 key"),
      value: {
        description: "그 표지가 가질 수 있는 값",
        anyOf: [{ type: "boolean" }, { type: "integer" }, { type: "string" }],
      },
    }),
    tagged(
      "op",
      "append_event",
      "뒤에 영향을 줄 사실을 사건 기록에 남긴다. 새로 드러난 사실, 약속, 넘어짐 같은 이어지는 상태, 선제권의 결과",
      {
        text: str("한두 문장. 200자 이하"),
      },
    ),
    tagged(
      "op",
      "level_up",
      "캐릭터의 레벨을 하나 올린다. 레벨 상승 지점의 조건이 채워진 턴에 한 번만 쓴다",
      {
        milestoneId: str("쓸 수 있는 이름 목록에 있는 레벨 상승 지점의 id"),
      },
    ),
    tagged(
      "op",
      "end_session",
      "모험을 끝낸다. 결말의 조건이 채워졌을 때만 쓴다. 이 연산 뒤의 것은 적용되지 않는다",
      {
        endingId: str("결말의 id"),
      },
    ),
  ],
};

const operationRef: Json = { $ref: "#/$defs/operation" };
const branch = (description: string): Json => ({ type: "array", description, items: operationRef });
const mode: Json = oneOf(
  ["normal", "advantage", "disadvantage"],
  "상황이 유리하면 advantage, 불리하면 disadvantage. 난이도를 바꾸는 대신 이것을 쓴다",
);
const label: Json = str(
  '화면에 보일 굴림의 이름. 예: "지하실 문 부수기". 난이도와 수치를 쓰지 않는다. 60자 이하',
);
const branches = {
  onSuccess: branch("성공했을 때만 적용할 연산. 4개 이하"),
  onFailure: branch(
    "실패했을 때만 적용할 연산. 4개 이하. 실패해도 달라질 것이 없다면 애초에 굴리지 않는다",
  ),
};

const check: Json = {
  description:
    "주사위로 가리는 일 하나. 결과가 불확실하고 실패에 의미가 있을 때만 쓴다. d20은 코드가 굴린다.",
  anyOf: [
    tagged("type", "check", "캐릭터의 능력 판정 또는 내성 굴림", {
      label,
      ability: ability("쓰는 능력치"),
      proficiency: {
        description: "숙련을 어떻게 더할지",
        anyOf: [
          tagged("kind", "none", "숙련 없이 능력치만", {}),
          tagged("kind", "skill", "기술 판정. 캐릭터가 그 기술에 숙련이면 코드가 보너스를 더한다", {
            skill: oneOf(SKILLS, "기술"),
          }),
          tagged(
            "kind",
            "save",
            "내성 굴림. 캐릭터가 그 능력치의 내성에 숙련이면 코드가 보너스를 더한다",
            {},
          ),
        ],
      },
      difficulty: oneOf(
        [5, 10, 15, 20, 25, 30],
        "난이도. 5 아주 쉬움, 10 쉬움, 15 보통, 20 어려움, 25 아주 어려움, 30 거의 불가능",
      ),
      mode,
      ...branches,
    }),
    tagged(
      "type",
      "attack",
      "캐릭터가 NPC를 공격한다. NPC의 방어도와 겨룬다. 눈이 20이면 치명타로 onSuccess의 피해 주사위가 두 배가 된다",
      {
        label,
        ability: ability("공격에 쓰는 능력치. 무기면 그 무기의 능력치, 주문이면 주문 능력치"),
        targetNpcId: str("공격받는 NPC의 id"),
        mode,
        ...branches,
      },
    ),
    tagged("type", "npc_attack", "NPC가 캐릭터를 공격한다. 캐릭터의 방어도와 겨룬다", {
      label,
      npcId: str("공격하는 NPC의 id"),
      attackBonus: int("그 NPC의 공격 보너스. 시나리오의 전투 지침에 있는 수치"),
      mode,
      ...branches,
    }),
    tagged(
      "type",
      "npc_save",
      "NPC가 캐릭터의 주문이나 능력에 내성 굴림을 한다. onSuccess는 NPC가 버텼을 때, onFailure는 버티지 못했을 때다",
      {
        label,
        npcId: str("내성 굴림을 하는 NPC의 id"),
        saveBonus: int("그 NPC의 내성 보너스. 시나리오의 전투 지침에 있는 수치"),
        dcAbility: ability("난이도를 정하는 캐릭터의 능력치. 주문이면 주문 능력치"),
        mode,
        ...branches,
      },
    ),
  ],
};

const ruling: Json = object(
  {
    kind: oneOf(
      ["allowed", "conditional", "denied", "out_of_game"],
      "allowed: 되는 일이다(굴림이 있을 수 있다). conditional: 조건이나 대가가 있어 지금은 진행하지 않고 조건을 알린다. denied: 이야기 안에서 불가능하다. out_of_game: 게임 밖의 요구다",
    ),
    rationale: str(
      "내부 근거. 적용한 룰, 난이도를 그렇게 본 이유. 플레이어에게 보이지 않는다. 500자 이하",
    ),
    condition: str(
      "kind가 conditional일 때만 넣는다. 플레이어가 받아들여야 할 조건이나 대가. 그 밖에는 넣지 않는다",
    ),
    operations: {
      type: "array",
      description:
        "주사위와 무관하게 적용할 연산. 판정보다 먼저 적용된다. 6개 이하. denied와 out_of_game에서는 비운다",
      items: operationRef,
    },
    checks: {
      type: "array",
      description: "차례로 굴릴 판정. 4개 이하. allowed에서만 쓴다",
      items: check,
    },
    revisesTurnId: str(
      "플레이어의 이의 제기를 받아 앞선 판정을 다시 본 턴이면, 그 앞선 턴의 id. 그 밖에는 넣지 않는다",
    ),
  },
  ["condition", "revisesTurnId"],
  "판정. 코드가 규칙에 맞는지 검사한 뒤 적용한다",
);

/** LLM에게 주는 출력 형식 */
export const ADJUDICATOR_OUTPUT_JSON_SCHEMA: Json = {
  ...object({
    ruling,
    narrationHint: str(
      "서술자에게 전할 이야기 속 이유. 무슨 일이 왜 그렇게 됐는지, 거절이면 그 이유와 할 수 있는 다른 길. 수치, 주사위, 난이도, 룰의 이름, 아직 드러나지 않은 비밀을 쓰지 않는다. 300자 이하",
    ),
  }),
  $defs: { operation },
};

/** narrationHint를 받아 주는 길이의 끝. 알려 주는 길이(300자)의 두 배다 */
export const NARRATION_HINT_HARD_LIMIT = 600;

/** API의 모양 검사. 판정의 내용은 엔진이 다시 검사한다 */
export const adjudicatorOutputSchema = z.strictObject({
  ruling: rulingSchema,
  // LLM에게는 300자 이하로 쓰라고 한다. 글자 수를 정확히 맞추지는 못하므로 조금 넘은 것으로
  // 판정 전체를 돌려보내지 않는다(다시 묻는 값이 든다). 받지 않는 것은 두 배를 넘는 것이다
  narrationHint: z.string().min(1).max(NARRATION_HINT_HARD_LIMIT),
});

export interface AdjudicatorOutput {
  ruling: Ruling;
  narrationHint: string;
}

/** 넣지 말라고 한 선택 필드가 빈 값으로 왔으면 뺀다. 그 밖에는 손대지 않는다. */
export function normalizeOutput(raw: unknown): unknown {
  if (raw === null || typeof raw !== "object") return raw;
  const output = raw as Record<string, unknown>;
  const rawRuling = output["ruling"];
  if (rawRuling === null || typeof rawRuling !== "object") return raw;
  const optional = new Set(["condition", "revisesTurnId"]);
  const cleaned = Object.fromEntries(
    Object.entries(rawRuling).filter(
      ([key, value]) => !(optional.has(key) && (value === null || value === "")),
    ),
  );
  return { ...output, ruling: cleaned };
}

export type ParsedOutput =
  { ok: true; output: AdjudicatorOutput } | { ok: false; problems: string[] };

export function parseAdjudicatorOutput(raw: unknown): ParsedOutput {
  const parsed = adjudicatorOutputSchema.safeParse(normalizeOutput(raw));
  if (parsed.success) return { ok: true, output: parsed.data };
  return {
    ok: false,
    problems: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
  };
}
