// 캐릭터 만들기 (W4). 다섯 단계 (W-CHR-1 ~ 9).
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCharacterOptions, useCreateCharacter } from "@/api/queries";
import { errorText, toUiError, type UiError } from "@/lib/ui-error";
import { Button } from "@/ui/Button";
import { cx } from "@/ui/cx";
import { LoadFailure } from "@/ui/LoadFailure";
import { Notice } from "@/ui/Notice";
import { PageTitle } from "@/ui/PageTitle";
import { Skeleton } from "@/ui/Spinner";
import {
  applyFieldErrors,
  canEnter,
  emptyDraft,
  errorsOfStep,
  goTo,
  stepComplete,
  STEP_NAME,
  STEPS,
  toInput,
  unmatchedErrors,
  type CharacterDraft,
} from "./draft";
import { StepAbilities, StepBackground, StepClass, StepConfirm, StepSkillsSpells } from "./steps";

const STEP_VIEW = {
  class: StepClass,
  background: StepBackground,
  abilities: StepAbilities,
  skills_spells: StepSkillsSpells,
  confirm: StepConfirm,
};

export function CharacterCreator() {
  const options = useCharacterOptions();
  const create = useCreateCharacter();
  const router = useRouter();
  const [draft, setDraft] = useState<CharacterDraft>(emptyDraft);
  const [error, setError] = useState<UiError | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const step = draft.step;

  // 단계가 바뀌면 초점을 단계의 제목으로 옮긴다 (WP-15)
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) firstRender.current = false;
    else heading.current?.focus();
  }, [step]);

  if (options.status === "loading") {
    return (
      <main className="mx-auto max-w-3xl p-5">
        <PageTitle title="새 캐릭터" />
        <div className="mt-4">
          <Skeleton lines={5} />
        </div>
      </main>
    );
  }
  if (options.status === "failed") {
    return (
      <main className="mx-auto max-w-3xl p-5">
        <PageTitle title="새 캐릭터" />
        <div className="mt-4">
          <LoadFailure error={options.error} onRetry={options.retry} />
        </div>
      </main>
    );
  }

  const data = options.data;
  const index = STEPS.indexOf(step);
  const complete = stepComplete(data, draft, step);
  const View = STEP_VIEW[step];
  const stepErrors = errorsOfStep(draft, step);
  const unmatched = unmatchedErrors(draft);

  const submit = (): void => {
    const input = toInput(draft);
    if (input === null || create.isPending) return;
    setError(null);
    create.mutate(input, {
      onSuccess: (detail) => {
        router.push(`/characters/${encodeURIComponent(detail.id)}`);
      },
      onError: (thrown) => {
        const failure = toUiError(thrown);
        if (failure.code === "invalid_input" && failure.fields.length > 0) {
          setDraft((current) => applyFieldErrors(current, failure.fields));
        } else {
          setError(failure);
        }
      },
    });
  };

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-5 p-5">
      <PageTitle title="새 캐릭터" />
      <nav aria-label="만들기 단계">
        <ol className="m-0 flex list-none flex-wrap gap-2 p-0">
          {STEPS.map((entry, position) => {
            const reachable = canEnter(data, draft, entry);
            return (
              <li key={entry}>
                <button
                  type="button"
                  disabled={!reachable || create.isPending}
                  aria-current={entry === step ? "step" : undefined}
                  onClick={() => {
                    setDraft(goTo(data, draft, entry));
                  }}
                  className={cx(
                    "min-h-11 rounded-full border px-4 text-sm disabled:cursor-not-allowed disabled:opacity-60",
                    entry === step ? "border-accent text-accent" : "border-edge",
                  )}
                >
                  {position + 1}. {STEP_NAME[entry]}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold">
        {index + 1}단계 · {STEP_NAME[step]}
      </h2>

      {draft.cleared.length === 0 ? null : (
        <Notice tone="warning">앞의 선택이 바뀌어 지워졌습니다: {draft.cleared.join(", ")}</Notice>
      )}
      {stepErrors.length === 0 ? null : (
        <Notice tone="error">
          <ul className="m-0 list-disc pl-5">
            {stepErrors.map((message, position) => (
              <li key={position}>{message}</li>
            ))}
          </ul>
        </Notice>
      )}
      {step === "confirm" && unmatched.length > 0 ? (
        <Notice tone="error">{unmatched.join(" ")}</Notice>
      ) : null}
      {step === "confirm" && error !== null ? (
        <Notice
          tone="error"
          action={
            error.code === "limit_reached" ? (
              <Link href="/characters" className="text-accent underline">
                캐릭터 목록으로
              </Link>
            ) : undefined
          }
        >
          {errorText(error)}
        </Notice>
      ) : null}

      <View
        options={data}
        draft={draft}
        change={(next) => {
          // 고친 뒤에는 서버가 준 오류를 지운다
          setDraft({ ...next, fieldErrors: [] });
        }}
      />

      <div className="flex justify-between gap-2 border-t border-line pt-4">
        <Button
          disabled={index === 0 || create.isPending}
          onClick={() => {
            const previous = STEPS[index - 1];
            if (previous !== undefined) setDraft(goTo(data, draft, previous));
          }}
        >
          이전
        </Button>
        {step === "confirm" ? (
          <Button variant="primary" disabled={!complete} busy={create.isPending} onClick={submit}>
            {create.isPending ? "만드는 중" : "만들기"}
          </Button>
        ) : (
          <Button
            variant="primary"
            disabled={!complete}
            onClick={() => {
              const next = STEPS[index + 1];
              if (next !== undefined) setDraft(goTo(data, draft, next));
            }}
          >
            다음
          </Button>
        )}
      </div>
    </main>
  );
}
