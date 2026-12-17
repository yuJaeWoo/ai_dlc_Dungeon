// 키의 순서를 고정한 직렬화.
//
// 같은 값은 언제나 같은 글이 된다. 콘텐츠의 식별자(AP-20)와 GM에게 주는 글(AP-9, AP-11)이 여기에 기댄다.
// 표준 직렬화를 쓰므로 따옴표, 역슬래시, 줄바꿈, 제어 문자는 이스케이프된다.

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const item = (value as Record<string, unknown>)[key];
      if (item !== undefined) sorted[key] = sortValue(item);
    }
    return sorted;
  }
  return value;
}

export function stableJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}
