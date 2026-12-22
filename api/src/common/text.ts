// 이름처럼 한 줄이어야 하는 글에서 제어 문자와 줄바꿈을 공백으로 바꾼다 (A-CHR-3).

// 제어 문자를 찾는 것이 이 식의 목적이다
// eslint-disable-next-line no-control-regex
const CONTROL = new RegExp("[\\u0000-\\u001f\\u007f-\\u009f\\u2028\\u2029]+", "g");

export function singleLine(value: string): string {
  return value.replace(CONTROL, " ").trim();
}
