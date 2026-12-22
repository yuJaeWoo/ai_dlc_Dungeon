// 테스트용으로 작게 만든 룰과 시나리오. 실제 콘텐츠는 U2에서 쓴다.

export const RULES_DATA = {
  standardArray: [15, 14, 13, 12, 10, 8],
  classes: [
    {
      id: "fighter",
      name: "전사",
      hitDie: 10,
      saveProficiencies: ["str", "con"],
      armorProficiencies: ["light", "medium", "heavy", "shield"],
      castingAbility: null,
      skillChoices: {
        count: 2,
        from: [
          "acrobatics",
          "animal_handling",
          "athletics",
          "history",
          "insight",
          "intimidation",
          "perception",
          "survival",
        ],
      },
      expertiseCount: 0,
      spellChoices: null,
      startingItems: [
        {
          item: {
            name: "장검",
            description: "잘 벼린 한손검",
            kind: "weapon",
            weapon: { damage: "1d8", ability: "str" },
          },
          quantity: 1,
        },
        {
          item: {
            name: "사슬 갑옷",
            description: "무거운 사슬 갑옷",
            kind: "armor",
            armor: { category: "heavy", baseAc: 16, dexCap: 0 },
          },
          quantity: 1,
        },
        {
          item: { name: "방패", description: "나무 방패", kind: "shield", shield: { bonus: 2 } },
          quantity: 1,
        },
      ],
      subclass: { id: "champion", name: "챔피언", level: 3 },
      levels: [
        {
          level: 1,
          resources: [{ id: "second_wind", name: "재기의 바람", max: 1, recoversOn: "short_rest" }],
          spellPicks: 0,
          maxSpellLevel: 0,
        },
        {
          level: 2,
          resources: [
            { id: "second_wind", name: "재기의 바람", max: 1, recoversOn: "short_rest" },
            { id: "action_surge", name: "행동 연쇄", max: 1, recoversOn: "short_rest" },
          ],
          spellPicks: 0,
          maxSpellLevel: 0,
        },
        {
          level: 3,
          resources: [
            { id: "second_wind", name: "재기의 바람", max: 1, recoversOn: "short_rest" },
            { id: "action_surge", name: "행동 연쇄", max: 1, recoversOn: "short_rest" },
          ],
          spellPicks: 0,
          maxSpellLevel: 0,
        },
      ],
    },
    {
      id: "rogue",
      name: "도적",
      hitDie: 8,
      saveProficiencies: ["dex", "int"],
      armorProficiencies: ["light"],
      castingAbility: null,
      skillChoices: {
        count: 4,
        from: [
          "acrobatics",
          "athletics",
          "deception",
          "insight",
          "intimidation",
          "investigation",
          "perception",
          "performance",
          "persuasion",
          "sleight_of_hand",
          "stealth",
        ],
      },
      expertiseCount: 2,
      spellChoices: null,
      startingItems: [
        {
          item: {
            name: "소검",
            description: "가볍고 빠른 검",
            kind: "weapon",
            weapon: { damage: "1d6", ability: "finesse" },
          },
          quantity: 1,
        },
        {
          item: {
            name: "가죽 갑옷",
            description: "부드러운 가죽 갑옷",
            kind: "armor",
            armor: { category: "light", baseAc: 11, dexCap: null },
          },
          quantity: 1,
        },
      ],
      subclass: { id: "thief", name: "도둑", level: 3 },
      levels: [
        {
          level: 1,
          resources: [],
          spellPicks: 0,
          maxSpellLevel: 0,
        },
        {
          level: 2,
          resources: [],
          spellPicks: 0,
          maxSpellLevel: 0,
        },
        {
          level: 3,
          resources: [],
          spellPicks: 0,
          maxSpellLevel: 0,
        },
      ],
    },
    {
      id: "wizard",
      name: "마법사",
      hitDie: 6,
      saveProficiencies: ["int", "wis"],
      armorProficiencies: [],
      castingAbility: "int",
      skillChoices: {
        count: 2,
        from: ["arcana", "history", "insight", "investigation", "medicine", "religion"],
      },
      expertiseCount: 0,
      spellChoices: { cantrips: 2, level1: 2 },
      startingItems: [
        {
          item: {
            name: "지팡이",
            description: "떡갈나무 지팡이",
            kind: "weapon",
            weapon: { damage: "1d6", ability: "str" },
          },
          quantity: 1,
        },
        { item: { name: "주문책", description: "가죽 장정의 주문책", kind: "gear" }, quantity: 1 },
      ],
      subclass: { id: "evoker", name: "방출술사", level: 3 },
      levels: [
        {
          level: 1,
          resources: [
            { id: "spell_slot_1", name: "1레벨 주문 슬롯", max: 2, recoversOn: "long_rest" },
          ],
          spellPicks: 0,
          maxSpellLevel: 1,
        },
        {
          level: 2,
          resources: [
            { id: "spell_slot_1", name: "1레벨 주문 슬롯", max: 3, recoversOn: "long_rest" },
          ],
          spellPicks: 1,
          maxSpellLevel: 1,
        },
        {
          level: 3,
          resources: [
            { id: "spell_slot_1", name: "1레벨 주문 슬롯", max: 4, recoversOn: "long_rest" },
            { id: "spell_slot_2", name: "2레벨 주문 슬롯", max: 2, recoversOn: "long_rest" },
          ],
          spellPicks: 1,
          maxSpellLevel: 2,
        },
      ],
    },
    {
      id: "cleric",
      name: "성직자",
      hitDie: 8,
      saveProficiencies: ["wis", "cha"],
      armorProficiencies: ["light", "medium", "shield"],
      castingAbility: "wis",
      skillChoices: {
        count: 2,
        from: ["history", "insight", "medicine", "persuasion", "religion"],
      },
      expertiseCount: 0,
      spellChoices: { cantrips: 1, level1: 2 },
      startingItems: [
        {
          item: {
            name: "철퇴",
            description: "묵직한 철퇴",
            kind: "weapon",
            weapon: { damage: "1d6", ability: "str" },
          },
          quantity: 1,
        },
        {
          item: {
            name: "비늘 갑옷",
            description: "비늘 모양 철판 갑옷",
            kind: "armor",
            armor: { category: "medium", baseAc: 14, dexCap: 2 },
          },
          quantity: 1,
        },
        {
          item: { name: "방패", description: "나무 방패", kind: "shield", shield: { bonus: 2 } },
          quantity: 1,
        },
      ],
      subclass: { id: "life_domain", name: "생명 권역", level: 3 },
      levels: [
        {
          level: 1,
          resources: [
            { id: "spell_slot_1", name: "1레벨 주문 슬롯", max: 2, recoversOn: "long_rest" },
          ],
          spellPicks: 0,
          maxSpellLevel: 1,
        },
        {
          level: 2,
          resources: [
            { id: "spell_slot_1", name: "1레벨 주문 슬롯", max: 3, recoversOn: "long_rest" },
            { id: "channel_divinity", name: "신성 변환", max: 1, recoversOn: "short_rest" },
          ],
          spellPicks: 1,
          maxSpellLevel: 1,
        },
        {
          level: 3,
          resources: [
            { id: "spell_slot_1", name: "1레벨 주문 슬롯", max: 4, recoversOn: "long_rest" },
            { id: "spell_slot_2", name: "2레벨 주문 슬롯", max: 2, recoversOn: "long_rest" },
            { id: "channel_divinity", name: "신성 변환", max: 1, recoversOn: "short_rest" },
          ],
          spellPicks: 1,
          maxSpellLevel: 2,
        },
      ],
    },
  ],
  backgrounds: [
    {
      id: "soldier",
      name: "병사",
      skillProficiencies: ["athletics", "intimidation"],
      abilityOptions: ["dex", "con", "cha"],
      startingItems: [
        { item: { name: "금화", description: "닳은 금화", kind: "gear" }, quantity: 10 },
      ],
    },
    {
      id: "scholar",
      name: "학자",
      skillProficiencies: ["arcana", "history"],
      abilityOptions: ["str", "wis", "cha"],
      startingItems: [
        { item: { name: "잉크와 깃펜", description: "필기 도구", kind: "gear" }, quantity: 1 },
      ],
    },
  ],
  spells: [
    { id: "fire_bolt", name: "화염 화살", level: 0, classIds: ["wizard"] },
    { id: "light", name: "빛", level: 0, classIds: ["wizard", "cleric"] },
    { id: "mage_hand", name: "마법사의 손", level: 0, classIds: ["wizard"] },
    { id: "sacred_flame", name: "신성한 불꽃", level: 0, classIds: ["cleric"] },
    { id: "magic_missile", name: "마법 화살", level: 1, classIds: ["wizard"] },
    { id: "burning_hands", name: "불타는 손길", level: 1, classIds: ["wizard"] },
    { id: "shield_spell", name: "방패 주문", level: 1, classIds: ["wizard"] },
    { id: "sleep", name: "수면", level: 1, classIds: ["wizard"] },
    { id: "misty_step", name: "안개 걸음", level: 2, classIds: ["wizard"] },
    { id: "web", name: "거미줄", level: 2, classIds: ["wizard"] },
    { id: "cure_wounds", name: "상처 치료", level: 1, classIds: ["cleric"] },
    { id: "healing_word", name: "치유의 단어", level: 1, classIds: ["cleric"] },
    { id: "aid", name: "원조", level: 2, classIds: ["cleric"] },
    { id: "bless", name: "축복", level: 1, classIds: ["cleric"] },
    { id: "guiding_bolt", name: "인도하는 화살", level: 1, classIds: ["cleric"] },
  ],
};

