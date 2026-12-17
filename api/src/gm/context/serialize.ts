// GM에게 주는 값의 직렬화 (AP-11).
//
// 플레이어가 쓴 글과 플레이어가 정한 이름은 언제나 JSON 값으로 들어간다.
// 표준 직렬화가 따옴표, 역슬래시, 줄바꿈, 제어 문자를 이스케이프하므로 값이 구획 밖으로 나올 수 없다.

import { stableJson } from "../../common/stable-json.js";

/** 제목이 붙은 구획 하나. 본문은 JSON 한 줄이다 */
export function dataSection(title: string, value: unknown): string {
  return `## ${title}\n${stableJson(value)}`;
}

/** 작성자가 쓴 신뢰하는 글(룰 문서, 시나리오)의 구획. 그대로 넣는다 */
export function proseSection(title: string, body: string): string {
  return `## ${title}\n${body.trim()}`;
}
