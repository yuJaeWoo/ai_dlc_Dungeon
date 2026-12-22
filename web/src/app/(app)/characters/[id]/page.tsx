import { CharacterSheetPage } from "@/features/characters/CharacterSheetPage";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CharacterSheetPage characterId={id} />;
}
