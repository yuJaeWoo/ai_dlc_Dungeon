import { KeySettings } from "@/features/credential/KeySettings";
import { safeReturnPath } from "@/lib/safeReturnPath";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const from = (await searchParams)["from"];
  // 돌아올 곳은 이 서비스 안의 경로만 받는다 (W-NAV-6)
  return <KeySettings from={safeReturnPath(typeof from === "string" ? from : null)} />;
}
