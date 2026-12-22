// 받아 둔 자료의 이름과 요청 (WP-7). 화면은 이 파일의 것만 쓴다.
"use client";

import {
  QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useCallback, useState } from "react";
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
import { isRetryable, toUiError, type UiError } from "@/lib/ui-error";
import * as api from "./endpoints";

export const KEYS = {
  me: ["me"] as const,
  credential: ["credential"] as const,
  characterOptions: ["characterOptions"] as const,
  characters: ["characters"] as const,
  character: (id: string) => ["character", id] as const,
  scenarios: ["scenarios"] as const,
  sessions: ["sessions"] as const,
};

/** 읽기는 서버에 닿지 못했을 때만 한 번 다시 한다. 바꾸는 요청은 다시 하지 않는다 (WEB-NFR-61). */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 0,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => failureCount < 1 && isRetryable(toUiError(error)),
        retryDelay: 1000,
      },
      mutations: { retry: false },
    },
  });
}

/** 화면이 쓰는 불러오기의 세 상태 (domain-entities.md 2장) */
export type Loaded<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  | { status: "failed"; error: UiError; retry: () => void };

function toLoaded<T>(result: UseQueryResult<T>): Loaded<T> {
  // 새 것이 오기 전까지는 앞서 받은 것을 보여 준다
  if (result.data !== undefined) return { status: "ready", data: result.data };
  if (result.isError) {
    return {
      status: "failed",
      error: toUiError(result.error),
      retry: () => {
        void result.refetch();
      },
    };
  }
  return { status: "loading" };
}

export const useMe = (): Loaded<Me> =>
  toLoaded(
    useQuery({ queryKey: KEYS.me, queryFn: ({ signal }) => api.getMe(signal), retry: false }),
  );
export const useCredential = (): Loaded<CredentialStatus> =>
  toLoaded(
    useQuery({ queryKey: KEYS.credential, queryFn: ({ signal }) => api.getCredential(signal) }),
  );
export const useCharacterOptions = (): Loaded<CharacterOptions> =>
  toLoaded(
    useQuery({
      queryKey: KEYS.characterOptions,
      queryFn: ({ signal }) => api.getCharacterOptions(signal),
      staleTime: Infinity,
    }),
  );
export const useCharacters = (): Loaded<CharacterSummary[]> =>
  toLoaded(
    useQuery({ queryKey: KEYS.characters, queryFn: ({ signal }) => api.listCharacters(signal) }),
  );
export const useCharacter = (id: string): Loaded<CharacterDetail> =>
  toLoaded(
    useQuery({
      queryKey: KEYS.character(id),
      queryFn: ({ signal }) => api.getCharacter(id, signal),
    }),
  );
export const useScenarios = (): Loaded<ScenarioSummary[]> =>
  toLoaded(
    useQuery({
      queryKey: KEYS.scenarios,
      queryFn: ({ signal }) => api.listScenarios(signal),
      staleTime: Infinity,
    }),
  );
export const useSessions = (): Loaded<SessionSummary[]> =>
  toLoaded(
    useQuery({ queryKey: KEYS.sessions, queryFn: ({ signal }) => api.listSessions(signal) }),
  );

/** 세션이 생기거나 사라지거나 끝났을 때 낡는 것들 */
export function sessionChangeKeys(): QueryKey[] {
  return [KEYS.sessions, KEYS.characters, ["character"]];
}

/** 무효 규칙을 한곳에서 부른다 (WP-7의 표). */
export function useInvalidate() {
  const client = useQueryClient();
  return {
    sessionsChanged: () => {
      for (const queryKey of sessionChangeKeys()) void client.invalidateQueries({ queryKey });
    },
    sessionsList: () => void client.invalidateQueries({ queryKey: KEYS.sessions }),
    character: (id: string) => void client.invalidateQueries({ queryKey: KEYS.character(id) }),
    credential: () => void client.invalidateQueries({ queryKey: KEYS.credential }),
    signedOut: () => {
      client.clear();
    },
  };
}

export function useCreateCharacter() {
  const client = useQueryClient();
  return useMutation<CharacterDetail, unknown, CharacterInput>({
    mutationFn: (input) => api.createCharacter(input),
    onSuccess: (detail) => {
      client.setQueryData(KEYS.character(detail.id), detail);
      void client.invalidateQueries({ queryKey: KEYS.characters });
    },
  });
}

export function useChooseCharacterSpells(characterId: string) {
  const client = useQueryClient();
  return useMutation<CharacterDetail, unknown, string[]>({
    mutationFn: (spellIds) => api.chooseCharacterSpells(characterId, spellIds),
    onSuccess: (detail) => {
      client.setQueryData(KEYS.character(characterId), detail);
      void client.invalidateQueries({ queryKey: KEYS.characters });
    },
  });
}

export function useStartSession() {
  const client = useQueryClient();
  return useMutation<SessionDetail, unknown, { characterId: string; scenarioId: string }>({
    mutationFn: ({ characterId, scenarioId }) => api.startSession(characterId, scenarioId),
    onSettled: () => {
      for (const queryKey of sessionChangeKeys()) void client.invalidateQueries({ queryKey });
    },
  });
}

export function useDeleteSession() {
  const client = useQueryClient();
  return useMutation<undefined, unknown, string>({
    mutationFn: (sessionId) => api.deleteSession(sessionId),
    onSettled: () => {
      for (const queryKey of sessionChangeKeys()) void client.invalidateQueries({ queryKey });
    },
  });
}

/**
 * 키 등록. 입력한 키가 도구의 기록에 남지 않도록 "바꾸는 요청"의 보관소를 거치지 않는다 (W-KEY-2).
 * 키는 요청을 보내는 동안의 인자로만 있다.
 */
export function useRegisterCredential() {
  const client = useQueryClient();
  const [pending, setPending] = useState(false);
  const run = useCallback(
    async (apiKey: string): Promise<CredentialStatus> => {
      setPending(true);
      try {
        const status = await api.registerCredential(apiKey);
        client.setQueryData(KEYS.credential, status);
        return status;
      } finally {
        setPending(false);
      }
    },
    [client],
  );
  return { pending, run };
}

export function useDeleteCredential() {
  const client = useQueryClient();
  return useMutation<CredentialStatus, unknown, undefined>({
    mutationFn: () => api.deleteCredential(),
    onSuccess: (status) => {
      client.setQueryData(KEYS.credential, status);
    },
  });
}

export function useLogout() {
  const client = useQueryClient();
  return useMutation<undefined, unknown, undefined>({
    mutationFn: () => api.logout(),
    onSuccess: () => {
      client.clear();
    },
  });
}
