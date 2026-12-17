// 콘텐츠 묶음: 룰 문서, 룰 데이터, 시나리오 하나.
//
// 세션은 시작할 때의 묶음을 기록하고 끝날 때까지 그 묶음으로 진행한다 (A-CONTENT-6).

import { createHash } from "node:crypto";

import type { ParsedScenario } from "@aidlc-dungeon/engine";

import { stableJson } from "../common/stable-json.js";
import { parseRulesFile, type ParsedRulesFile } from "./rules-file.js";
import { parseScenarioFile, type ScenarioFile } from "./scenario-file.js";

/** 묶음의 형식이 바뀌면 올린다. 식별자에 들어간다 */
const CONTENT_FORMAT = 1;

/** SRD 5.2.1의 출처 표기. 공식 문서의 문구 그대로다 (A-CONTENT-8). */
export const SRD_ATTRIBUTION =
  'This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.';

export interface ContentSource {
  ruleText: string;
  rulesData: unknown;
  scenario: unknown;
}

export interface ContentBundle extends ParsedRulesFile {
  id: string;
  ruleText: string;
  scenarioFile: ScenarioFile;
  scenario: ParsedScenario;
  /** 저장할 때 쓰는 원래의 값 */
  source: ContentSource;
}

export type BundleResult = { ok: true; value: ContentBundle } | { ok: false; problems: string[] };

/**
 * 내용에서 계산하는 식별자 (AP-20).
 * YAML의 서식과 키의 순서는 영향을 주지 않는다. 내용이 한 글자라도 다르면 식별자가 다르다.
 */
export function contentVersionId(source: ContentSource): string {
  const hash = createHash("sha256");
  for (const part of [
    String(CONTENT_FORMAT),
    source.ruleText,
    stableJson(source.rulesData),
    stableJson(source.scenario),
  ]) {
    hash.update(part);
    hash.update("\u0000");
  }
  return hash.digest("hex").slice(0, 32);
}

/** 룰 문서의 맨 앞(첫 1,000자)에 출처 표기가 있는가 */
function hasAttribution(ruleText: string): boolean {
  return ruleText.slice(0, 1000).includes(SRD_ATTRIBUTION);
}

export function buildBundle(source: ContentSource): BundleResult {
  const problems: string[] = [];
  if (source.ruleText.trim() === "") problems.push("룰 문서: 비어 있다");
  else if (!hasAttribution(source.ruleText)) {
    problems.push("룰 문서: 맨 앞에 SRD 5.2.1의 출처 표기가 없다");
  }
  const rules = parseRulesFile(source.rulesData);
  if (!rules.ok) problems.push(...rules.problems.map((problem) => `룰 데이터: ${problem}`));
  const scenario = parseScenarioFile(source.scenario);
  if (!scenario.ok) problems.push(...scenario.problems.map((problem) => `시나리오: ${problem}`));
  if (!rules.ok || !scenario.ok || problems.length > 0) return { ok: false, problems };

  return {
    ok: true,
    value: {
      ...rules.value,
      id: contentVersionId(source),
      ruleText: source.ruleText,
      scenarioFile: scenario.value.file,
      scenario: scenario.value.scenario,
      source,
    },
  };
}
