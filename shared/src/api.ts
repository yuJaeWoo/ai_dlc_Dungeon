// 요청과 응답의 형태.
import type { CharacterInput, CharacterSheet } from "./character.js";
import type { SessionStatus } from "./events.js";
import type { ItemSpec } from "./inventory.js";
import type { AbilityId, SkillId } from "./primitives.js";
import type { PlayerVisibleState, PublicRoll } from "./visible.js";

/** 화면에 보여 줄 클래스 특성의 한 줄 설명. */
export interface FeatureText {
  level: number;
  name: string;
  summary: string;
}

/** 캐릭터 만들기 화면이 받는 선택지. */
export interface CharacterOptions {
  standardArray: number[];
  abilities: { id: AbilityId; name: string; description: string }[];
  skills: { id: SkillId; name: string; ability: AbilityId }[];
  classes: {
    id: string;
    name: string;
    description: string;
    hitDie: number;
    skillChoices: { count: number; from: SkillId[] };
    expertiseCount: number;
    spellChoices: { cantrips: number; level1: number } | null;
    features: FeatureText[];
  }[];
  backgrounds: {
    id: string;
    name: string;
    description: string;
    skillProficiencies: SkillId[];
    abilityOptions: AbilityId[];
  }[];
  spells: { id: string; name: string; level: number; classIds: string[]; description: string }[];
}

export type CreateCharacterRequest = CharacterInput;

export interface CharacterSummary {
  id: string;
  name: string;
  className: string;
  backgroundName: string;
  level: number;
  /** 모험 중이면 그 세션 */
  activeSessionId: string | null;
}

/** 모험에 가지고 들어갈 소지품. */
export interface CarriedItem {
  item: ItemSpec;
  quantity: number;
}

export interface SpellChoiceOffer {
  /** 고를 수 있는 수 */
  picks: number;
  maxSpellLevel: number;
  /** 아직 모르는 주문 가운데 고를 수 있는 것 */
  candidates: { id: string; name: string; level: number; description: string }[];
}

export interface ChooseSpellsRequest {
  spellIds: string[];
}

export interface CharacterDetail {
  id: string;
  sheet: CharacterSheet;
  derived: PlayerVisibleState["derived"];
  items: CarriedItem[];
  activeSessionId: string | null;
  adventuresCompleted: number;
  spellChoice: SpellChoiceOffer | null;
}

/** 입력 검증 오류. */
export interface FieldError {
  field: string;
  message: string;
}

export interface ScenarioSummary {
  id: string;
  title: string;
  summary: string;
  estimatedMinutes: number;
}

export interface StartSessionRequest {
  characterId: string;
  scenarioId: string;
}

export interface SessionSummary {
  id: string;
  scenarioTitle: string;
  characterId: string;
  characterName: string;
  status: SessionStatus;
  endingTitle: string | null;
  turnCount: number;
  updatedAt: string;
}

export type TranscriptEntry =
  /** 첫 장면의 서술 */
  | { role: "opening"; text: string }
  | { role: "player"; turnId: string; text: string }
  | {
      role: "gm";
      turnId: string;
      text: string;
      rolls: PublicRoll[];
      /** false면 서술이 끊긴 턴이다 */
      complete: boolean;
    }
  /** 턴이 아닌 일의 기록. 예: 주문 고르기 */
  | { role: "note"; text: string };

export interface SessionDetail {
  summary: SessionSummary;
  transcript: TranscriptEntry[];
  state: PlayerVisibleState;
  /** 서술을 다시 받아야 하는 턴 */
  pendingTurnId: string | null;
  spellChoice: SpellChoiceOffer | null;
}

export interface SubmitActionRequest {
  /** 다듬은 뒤 1자 이상 500자 이하 */
  text: string;
}

export interface RegisterCredentialRequest {
  apiKey: string;
}

export interface CredentialStatus {
  registered: boolean;
  /** 가린 형태. 예: "sk-ant-…ab12" */
  masked: string | null;
  source: "user" | "environment" | "none";
}

export interface Me {
  id: string;
  displayName: string;
}

export const API_ERROR_CODES = [
  "unauthenticated",
  "not_found",
  "invalid_input",
  "limit_reached",
  "rate_limited",
  "key_missing",
  "key_invalid",
  "character_busy",
  "character_incompatible",
  "session_completed",
  "turn_in_progress",
  "narration_pending",
  "nothing_to_resume",
  "no_spell_choice",
  "gm_unavailable",
  "internal",
] as const;
export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/** 요청이 거절될 때의 응답. */
export interface ApiError {
  code: ApiErrorCode;
  /** 화면에 보여 줄 수 있는 한국어 안내 */
  message: string;
  /** 입력 검증 오류일 때 */
  fields?: FieldError[];
}
