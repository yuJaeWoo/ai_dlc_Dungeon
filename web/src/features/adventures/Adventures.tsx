// 모험 (W5). 진행 중, 새 모험 시작, 끝난 모험 (W-ADV-1 ~ 7).
"use client";

import type {
  CharacterSummary,
  CredentialStatus,
  ScenarioSummary,
  SessionSummary,
} from "@aidlc-dungeon/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  useCharacters,
  useCredential,
  useDeleteSession,
  useScenarios,
  useSessions,
  useStartSession,
} from "@/api/queries";
import { formatDateTime } from "@/lib/korean";
import { putSessionHandoff } from "@/lib/sessionHandoff";
import { errorText, toUiError, type UiError } from "@/lib/ui-error";
import { Button, LinkButton } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { LoadFailure } from "@/ui/LoadFailure";
import { Notice } from "@/ui/Notice";
import { PageTitle } from "@/ui/PageTitle";
import { Skeleton, Spinner } from "@/ui/Spinner";

const LINK = "inline-flex min-h-11 items-center text-accent underline underline-offset-2";
const CARD =
  "flex min-h-11 cursor-pointer flex-col gap-1 rounded-lg border border-line bg-surface p-3 has-checked:border-accent has-checked:bg-raised has-disabled:cursor-not-allowed has-disabled:opacity-60";
const BOX = "size-5 accent-(--color-accent)";

const byRecent = (a: SessionSummary, b: SessionSummary): number =>
  b.updatedAt.localeCompare(a.updatedAt);

export function SessionRow({
  session,
  onDelete,
}: {
  session: SessionSummary;
  onDelete: () => void;
}) {
  const active = session.status === "active";
  const when = formatDateTime(session.updatedAt);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-surface p-4">
      <div>
        <p className="text-lg font-semibold">{session.scenarioTitle}</p>
        <p className="text-muted">
          {session.characterName} · {session.turnCount}턴{when === "" ? "" : ` · ${when}`}
        </p>
        {active || session.endingTitle === null ? null : <p>결말: {session.endingTitle}</p>}
      </div>
      <div className="flex gap-2">
        <LinkButton
          href={`/play/${encodeURIComponent(session.id)}`}
          variant={active ? "primary" : "secondary"}
        >
          {active ? "이어 하기" : "다시 읽기"}
        </LinkButton>
        <Button variant="danger" onClick={onDelete} aria-label={`${session.scenarioTitle} 지우기`}>
          지우기
        </Button>
      </div>
    </li>
  );
}

/** 시작 버튼이 눌리지 않는 까닭 (W-ADV-3). 없으면 null */
export function startBlocker(
  credential: CredentialStatus,
  characters: CharacterSummary[],
): { text: string; href: string; link: string } | null {
  if (credential.source === "none") {
    return { text: "API 키를 먼저 등록해 주세요.", href: "/settings/key", link: "API 키 설정으로" };
  }
  if (characters.length === 0) {
    return {
      text: "캐릭터를 먼저 만들어 주세요.",
      href: "/characters/new",
      link: "캐릭터 만들기로",
    };
  }
  if (characters.every((character) => character.activeSessionId !== null)) {
    return {
      text: "모든 캐릭터가 모험 중입니다. 새 캐릭터를 만들거나 진행 중인 모험을 끝내 주세요.",
      href: "/characters/new",
      link: "캐릭터 만들기로",
    };
  }
  return null;
}

interface DeleteConfirm {
  session: SessionSummary;
  error: UiError | null;
}

