// 캐릭터.
import type { ArmorCategory } from "./inventory.js";
import type { AbilityId, HitDie, RecoveryKind, SkillId } from "./primitives.js";

/** 플레이어가 캐릭터를 만들 때 내는 입력. */
export interface CharacterInput {
  name: string;
  classId: string;
  backgroundId: string;
  /** 표준 배열을 하나씩 배치한 결과 */
  abilities: Record<AbilityId, number>;
  /** 배경의 능력치 상승. 배경이 정한 셋 안에서 +2와 +1, 또는 +1씩 셋 (CHAR-11) */
  backgroundBonus: Partial<Record<AbilityId, 1 | 2>>;
  /** 클래스가 허용한 목록에서 고른 기술 */
  classSkills: SkillId[];
  /** 전문화할 기술. 클래스가 허용할 때만 */
  expertise: SkillId[];
  /** 고른 주문. 주문을 쓰는 클래스만 */
  spellIds: string[];
}

/** 횟수 제한 자원. 엔진은 이것이 무엇인지 모르고 수량만 관리한다. */
export interface Resource {
  id: string;
  name: string;
  current: number;
  max: number;
  recoversOn: RecoveryKind;
}

export interface KnownSpell {
  id: string;
  name: string;
  /** 0은 소마법 */
  level: number;
}

export interface CharacterSheet {
  name: string;
  classId: string;
  className: string;
  backgroundId: string;
  backgroundName: string;
  level: number;
  /** 하위 유형. 정해진 레벨에 엔진이 적는다 */
  subclassName: string | null;
  /** 표준 배열에 배경의 상승을 더한 값. 만든 뒤에는 바뀌지 않는다 */
  abilities: Record<AbilityId, number>;
  proficiencyBonus: number;
  skillProficiencies: SkillId[];
  /** 숙련 보너스를 두 배로 받는 기술 */
  expertise: SkillId[];
  saveProficiencies: AbilityId[];
  armorProficiencies: ArmorCategory[];
  castingAbility: AbilityId | null;
  hitDie: HitDie;
  /** 레벨 상승으로만 바뀐다 */
  maxHp: number;
  hp: number;
  resources: Resource[];
  /** 아는 주문. 효과는 룰 문서의 글이다 */
  spells: KnownSpell[];
  /** 레벨이 올라 생겼지만 아직 고르지 않은 주문의 수 */
  pendingSpellPicks: number;
}
