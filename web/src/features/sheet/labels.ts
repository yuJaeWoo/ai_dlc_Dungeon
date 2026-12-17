// 정해진 낱말의 한국어 이름. 룰 자료(content/rules/rules-data.yaml)의 이름과 같다.
// 능력치와 기술은 수가 정해진 낱말이라 화면이 이름을 가진다. 클래스, 배경, 주문의 이름은 API가 준다 (W-CHR-1).
import type {
  AbilityId,
  Attitude,
  ItemKind,
  RecoveryKind,
  RollOutcome,
  SkillId,
} from "@aidlc-dungeon/shared";

export const ABILITY_NAME: Record<AbilityId, string> = {
  str: "근력",
  dex: "민첩",
  con: "건강",
  int: "지능",
  wis: "지혜",
  cha: "매력",
};

export const SKILL_NAME: Record<SkillId, string> = {
  athletics: "운동",
  acrobatics: "곡예",
  sleight_of_hand: "손재주",
  stealth: "은신",
  arcana: "비전학",
  history: "역사",
  investigation: "조사",
  nature: "자연",
  religion: "종교",
  animal_handling: "동물 조련",
  insight: "통찰",
  medicine: "의학",
  perception: "감지",
  survival: "생존",
  deception: "기만",
  intimidation: "위협",
  performance: "공연",
  persuasion: "설득",
};

export const ATTITUDE_NAME: Record<Attitude, string> = {
  hostile: "적대",
  unfriendly: "비우호",
  neutral: "중립",
  friendly: "우호",
  allied: "동맹",
};

export const ITEM_KIND_NAME: Record<ItemKind, string> = {
  weapon: "무기",
  armor: "갑옷",
  shield: "방패",
  gear: "도구",
  consumable: "소모품",
};

export const RECOVERY_NAME: Record<RecoveryKind, string> = {
  short_rest: "짧은 휴식에 회복",
  long_rest: "긴 휴식에 회복",
};

/** 성패의 글 (W-ROLL-8) */
export const OUTCOME_NAME: Record<RollOutcome, string> = {
  success: "성공",
  failure: "실패",
  critical_success: "대성공",
  critical_failure: "대실패",
};

export const spellLevelName = (level: number): string => (level === 0 ? "소마법" : `${level}레벨`);
