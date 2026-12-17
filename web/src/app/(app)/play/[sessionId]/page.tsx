import { PlayScreen } from "@/features/play/PlayScreen";

export default async function Page({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  return <PlayScreen sessionId={sessionId} />;
}
