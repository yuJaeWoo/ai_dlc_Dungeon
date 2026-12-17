// 대표 판정들. 연산 13종과 판정 4종을 모두 한 번 이상 쓴다.

import type { Ruling } from "@aidlc-dungeon/engine";

export const SAMPLE_RULINGS: Record<string, Ruling> = {
  plain: { kind: "allowed", rationale: "살피는 데는 위험이 없다.", operations: [], checks: [] },
  denied: { kind: "denied", rationale: "날개가 없다.", operations: [], checks: [] },
  outOfGame: {
    kind: "out_of_game",
    rationale: "수치를 고쳐 달라는 요구다.",
    operations: [],
    checks: [],
  },
  conditional: {
    kind: "conditional",
    rationale: "소리가 크게 난다.",
    condition: "문을 부수면 늑대가 덤빈다.",
    operations: [{ op: "append_event", text: "문을 부수려면 늑대를 감수해야 한다고 알렸다." }],
    checks: [],
  },
  revised: {
    kind: "allowed",
    rationale: "밧줄을 가지고 있었다. 앞선 판정이 부당했다.",
    revisesTurnId: "turn-1",
    operations: [{ op: "heal", target: { kind: "character" }, amount: 3 }],
    checks: [],
  },
  everyOperation: {
    kind: "allowed",
    rationale: "모든 연산을 쓰는 예시.",
    operations: [
      {
        op: "damage",
        target: { kind: "npc", npcId: "wolf" },
        amount: { dice: "1d6+1", ability: "str" },
      },
      { op: "heal", target: { kind: "character" }, amount: { dice: "1d4" } },
      { op: "spend_resource", resourceId: "second_wind", amount: 1 },
      { op: "rest", kind: "short_rest" },
      { op: "add_item", source: { catalogId: "sack_rope" }, quantity: 1 },
      {
        op: "add_item",
        source: { adhoc: { name: "녹슨 못", description: "굽은 못.", kind: "gear" } },
        quantity: 3,
      },
    ],
    checks: [
      {
        type: "check",
        label: "사다리 오르기",
        ability: "dex",
        proficiency: { kind: "skill", skill: "acrobatics" },
        difficulty: 15,
        mode: "advantage",
        onSuccess: [{ op: "set_location", locationId: "mill_loft" }],
        onFailure: [{ op: "damage", target: { kind: "character" }, amount: { dice: "1d6" } }],
      },
      {
        type: "check",
        label: "독 버티기",
        ability: "con",
        proficiency: { kind: "save" },
        difficulty: 10,
        mode: "normal",
        onSuccess: [],
        onFailure: [{ op: "remove_item", itemId: "item-1", quantity: 1 }],
      },
      {
        type: "attack",
        label: "대검으로 벤다",
        ability: "str",
        targetNpcId: "wolf",
        mode: "normal",
        onSuccess: [
          {
            op: "damage",
            target: { kind: "npc", npcId: "wolf" },
            amount: { weaponItemId: "item-2" },
          },
        ],
        onFailure: [{ op: "meet_npc", npcId: "wolf" }],
      },
      {
        type: "npc_attack",
        label: "늑대가 문다",
        npcId: "wolf",
        attackBonus: 4,
        mode: "disadvantage",
        onSuccess: [{ op: "damage", target: { kind: "character" }, amount: { dice: "1d6+2" } }],
        onFailure: [{ op: "set_attitude", npcId: "wolf", attitude: "unfriendly" }],
      },
    ],
  },
  restOfOperations: {
    kind: "allowed",
    rationale: "나머지 연산을 쓰는 예시.",
    operations: [
      { op: "set_flag", key: "cellar_door", value: "open" },
      { op: "set_flag", key: "captured_once", value: true },
      { op: "level_up", milestoneId: "past_the_wolf" },
    ],
    checks: [
      {
        type: "npc_save",
        label: "늑대가 불길을 피한다",
        npcId: "wolf",
        saveBonus: 2,
        dcAbility: "int",
        mode: "normal",
        onSuccess: [
          { op: "damage", target: { kind: "npc", npcId: "wolf" }, amount: { dice: "2d6" } },
        ],
        onFailure: [
          { op: "damage", target: { kind: "npc", npcId: "wolf" }, amount: { dice: "3d6" } },
          { op: "end_session", endingId: "failed" },
        ],
      },
      {
        type: "check",
        label: "그냥 힘으로",
        ability: "str",
        proficiency: { kind: "none" },
        difficulty: 20,
        mode: "normal",
        onSuccess: [
          {
            op: "add_item",
            source: {
              adhoc: {
                name: "부서진 문짝",
                description: "방패로 쓸 만하다.",
                kind: "shield",
                shield: { bonus: 1 },
              },
            },
            quantity: 1,
          },
          {
            op: "add_item",
            source: {
              adhoc: {
                name: "쇠지레",
                description: "무기로도 쓴다.",
                kind: "weapon",
                weapon: { damage: "1d6", ability: "str" },
              },
            },
            quantity: 1,
          },
          {
            op: "add_item",
            source: {
              adhoc: {
                name: "가죽 조끼",
                description: "낡았다.",
                kind: "armor",
                armor: { category: "light", baseAc: 11, dexCap: null },
              },
            },
            quantity: 1,
          },
        ],
        onFailure: [],
      },
    ],
  },
};
