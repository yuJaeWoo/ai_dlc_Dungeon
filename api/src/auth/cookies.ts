// 쿠키를 읽고 쓴다. 쓰는 속성이 정해져 있어 직접 다룬다 (AP-14).

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  for (const part of (header ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index <= 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name !== "" && !(name in cookies)) cookies[name] = value;
  }
  return cookies;
}

export interface CookieOptions {
  maxAgeMs: number;
  secure: boolean;
  path?: string;
}

/** HttpOnly, SameSite=Lax, 도메인 지정 없음. maxAgeMs가 0이면 지운다. */
export function serializeCookie(name: string, value: string, options: CookieOptions): string {
  const parts = [
    `${name}=${value}`,
    `Path=${options.path ?? "/"}`,
    `Max-Age=${Math.floor(options.maxAgeMs / 1000)}`,
    "HttpOnly",
    "SameSite=Lax",
  ];
  if (options.secure) parts.push("Secure");
  return parts.join("; ");
}
