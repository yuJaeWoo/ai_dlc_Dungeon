// API의 함수들 (frontend-components.md의 W7 표). 화면은 주소를 직접 쓰지 않는다.
import type {
  CharacterDetail,
  CharacterInput,
  CharacterOptions,
  CharacterSummary,
  CredentialStatus,
  Me,
  ScenarioSummary,
  SessionDetail,
  SessionSummary,
} from "@aidlc-dungeon/shared";
import { SETTINGS } from "@/lib/settings";
import { request } from "./http";

const id = (value: string): string => encodeURIComponent(value);

/** 로그인을 시작하는 주소. 화면은 이것을 보통의 링크로 건다 (W-NAV-4) */
export const LOGIN_URL = "/api/auth/kakao/start";

export const getMe = (signal?: AbortSignal) => request<Me>("GET", "/me", { signal });
export const logout = () => request<undefined>("POST", "/auth/logout");

export const getCharacterOptions = (signal?: AbortSignal) =>
  request<CharacterOptions>("GET", "/character-options", { signal });
export const listCharacters = (signal?: AbortSignal) =>
  request<CharacterSummary[]>("GET", "/characters", { signal });
export const getCharacter = (characterId: string, signal?: AbortSignal) =>
  request<CharacterDetail>("GET", `/characters/${id(characterId)}`, { signal });
export const createCharacter = (input: CharacterInput) =>
  request<CharacterDetail>("POST", "/characters", { body: input });
export const chooseCharacterSpells = (characterId: string, spellIds: string[]) =>
  request<CharacterDetail>("POST", `/characters/${id(characterId)}/spells`, {
    body: { spellIds },
  });

export const listScenarios = (signal?: AbortSignal) =>
  request<ScenarioSummary[]>("GET", "/scenarios", { signal });

export const listSessions = (signal?: AbortSignal) =>
  request<SessionSummary[]>("GET", "/sessions", { signal });
export const getSession = (sessionId: string, signal?: AbortSignal) =>
  request<SessionDetail>("GET", `/sessions/${id(sessionId)}`, { signal });
/** GM이 첫 장면을 쓰는 동안 기다린다 (W-ADV-4) */
export const startSession = (characterId: string, scenarioId: string) =>
  request<SessionDetail>("POST", "/sessions", {
    body: { characterId, scenarioId },
    timeoutMs: SETTINGS.longRequestTimeoutMs,
  });
export const deleteSession = (sessionId: string) =>
  request<undefined>("DELETE", `/sessions/${id(sessionId)}`);
export const chooseSessionSpells = (sessionId: string, spellIds: string[]) =>
  request<SessionDetail>("POST", `/sessions/${id(sessionId)}/spells`, { body: { spellIds } });

export const getCredential = (signal?: AbortSignal) =>
  request<CredentialStatus>("GET", "/credential", { signal });
/** 서버가 키를 실제로 확인하는 동안 기다린다 (W-KEY-3) */
export const registerCredential = (apiKey: string) =>
  request<CredentialStatus>("PUT", "/credential", {
    body: { apiKey },
    timeoutMs: SETTINGS.longRequestTimeoutMs,
  });
export const deleteCredential = () => request<CredentialStatus>("DELETE", "/credential");

/** 턴 스트림을 여는 주소 */
export const turnPath = (sessionId: string): string => `/sessions/${id(sessionId)}/turns`;
export const narrationPath = (sessionId: string, turnId: string): string =>
  `/sessions/${id(sessionId)}/turns/${id(turnId)}/narration`;
