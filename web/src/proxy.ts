// 요청을 받는 맨 앞. 두 가지를 한다.
//  1. /api/* 를 API 서버로 넘긴다. 본문을 읽지 않는다 (WP-18)
//  2. 화면의 응답에 nonce와 콘텐츠 보안 정책을 붙인다 (WP-17)
import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, createNonce, SECURITY_HEADERS } from "@/lib/csp";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/api/")) {
    // API_ORIGIN은 서버가 뜰 때의 환경에서 읽는다. 빌드에 굳지 않는다 (V-2)
    const origin = process.env.API_ORIGIN ?? "http://localhost:3001";
    return NextResponse.rewrite(new URL(pathname + search, origin));
  }

  const nonce = createNonce();
  const csp = buildCsp(
    nonce,
    process.env.NODE_ENV === "development" ? "development" : "production",
  );

  // Next.js는 요청 헤더의 정책에서 nonce를 읽어 자기 스크립트에 붙인다
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  for (const [name, value] of SECURITY_HEADERS) response.headers.set(name, value);
  return response;
}

export const config = {
  // 정적 파일은 건너뛴다. 정책은 문서의 응답에만 필요하다
  matcher: ["/((?!_next/static|_next/image|favicon.ico|healthz).*)"],
};
