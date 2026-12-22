"use client";

import { Button, LinkButton } from "@/ui/Button";

// 화면을 그리다 실패했을 때 (WEB-NFR-58). 오류의 내용은 화면에 싣지 않는다.
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-semibold">화면을 보여 주지 못했습니다</h1>
      <p className="text-muted">문제가 생겼습니다. 다시 시도해 주세요.</p>
      <div className="flex gap-2">
        <Button variant="primary" onClick={reset}>
          다시 시도
        </Button>
        <LinkButton href="/home">홈으로</LinkButton>
      </div>
    </main>
  );
}
