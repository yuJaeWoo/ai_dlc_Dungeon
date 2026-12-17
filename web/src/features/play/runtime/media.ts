// 화면의 조건을 읽는 한 곳: 폭, 움직임 줄이기 (WP-12, WP-13, WP-15).
"use client";

import { useSyncExternalStore } from "react";
import { SETTINGS } from "@/lib/settings";

export const NARROW_QUERY = `(max-width: ${SETTINGS.wideMinWidthPx - 1}px)`;
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export const matches = (query: string): boolean =>
  typeof window !== "undefined" && window.matchMedia(query).matches;

/** 조건이 바뀔 때 부른다. 돌려주는 함수로 그만 듣는다. */
export function watchMedia(query: string, onChange: () => void): () => void {
  const list = window.matchMedia(query);
  list.addEventListener("change", onChange);
  return () => {
    list.removeEventListener("change", onChange);
  };
}

function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => watchMedia(query, onChange),
    () => matches(query),
    () => false,
  );
}

/** 1024px 미만인가. 탭의 역할을 붙일지를 정한다 */
export const useIsNarrow = (): boolean => useMedia(NARROW_QUERY);
export const useReducedMotion = (): boolean => useMedia(REDUCED_MOTION_QUERY);
