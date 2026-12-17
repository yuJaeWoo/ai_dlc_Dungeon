// 저장소에 든 실제 콘텐츠를 읽는다. 테스트는 제품의 콘텐츠로 돈다.

import { readFileSync } from "node:fs";

import { parse } from "yaml";

import { buildBundle, type ContentBundle, type ContentSource } from "../../src/content/bundle.js";

export const CONTENT_DIR = new URL("../../../content/", import.meta.url).pathname;

export function loadSource(): ContentSource {
  return {
    ruleText: readFileSync(`${CONTENT_DIR}rules/rule-text.md`, "utf8"),
    rulesData: parse(readFileSync(`${CONTENT_DIR}rules/rules-data.yaml`, "utf8")) as unknown,
    scenario: parse(readFileSync(`${CONTENT_DIR}scenarios/abandoned-mill.yaml`, "utf8")) as unknown,
  };
}

export function loadBundle(): ContentBundle {
  const built = buildBundle(loadSource());
  if (!built.ok) throw new Error(built.problems.join("\n"));
  return built.value;
}

/** 깊은 복사본을 고쳐 돌려준다. */
export function mutated<T>(value: T, change: (draft: T) => void): T {
  const draft = structuredClone(value);
  change(draft);
  return draft;
}
