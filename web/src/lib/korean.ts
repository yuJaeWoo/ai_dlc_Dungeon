// 한국어의 표기: 받침에 따른 조사, 날짜 (W-CHANGE-2).

const HANGUL_START = 0xac00;
const HANGUL_END = 0xd7a3;

/** 마지막 글자의 받침. 한글이 아니면 null, 받침이 없으면 0, ㄹ이면 8 */
function finalConsonant(word: string): number | null {
  const last = word.trim().at(-1);
  if (last === undefined) return null;
  const code = last.charCodeAt(0);
  if (code < HANGUL_START || code > HANGUL_END) return null;
  return (code - HANGUL_START) % 28;
}

export type Particle = "을를" | "으로" | "이가" | "은는";

const FORMS: Record<Particle, { closed: string; open: string; unknown: string }> = {
  을를: { closed: "을", open: "를", unknown: "을(를)" },
  으로: { closed: "으로", open: "로", unknown: "(으)로" },
  이가: { closed: "이", open: "가", unknown: "이(가)" },
  은는: { closed: "은", open: "는", unknown: "은(는)" },
};

/** 낱말 뒤에 붙일 조사를 고른다. 한글이 아니면 두 가지를 함께 적은 꼴을 쓴다. */
export function particle(word: string, kind: Particle): string {
  const final = finalConsonant(word);
  const forms = FORMS[kind];
  if (final === null) return forms.unknown;
  // "으로"는 받침이 ㄹ이면 "로"다
  if (kind === "으로" && final === 8) return forms.open;
  return final === 0 ? forms.open : forms.closed;
}

/** 낱말에 조사를 붙인다. */
export function withParticle(word: string, kind: Particle): string {
  return `${word}${particle(word, kind)}`;
}

/** 부호를 붙인 수. 수정치를 적을 때 쓴다. */
export function signed(value: number): string {
  return value >= 0 ? `+${value}` : `−${Math.abs(value)}`;
}

/** "12월 17일 오후 3:05" 꼴의 날짜. 읽을 수 없으면 빈 글. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}
