// 색의 값 (WP-11). src/styles/globals.css의 @theme과 같아야 한다. 테스트가 대조한다.

export const COLORS = {
  bg: "#12151c",
  surface: "#1b202a",
  raised: "#242a36",
  ink: "#e8dfc8",
  muted: "#a9a391",
  accent: "#4fd1c5",
  "on-accent": "#0b1f1d",
  success: "#6fcf8e",
  failure: "#f0787a",
  warning: "#e5b567",
  edge: "#6b7689",
  line: "#2c3340",
} as const;

export type ColorName = keyof typeof COLORS;

/** 입체 주사위의 색 (Q3=B): 상아색 바탕에 검은 숫자 */
export const DICE_COLORS = { face: "#efe6d0", numeral: "#1a1a1a", edge: "#b9ad8c" } as const;

/** 글자가 놓이는 면 */
export const SURFACES: readonly ColorName[] = ["bg", "surface", "raised"];
/** 글자로 쓰는 색. 어느 면 위에서도 4.5:1을 넘어야 한다 (WEB-NFR-23) */
export const TEXT_COLORS: readonly ColorName[] = [
  "ink",
  "muted",
  "accent",
  "success",
  "failure",
  "warning",
];

/** 값이 바뀐 자리를 강조할 때 바탕에 섞는 강조색의 몫. globals.css의 highlight-fade와 같아야 한다 */
export const HIGHLIGHT_MIX = 0.12;

/** 두 색을 섞는다. ratio는 뒤의 색의 몫이다 */
export function mixColors(base: string, tint: string, ratio: number): string {
  const channel = (hex: string, index: number): number => parseInt(hex.slice(index, index + 2), 16);
  return `#${[1, 3, 5]
    .map((index) =>
      Math.round(channel(base, index) * (1 - ratio) + channel(tint, index) * ratio)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}
