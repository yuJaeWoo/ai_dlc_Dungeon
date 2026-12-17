// 캐릭터 목록 (W4l).
"use client";

import Link from "next/link";
import { useCharacters } from "@/api/queries";
import { LinkButton } from "@/ui/Button";
import { LoadFailure } from "@/ui/LoadFailure";
import { PageTitle } from "@/ui/PageTitle";
import { Skeleton } from "@/ui/Spinner";

export function CharacterList() {
  const characters = useCharacters();
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle title="캐릭터" />
        <LinkButton href="/characters/new" variant="primary">
          새 캐릭터
        </LinkButton>
      </div>
      {characters.status === "loading" ? <Skeleton /> : null}
      {characters.status === "failed" ? (
        <LoadFailure error={characters.error} onRetry={characters.retry} />
      ) : null}
      {characters.status === "ready" && characters.data.length === 0 ? (
        <p className="text-muted">아직 캐릭터가 없습니다. 첫 캐릭터를 만들어 보세요.</p>
      ) : null}
      {characters.status === "ready" && characters.data.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {characters.data.map((character) => (
            <li key={character.id} className="rounded-lg border border-line bg-surface p-4">
              <Link
                href={`/characters/${encodeURIComponent(character.id)}`}
                className="text-lg font-semibold text-accent underline-offset-2 hover:underline"
              >
                {character.name}
              </Link>
              <p className="text-muted">
                {character.className} · {character.backgroundName} · {character.level}레벨
              </p>
              {character.activeSessionId === null ? null : (
                <p className="mt-2">
                  <Link
                    href={`/play/${encodeURIComponent(character.activeSessionId)}`}
                    className="inline-flex min-h-11 items-center text-accent underline"
                  >
                    모험 중 — 이어 하기
                  </Link>
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </main>
  );
}