export function Adventures() {
  const sessions = useSessions();
  const scenarios = useScenarios();
  const characters = useCharacters();
  const credential = useCredential();
  const start = useStartSession();
  const remove = useDeleteSession();
  const router = useRouter();

  const [scenarioChoice, setScenarioChoice] = useState<string | null>(null);
  const [characterId, setCharacterId] = useState<string | null>(null);
  const [startError, setStartError] = useState<UiError | null>(null);
  const [confirm, setConfirm] = useState<DeleteConfirm | null>(null);

  // 시나리오가 하나뿐이면 골라 둔다
  const scenarioId =
    scenarioChoice ??
    (scenarios.status === "ready" && scenarios.data.length === 1
      ? (scenarios.data[0]?.id ?? null)
      : null);

  if (start.isPending) {
    // 화면 전체가 기다리는 화면이다. 상호작용이 없다 (W-ADV-4)
    return (
      <main className="flex min-h-[70dvh] flex-col items-center justify-center gap-4 p-6 text-center">
        <PageTitle title="모험을 준비하는 중">GM이 첫 장면을 준비하고 있습니다</PageTitle>
        <p className="text-muted">길면 수십 초가 걸립니다.</p>
        <Spinner label="준비하는 중" />
      </main>
    );
  }

  const blocker =
    credential.status === "ready" && characters.status === "ready"
      ? startBlocker(credential.data, characters.data)
      : null;
  const ready =
    credential.status === "ready" && characters.status === "ready" && scenarios.status === "ready";
  const canStart = ready && blocker === null && scenarioId !== null && characterId !== null;

  const begin = (): void => {
    if (!canStart) return;
    setStartError(null);
    start.mutate(
      { characterId, scenarioId },
      {
        onSuccess: (detail) => {
          putSessionHandoff(detail);
          router.push(`/play/${encodeURIComponent(detail.summary.id)}`);
        },
        onError: (thrown) => {
          const failure = toUiError(thrown);
          // 고른 것은 남는다. 다만 바빠진 캐릭터는 다시 고르게 한다 (W-ADV-5)
          if (failure.code === "character_busy") setCharacterId(null);
          setStartError(failure);
        },
      },
    );
  };

  const active =
    sessions.status === "ready"
      ? sessions.data.filter((s) => s.status === "active").sort(byRecent)
      : [];
  const done =
    sessions.status === "ready"
      ? sessions.data.filter((s) => s.status === "completed").sort(byRecent)
      : [];

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 p-5">
      <PageTitle title="모험" />

      <section aria-labelledby="active-heading" className="flex flex-col gap-3">
        <h2 id="active-heading" className="text-xl font-semibold">
          진행 중
        </h2>
        {sessions.status === "loading" ? <Skeleton lines={2} /> : null}
        {sessions.status === "failed" ? (
          <LoadFailure error={sessions.error} onRetry={sessions.retry} />
        ) : null}
        {sessions.status === "ready" && active.length === 0 ? (
          <p className="text-muted">진행 중인 모험이 없습니다.</p>
        ) : null}
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {active.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              onDelete={() => {
                setConfirm({ session, error: null });
              }}
            />
          ))}
        </ul>
      </section>

      <section aria-labelledby="new-heading" className="flex flex-col gap-4">
        <h2 id="new-heading" className="text-xl font-semibold">
          새 모험 시작
        </h2>
        {startError === null ? null : (
          <Notice
            tone="error"
            action={
              startError.code === "key_missing" || startError.code === "key_invalid" ? (
                <Link href="/settings/key" className={LINK}>
                  API 키 설정으로
                </Link>
              ) : startError.code === "gm_unavailable" || startError.network ? (
                <Button onClick={begin} disabled={!canStart}>
                  다시 시도
                </Button>
              ) : undefined
            }
          >
            {errorText(startError)}
          </Notice>
        )}

        {scenarios.status === "loading" ? <Skeleton lines={2} /> : null}
        {scenarios.status === "failed" ? (
          <LoadFailure error={scenarios.error} onRetry={scenarios.retry} />
        ) : null}
        {scenarios.status === "ready" ? (
          <ScenarioChoice
            scenarios={scenarios.data}
            value={scenarioId}
            onChange={setScenarioChoice}
          />
        ) : null}

        {characters.status === "loading" ? <Skeleton lines={2} /> : null}
        {characters.status === "failed" ? (
          <LoadFailure error={characters.error} onRetry={characters.retry} />
        ) : null}
        {characters.status === "ready" && characters.data.length > 0 ? (
          <CharacterChoice
            characters={characters.data}
            value={characterId}
            onChange={setCharacterId}
          />
        ) : null}
        {credential.status === "failed" ? (
          <LoadFailure error={credential.error} onRetry={credential.retry} />
        ) : null}

        <div className="flex flex-col gap-2">
          <div>
            <Button
              variant="primary"
              disabled={!canStart}
              onClick={begin}
              aria-describedby="start-reason"
            >
              새 모험 시작
            </Button>
          </div>
          <p id="start-reason" className="text-muted">
            {blocker !== null ? (
              <>
                {blocker.text}{" "}
                <Link href={blocker.href} className={LINK}>
                  {blocker.link}
                </Link>
              </>
            ) : !ready ? (
              ""
            ) : scenarioId === null ? (
              "시나리오를 골라 주세요."
            ) : characterId === null ? (
              "캐릭터를 골라 주세요."
            ) : (
              "GM이 첫 장면을 쓰는 데 길면 수십 초가 걸립니다."
            )}
          </p>
        </div>
      </section>

      {done.length === 0 ? null : (
        <section aria-labelledby="done-heading" className="flex flex-col gap-3">
          <h2 id="done-heading" className="text-xl font-semibold">
            끝난 모험
          </h2>
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {done.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                onDelete={() => {
                  setConfirm({ session, error: null });
                }}
              />
            ))}
          </ul>
        </section>
      )}

      <DeleteSessionDialog
        confirm={confirm}
        deleting={remove.isPending}
        onClose={() => {
          setConfirm(null);
        }}
        onConfirm={() => {
          if (confirm === null) return;
          const target = confirm.session;
          remove.mutate(target.id, {
            onSuccess: () => {
              setConfirm(null);
            },
            onError: (thrown) => {
              const failure = toUiError(thrown);
              // 이미 지워진 것이면 닫는다
              if (failure.code === "not_found") setConfirm(null);
              else setConfirm({ session: target, error: failure });
            },
          });
        }}
      />
    </main>
  );
}

