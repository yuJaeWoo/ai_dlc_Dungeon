// 테스트가 쓰는 자료. 실제 룰 자료의 모양을 줄인 것이다.
import type {
  CharacterDetail,
  CharacterOptions,
  CharacterSheet,
  CharacterSummary,
  CredentialStatus,
  PlayerVisibleState,
  PublicRoll,
  ScenarioSummary,
  SessionDetail,
  SessionSummary,
  TranscriptEntry,
} from "@aidlc-dungeon/shared";

export const options: CharacterOptions = {
  standardArray: [15, 14, 13, 12, 10, 8],
  abilities: [
    { id: "str", name: "근력", description: "몸으로 밀고 드는 힘." },
    { id: "dex", name: "민첩", description: "날래고 정확한 몸놀림." },
    { id: "con", name: "건강", description: "버티는 힘." },
    { id: "int", name: "지능", description: "기억하고 추리하는 힘." },
    { id: "wis", name: "지혜", description: "알아차리는 힘." },
    { id: "cha", name: "매력", description: "사람을 움직이는 힘." },
  ],
  skills: [
    { id: "athletics", name: "운동", ability: "str" },
    { id: "acrobatics", name: "곡예", ability: "dex" },
    { id: "stealth", name: "은신", ability: "dex" },
    { id: "arcana", name: "비전학", ability: "int" },
    { id: "history", name: "역사", ability: "int" },
    { id: "perception", name: "감지", ability: "wis" },
    { id: "insight", name: "통찰", ability: "wis" },
  ],
  classes: [
    {
      id: "fighter",
      name: "전사",
      description: "무기와 갑옷에 능하다.",
      hitDie: 10,
      skillChoices: { count: 2, from: ["athletics", "acrobatics", "perception", "history"] },
      expertiseCount: 0,
      spellChoices: null,
      features: [
        { level: 1, name: "재기의 숨결", summary: "숨을 고르고 HP를 회복한다." },
        { level: 2, name: "행동 연쇄", summary: "한 번 더 행동한다." },
      ],
    },
    {
      id: "rogue",
      name: "도적",
      description: "몰래 움직이고 급소를 찌른다.",
      hitDie: 8,
      skillChoices: { count: 2, from: ["acrobatics", "stealth", "perception", "insight"] },
      expertiseCount: 1,
      spellChoices: null,
      features: [{ level: 1, name: "암습", summary: "유리할 때 더 큰 피해를 준다." }],
    },
    {
      id: "wizard",
      name: "마법사",
      description: "주문을 쓴다.",
      hitDie: 6,
      skillChoices: { count: 1, from: ["arcana", "history", "insight"] },
      expertiseCount: 0,
      spellChoices: { cantrips: 1, level1: 2 },
      features: [{ level: 1, name: "주문 시전", summary: "주문을 쓴다." }],
    },
  ],
  backgrounds: [
    {
      id: "soldier",
      name: "군인",
      description: "전장에서 살았다.",
      skillProficiencies: ["athletics"],
      abilityOptions: ["str", "dex", "con"],
    },
    {
      id: "sage",
      name: "학자",
      description: "책 속에서 살았다.",
      skillProficiencies: ["arcana", "history"],
      abilityOptions: ["con", "int", "wis"],
    },
  ],
  spells: [
    {
      id: "fire_bolt",
      name: "화염 화살",
      level: 0,
      classIds: ["wizard"],
      description: "불의 화살을 쏜다.",
    },
    { id: "light", name: "빛", level: 0, classIds: ["wizard"], description: "물건을 빛나게 한다." },
    {
      id: "magic_missile",
      name: "마법 화살",
      level: 1,
      classIds: ["wizard"],
      description: "빗나가지 않는 화살 셋.",
    },
    {
      id: "shield",
      name: "방패",
      level: 1,
      classIds: ["wizard"],
      description: "보이지 않는 방패.",
    },
    { id: "sleep", name: "수면", level: 1, classIds: ["wizard"], description: "잠들게 한다." },
    { id: "fireball", name: "화염구", level: 3, classIds: ["wizard"], description: "크게 터진다." },
    {
      id: "cure",
      name: "상처 치료",
      level: 1,
      classIds: ["cleric"],
      description: "상처를 낫게 한다.",
    },
  ],
};

