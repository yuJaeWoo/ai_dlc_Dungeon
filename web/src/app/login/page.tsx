import { Landing } from "@/features/landing/Landing";

// API 서버가 카카오 로그인에 실패했을 때 돌려보내는 주소 (/login?error=1)
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return <Landing notice={params["error"] === undefined ? null : "login_failed"} />;
}
