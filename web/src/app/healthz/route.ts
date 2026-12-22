// 컨테이너의 상태 확인 (WEB-NFR-64). API를 거치지 않는다.
export const dynamic = "force-dynamic";

export function GET(): Response {
  return new Response("ok", { status: 200, headers: { "Cache-Control": "no-store" } });
}
