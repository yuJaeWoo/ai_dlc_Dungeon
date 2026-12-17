/** 클래스 이름을 이어 붙인다. 거짓인 것은 뺀다. */
export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter((part): part is string => typeof part === "string" && part !== "").join(" ");
}
