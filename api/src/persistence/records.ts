// 저장소가 주고받는 값. Prisma의 타입은 이 폴더 밖으로 나가지 않는다.
// JSON 열은 읽을 때 검사한 값만 담긴다 (AP-19).

import type { GameState } from "@aidlc-dungeon/engine";
import type { CarriedItem, CharacterSheet, SessionStatus } from "@aidlc-dungeon/shared";

import type { TurnRecord } from "../gm/turn-record.js";

export interface UserRecord {
  id: string;
  displayName: string;
}

export interface CharacterRecord {
  id: string;
  ownerId: string;
  adventuresCompleted: number;
  sheet: CharacterSheet;
  items: CarriedItem[];
}

export interface CharacterListRow {
  id: string;
  name: string;
  className: string;
  backgroundName: string;
  level: number;
}

export interface ContentVersionRecord {
  id: string;
  scenarioId: string;
  ruleText: string;
  /** 검사하지 않은 값. 콘텐츠 모듈이 읽을 때 검사한다 (A-CONTENT-9) */
  rulesData: unknown;
  scenario: unknown;
}

/** 턴이 아닌 일의 기록. afterSeq번째 턴 뒤에 놓인다 */
export interface SessionNote {
  afterSeq: number;
  text: string;
}

export interface SessionListRow {
  id: string;
  characterId: string;
  characterName: string;
  scenarioTitle: string;
  status: SessionStatus;
  endingTitle: string | null;
  turnCount: number;
  updatedAt: Date;
}

export interface SessionRecord extends SessionListRow {
  ownerId: string;
  contentVersionId: string;
  endingId: string | null;
  opening: string;
  state: GameState;
  revealedSceneIds: string[];
  notes: SessionNote[];
}

export interface TurnRow {
  id: string;
  seq: number;
  playerText: string;
  narrationHint: string;
  narration: string | null;
  status: "resolved" | "narrated";
  attempts: number;
  record: TurnRecord;
  revealedSceneIds: string[];
}

export interface NewSession {
  id: string;
  ownerId: string;
  characterId: string;
  characterName: string;
  contentVersionId: string;
  scenarioTitle: string;
  opening: string;
  state: GameState;
  revealedSceneIds: string[];
}

/** 턴의 확정으로 한 번에 저장되는 것 (A-TURN-7) */
export interface TurnCommit {
  sessionId: string;
  lockToken: string;
  turn: {
    id: string;
    seq: number;
    playerText: string;
    narrationHint: string;
    attempts: number;
    record: TurnRecord;
    revealedSceneIds: string[];
  };
  session: {
    state: GameState;
    revealedSceneIds: string[];
    status: SessionStatus;
    endingId: string | null;
    endingTitle: string | null;
  };
  /** 결말이면 캐릭터에 반영할 것 (A-CARRY) */
  character: { id: string; sheet: CharacterSheet; items: CarriedItem[] } | null;
}
