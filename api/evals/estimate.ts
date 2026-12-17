// 실행 전에 보여 주는 값의 어림. 캐시가 전혀 듣지 않는다고 보고 위쪽으로 잡는다.

import type { AppConfig } from "../src/config/config.js";
import type { ContentBundle } from "../src/content/bundle.js";
import { ADJUDICATOR_PROMPT } from "../src/gm/prompts/adjudicator.js";
import { NARRATOR_PROMPT } from "../src/gm/prompts/narrator.js";
import type { Dialogue } from "./dialogue.js";

/** 백만 토큰당 달러 (입력, 출력). 2026-11 기준의 공개 가격이다 */
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
};
const FALLBACK_PRICE: [number, number] = [10, 50];

/** 한글은 글자 하나가 토큰 하나를 넘기도 한다. 넉넉히 잡는다 */
const TOKENS_PER_CHAR = 1.2;

export function estimateCost(
  dialogues: readonly Dialogue[],
  bundle: ContentBundle,
  config: AppConfig,
): { turns: number; upperUsd: number } {
  const turns = dialogues.reduce((sum, dialogue) => sum + dialogue.turns.length, 0);
  const scenarioChars = JSON.stringify(bundle.scenarioFile).length;
  const adjudicatorInput =
    (ADJUDICATOR_PROMPT.length + bundle.ruleText.length + scenarioChars + 4000) * TOKENS_PER_CHAR;
  const narratorInput = (NARRATOR_PROMPT.length + scenarioChars + 3000) * TOKENS_PER_CHAR;
  const [adjIn, adjOut] = PRICES[config.llm.adjudicatorModel] ?? FALLBACK_PRICE;
  const [narIn, narOut] = PRICES[config.llm.narratorModel] ?? FALLBACK_PRICE;
  // 판정은 재요청이 있을 수 있어 턴마다 두 번으로 잡는다
  const perTurn =
    (2 * (adjudicatorInput * adjIn + config.llm.adjudicatorMaxTokens * adjOut) +
      narratorInput * narIn +
      config.llm.narratorMaxTokens * narOut) /
    1_000_000;
  return { turns, upperUsd: turns * perTurn };
}
