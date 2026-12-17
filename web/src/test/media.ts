// 테스트에서 화면의 조건을 바꾼다 (src/test/setup.ts).
import { SETTINGS } from "@/lib/settings";

export const NARROW_QUERY = `(max-width: ${SETTINGS.wideMinWidthPx - 1}px)`;
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function setMedia(query: string, matches: boolean): void {
  (globalThis as unknown as { setMedia: (query: string, matches: boolean) => void }).setMedia(
    query,
    matches,
  );
}