export const SCENARIO_DATA = {
  id: "abandoned_mill",
  startLocationId: "mill_ground",
  locations: [
    { id: "mill_ground", name: "방앗간 1층" },
    { id: "mill_loft", name: "방앗간 다락" },
    { id: "mill_far_side", name: "들보 건너편" },
    { id: "cellar", name: "지하실" },
  ],
  npcs: [
    {
      id: "wolf",
      name: "굶주린 늑대",
      initialAttitude: "hostile",
      combat: { maxHp: 11, armorClass: 13 },
    },
    { id: "miller", name: "방앗간지기 노인", initialAttitude: "neutral", combat: null },
    {
      id: "herbalist",
      name: "약초꾼",
      initialAttitude: "friendly",
      combat: { maxHp: 4, armorClass: 10 },
    },
  ],
  flags: [
    {
      key: "herbalist_rescued",
      label: "약초꾼 구출",
      visible: true,
      type: { kind: "boolean" },
      initial: false,
    },
    {
      key: "alarm",
      label: "경계 수준",
      visible: false,
      type: { kind: "number", min: 0, max: 3 },
      initial: 0,
    },
    {
      key: "cellar_door",
      label: "지하실 문",
      visible: true,
      type: { kind: "enum", values: ["locked", "open", "broken"] },
      initial: "locked",
    },
  ],
  items: [
    {
      catalogId: "old_rope",
      item: { name: "낡은 밧줄", description: "닳았지만 쓸 만한 밧줄", kind: "gear" },
    },
    {
      catalogId: "cellar_key",
      item: { name: "지하실 열쇠", description: "녹슨 열쇠", kind: "gear" },
    },
    {
      catalogId: "healing_potion",
      item: { name: "치유 물약", description: "붉은 액체가 든 병", kind: "consumable" },
    },
    {
      catalogId: "silver_dagger",
      item: {
        name: "은 단검",
        description: "은으로 만든 단검",
        kind: "weapon",
        weapon: { damage: "1d4", ability: "finesse" },
      },
    },
  ],
  milestones: ["wolf_slain"],
  endings: ["rescued", "fled"],
};

