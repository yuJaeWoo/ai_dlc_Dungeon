// 홈 (W5h). 할 일과 카드 셋. 세 목록은 따로 불러오고 따로 실패한다.
"use client";

import type { CharacterSummary, CredentialStatus, SessionSummary } from "@aidlc-dungeon/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { useCharacters, useCredential, useSessions, type Loaded } from "@/api/queries";
import { LoadFailure } from "@/ui/LoadFailure";
import { PageTitle } from "@/ui/PageTitle";
import { Skeleton } from "@/ui/Spinner";
import { todosFor } from "./todos";

const LINK = "inline-flex min-h-11 items-center text-accent underline underline-offset-2";

function Card<T>({
  title,
  more,
  state,
  children,
}: {
  title: string;
  more: { href: string; label: string };
  state: Loaded<T>;
  children: (data: T) => ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-2 rounded-lg border border-line bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Link href={more.href} className={LINK}>
          {more.label}
        </Link>
      </div>
      {state.status === "loading" ? <Skeleton lines={2} /> : null}
      {state.status === "failed" ? <LoadFailure error={state.error} onRetry={state.retry} /> : null}
      {state.status === "ready" ? children(state.data) : null}
    </section>
  );
}

export function AdventureCard({ sessions }: { sessions: SessionSummary[] }) {
  const active = sessions
    .filter((session) => session.status === "active")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 3);
  if (active.length === 0) return <p className="text-muted">진행 중인 모험이 없습니다.</p>;
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {active.map((session) => (
        <li key={session.id}>
          <Link href={`/play/${encodeURIComponent(session.id)}`} className={LINK}>
            {session.scenarioTitle}
          </Link>
          <span className="text-muted">
            {" "}
            · {session.characterName} · {session.turnCount}턴
          </span>
        </li>
      ))}
    </ul>
  );
}

export function CharacterCard({ characters }: { characters: CharacterSummary[] }) {
  if (characters.length === 0) {
    return <p className="text-muted">아직 캐릭터가 없습니다. 첫 캐릭터를 만들어 보세요.</p>;
  }
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {characters.slice(0, 3).map((character) => (
        <li key={character.id}>
          <Link href={`/characters/${encodeURIComponent(character.id)}`} className={LINK}>
            {character.name}
          </Link>
          <span className="text-muted">
            {" "}
            · {character.className} · {character.level}레벨
            {character.activeSessionId === null ? "" : " · 모험 중"}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function KeyCard({ credential }: { credential: CredentialStatus }) {
  if (credential.source === "user") {
    return (
      <p>
        등록됨 <span className="tabular text-muted">{credential.masked}</span>
      </p>
    );
  }
  if (credential.source === "environment") return <p>서버에 설정된 키로 진행합니다.</p>;
  return <p className="text-muted">등록된 키가 없습니다.</p>;
}

export function Home() {
  const characters = useCharacters();
  const sessions = useSessions();
  const credential = useCredential();
  // 셋 다 받은 뒤에만 할 일을 그린다. 없는 것을 있는 것처럼 보이지 않게 하려는 것이다
  const todos =
    characters.status === "ready" && sessions.status === "ready" && credential.status === "ready"
      ? todosFor(credential.data, characters.data.length, sessions.data.length)
      : [];
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-5 p-5">
      <PageTitle title="홈" />
      {todos.length === 0 ? null : (
        <section aria-label="할 일" className="rounded-lg border border-accent bg-surface p-4">
          <h2 className="text-lg font-semibold">할 일</h2>
          <ul className="m-0 mt-1 flex list-none flex-col p-0">
            {todos.map((todo) => (
              <li key={todo.key}>
                <Link href={todo.href} className={LINK}>
                  {todo.text}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Card title="모험" more={{ href: "/adventures", label: "모두 보기" }} state={sessions}>
        {(data) => <AdventureCard sessions={data} />}
      </Card>
      <Card title="캐릭터" more={{ href: "/characters", label: "모두 보기" }} state={characters}>
        {(data) => <CharacterCard characters={data} />}
      </Card>
      <Card title="API 키" more={{ href: "/settings/key", label: "설정" }} state={credential}>
        {(data) => <KeyCard credential={data} />}
      </Card>
    </main>
  );
}
