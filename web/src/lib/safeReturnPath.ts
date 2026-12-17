// 돌아올 주소의 검사 (W-NAV-6, WP-19). 이 서비스 안의 화면 주소만 받는다.

const SCREENS = ["/home", "/characters", "/adventures", "/play/", "/settings/key"];

/** 받을 수 있는 경로면 그대로, 아니면 null. */
export function safeReturnPath(value: string | null | undefined): string | null {
  if (typeof value !== "string" || value.length < 2 || value.length > 200) return null;
  if (!value.startsWith("/")) return null;
  // "//host", "/\host"는 다른 사이트로 읽힌다
  if (value[1] === "/" || value[1] === "\\") return null;
  // 제어 문자와 역슬래시. 브라우저가 지우거나 바꿔 읽는다
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (code < 0x20 || code === 0x7f || char === "\\") return null;
  }
  const path = value.split(/[?#]/)[0] ?? "";
  const known = SCREENS.some((screen) =>
    screen.endsWith("/")
      ? path.startsWith(screen)
      : path === screen || path.startsWith(`${screen}/`),
  );
  return known ? value : null;
}
