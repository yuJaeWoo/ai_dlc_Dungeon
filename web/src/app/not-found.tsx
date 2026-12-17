import { LinkButton } from "@/ui/Button";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">찾을 수 없습니다</h1>
      <p className="text-muted">주소가 바뀌었거나 없는 화면입니다.</p>
      <div>
        <LinkButton href="/">처음으로</LinkButton>
      </div>
    </main>
  );
}