export function sheet(overrides: Partial<CharacterSheet> = {}): CharacterSheet {
  return {
    name: "아린",
    classId: "wizard",
    className: "마법사",
    backgroundId: "sage",
    backgroundName: "학자",
    level: 1,
    subclassName: null,
    abilities: { str: 8, dex: 14, con: 13, int: 17, wis: 12, cha: 10 },
    proficiencyBonus: 2,
    skillProficiencies: ["arcana", "history", "insight"],
    expertise: [],
    saveProficiencies: ["int", "wis"],
    armorProficiencies: [],
    castingAbility: "int",
    hitDie: 6,
    maxHp: 11,
    hp: 11,
    resources: [
      { id: "slot_1", name: "주문 슬롯 1레벨", current: 2, max: 2, recoversOn: "long_rest" },
    ],
    spells: [
      { id: "fire_bolt", name: "화염 화살", level: 0 },
      { id: "magic_missile", name: "마법 화살", level: 1 },
    ],
    pendingSpellPicks: 0,
    ...overrides,
  };
}

export function visibleState(overrides: Partial<PlayerVisibleState> = {}): PlayerVisibleState {
  return {
    character: sheet(),
    derived: {
      abilityModifiers: { str: -1, dex: 2, con: 1, int: 3, wis: 1, cha: 0 },
      armorClass: 12,
      spellSaveDc: 13,
    },
    inventory: [
      { id: "i1", name: "지팡이", description: "나무 지팡이", kind: "weapon", quantity: 1 },
      { id: "i2", name: "횃불", description: "불을 밝힌다", kind: "gear", quantity: 3 },
    ],
    location: { id: "mill_yard", name: "방앗간 마당" },
    npcs: [{ id: "borin", name: "촌장 보린", attitude: "neutral" }],
    progress: [{ key: "heard_rumor", label: "소문을 들었다", value: true }],
    ended: false,
    ...overrides,
  };
}

export const testRoll: PublicRoll = {
  kind: "test",
  label: "민첩 (곡예) 판정",
  actor: "character",
  actorName: null,
  mode: "advantage",
  dice: [7, 15],
  kept: 15,
  modifier: 4,
  total: 19,
  outcome: "success",
};

export const npcRoll: PublicRoll = {
  kind: "test",
  label: "공격",
  actor: "npc",
  actorName: "늑대",
  mode: "normal",
  dice: [12],
  kept: 12,
  modifier: null,
  total: null,
  outcome: "failure",
};

export const damageRoll: PublicRoll = {
  kind: "amount",
  purpose: "damage",
  sides: 8,
  dice: [5, 3],
  modifier: 2,
  total: 10,
  critical: true,
};

export function summary(overrides: Partial<SessionSummary> = {}): SessionSummary {
  return {
    id: "s1",
    scenarioTitle: "버려진 방앗간",
    characterId: "c1",
    characterName: "아린",
    status: "active",
    endingTitle: null,
    turnCount: 0,
    updatedAt: "2026-12-17T03:00:00.000Z",
    ...overrides,
  };
}

export const opening: TranscriptEntry = {
  role: "opening",
  text: "해가 기울 무렵, 당신은 버려진 방앗간 앞에 선다.",
};

export function sessionDetail(overrides: Partial<SessionDetail> = {}): SessionDetail {
  return {
    summary: summary(),
    transcript: [opening],
    state: visibleState(),
    pendingTurnId: null,
    spellChoice: null,
    ...overrides,
  };
}

export function characterSummary(overrides: Partial<CharacterSummary> = {}): CharacterSummary {
  return {
    id: "c1",
    name: "아린",
    className: "마법사",
    backgroundName: "학자",
    level: 1,
    activeSessionId: null,
    ...overrides,
  };
}

export function characterDetail(overrides: Partial<CharacterDetail> = {}): CharacterDetail {
  const state = visibleState();
  return {
    id: "c1",
    sheet: state.character,
    derived: state.derived,
    items: [{ item: { name: "지팡이", description: "나무 지팡이", kind: "weapon" }, quantity: 1 }],
    activeSessionId: null,
    adventuresCompleted: 2,
    spellChoice: null,
    ...overrides,
  };
}

export const scenario: ScenarioSummary = {
  id: "abandoned-mill",
  title: "버려진 방앗간",
  summary: "마을 사람들이 사라진 방앗간을 살핀다.",
  estimatedMinutes: 40,
};

export const noKey: CredentialStatus = { registered: false, masked: null, source: "none" };
export const userKey: CredentialStatus = {
  registered: true,
  masked: "sk-ant-…1234",
  source: "user",
};
export const serverKey: CredentialStatus = {
  registered: false,
  masked: null,
  source: "environment",
};