export const INPUTS = {
  fighter: {
    name: "서진",
    classId: "fighter",
    backgroundId: "soldier",
    abilities: { str: 15, dex: 12, con: 14, int: 8, wis: 13, cha: 10 },
    // 수정치가 바뀌지 않는 배분: 민첩 13, 건강 15, 매력 11
    backgroundBonus: { dex: 1, con: 1, cha: 1 },
    classSkills: ["perception", "survival"],
    expertise: [],
    spellIds: [],
  },
  rogue: {
    name: "하늘",
    classId: "rogue",
    backgroundId: "soldier",
    abilities: { str: 8, dex: 15, con: 13, int: 12, wis: 10, cha: 14 },
    // 건강 15, 매력 15
    backgroundBonus: { con: 2, cha: 1 },
    classSkills: ["stealth", "acrobatics", "perception", "deception"],
    expertise: ["stealth", "perception"],
    spellIds: [],
  },
  wizard: {
    name: "민준",
    classId: "wizard",
    backgroundId: "scholar",
    abilities: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 },
    // 수정치가 바뀌지 않는 배분: 근력 9, 지혜 13, 매력 11
    backgroundBonus: { str: 1, wis: 1, cha: 1 },
    classSkills: ["investigation", "insight"],
    expertise: [],
    spellIds: ["fire_bolt", "light", "magic_missile", "burning_hands"],
  },
  cleric: {
    name: "유나",
    classId: "cleric",
    backgroundId: "scholar",
    abilities: { str: 13, dex: 8, con: 14, int: 10, wis: 15, cha: 12 },
    backgroundBonus: { str: 1, wis: 1, cha: 1 },
    classSkills: ["insight", "medicine"],
    expertise: [],
    spellIds: ["sacred_flame", "cure_wounds", "bless"],
  },
} as const;

export type ClassKey = keyof typeof INPUTS;
