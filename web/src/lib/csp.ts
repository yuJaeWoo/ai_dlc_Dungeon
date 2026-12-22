// 콘텐츠 보안 정책의 문장과 그 밖의 보안 헤더 (WP-17, WEB-NFR-33~40).
// 문장은 이 함수 하나가 만든다. 테스트가 문장을 확인한다.

export type CspMode = "production" | "development";

/** 요청마다 새로 만든 nonce로 정책의 문장을 만든다. */
export function buildCsp(nonce: string, mode: CspMode): string {
  const dev = mode === "development";
  const directives: [string, string[]][] = [
    ["default-src", ["'none'"]],
    [
      "script-src",
      ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(dev ? ["'unsafe-eval'"] : [])],
    ],
    // 개발 서버의 도구(오류 창, 구석의 배지)는 nonce 없는 <style>을 넣는다. nonce가 문장에 있으면
    // 'unsafe-inline'이 무시되어 그 도구가 스타일 없이 화면 위에 겹친다. 개발에서는 nonce를 뺀다
    ["style-src-elem", dev ? ["'self'", "'unsafe-inline'"] : ["'self'", `'nonce-${nonce}'`]],
    ["style-src-attr", ["'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:"]],
    ["font-src", ["'self'"]],
    ["connect-src", ["'self'", ...(dev ? ["ws:"] : [])]],
    ["manifest-src", ["'self'"]],
    ["worker-src", ["'none'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'none'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
  ];
  return directives.map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}

/** 정책 말고 화면의 응답에 붙이는 헤더. */
export const SECURITY_HEADERS: readonly (readonly [string, string])[] = [
  ["X-Content-Type-Options", "nosniff"],
  ["Referrer-Policy", "strict-origin-when-cross-origin"],
  ["Permissions-Policy", "camera=(), microphone=(), geolocation=()"],
  ["X-Frame-Options", "DENY"],
];

/** 예측할 수 없는 nonce. 요청마다 한 번 부른다. */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