function ScenarioChoice({
  scenarios,
  value,
  onChange,
}: {
  scenarios: ScenarioSummary[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  if (scenarios.length === 0)
    return <p className="text-muted">지금은 고를 수 있는 시나리오가 없습니다.</p>;
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-1 font-semibold">시나리오</legend>
      {scenarios.map((scenario) => (
        <label key={scenario.id} className={CARD}>
          <span className="flex items-center gap-3">
            <input
              type="radio"
              name="scenario"
              className={BOX}
              checked={value === scenario.id}
              onChange={() => {
                onChange(scenario.id);
              }}
            />
            <span className="font-semibold">{scenario.title}</span>
            <span className="text-sm text-muted">약 {scenario.estimatedMinutes}분</span>
          </span>
          <span className="text-muted">{scenario.summary}</span>
        </label>
      ))}
    </fieldset>
  );
}

function CharacterChoice({
  characters,
  value,
  onChange,
}: {
  characters: CharacterSummary[];
  value: string | null;
  onChange: (id: string) => void;
}) {
  return (
    <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
      <legend className="mb-1 font-semibold">캐릭터</legend>
      {characters.map((character) => {
        const busy = character.activeSessionId !== null;
        return (
          <label key={character.id} className={CARD}>
            <span className="flex items-center gap-3">
              <input
                type="radio"
                name="character"
                className={BOX}
                disabled={busy}
                checked={value === character.id}
                onChange={() => {
                  onChange(character.id);
                }}
              />
              <span className="font-semibold">{character.name}</span>
              <span className="text-sm text-muted">
                {character.className} · {character.level}레벨
              </span>
            </span>
            {busy ? <span className="text-sm">다른 모험을 하고 있어 고를 수 없습니다.</span> : null}
          </label>
        );
      })}
    </fieldset>
  );
}

export function DeleteSessionDialog({
  confirm,
  deleting,
  onConfirm,
  onClose,
}: {
  confirm: DeleteConfirm | null;
  deleting: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const session = confirm?.session;
  const error = confirm?.error ?? null;
  return (
    <Dialog
      open={confirm !== null}
      onClose={onClose}
      locked={deleting}
      title="모험을 지울까요?"
      description={
        session === undefined ? undefined : `${session.scenarioTitle} · ${session.characterName}`
      }
      footer={
        <>
          <Button onClick={onClose} disabled={deleting}>
            그만두기
          </Button>
          <Button variant="danger" busy={deleting} onClick={onConfirm}>
            지우기
          </Button>
        </>
      }
    >
      <p>
        {session?.status === "active"
          ? "이 모험에서 얻은 것은 캐릭터에 남지 않습니다. 되돌릴 수 없습니다."
          : "대화 기록이 사라집니다. 캐릭터가 얻은 것은 그대로입니다. 되돌릴 수 없습니다."}
      </p>
      {error === null ? null : (
        <Notice tone="error" className="mt-3">
          {error.code === "turn_in_progress"
            ? "처리 중인 행동이 끝난 뒤에 지울 수 있습니다."
            : errorText(error)}
        </Notice>
      )}
    </Dialog>
  );
}
