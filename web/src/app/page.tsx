import { Landing } from "@/features/landing/Landing";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  return <Landing notice={params["expired"] === "1" ? "expired" : null} />;
}
