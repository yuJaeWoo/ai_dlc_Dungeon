// API 키 설정 (W3). 키는 입력 칸의 값으로만 있다 (W-KEY-1 ~ 7).
"use client";

import Link from "next/link";
import { useEffect, useState, type SyntheticEvent } from "react";
import { useCredential, useDeleteCredential, useRegisterCredential } from "@/api/queries";
import { CLAUDE_CONSOLE_KEYS_URL, KEY_GUIDE } from "@/lib/text";
import { errorText, toUiError, type UiError } from "@/lib/ui-error";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { ExternalLink } from "@/ui/ExternalLink";
import { TextField } from "@/ui/Field";
import { LoadFailure } from "@/ui/LoadFailure";
import { Notice } from "@/ui/Notice";
import { PageTitle } from "@/ui/PageTitle";
import { Skeleton } from "@/ui/Spinner";

/** 키 등록의 오류를 화면의 글로 (business-logic-model.md 3.6절) */
export function keyErrorText(error: UiError): string {
  if (!error.network && error.code === "gm_unavailable") {
    return "지금은 키를 확인할 수 없습니다. 잠시 뒤에 다시 시도해 주세요.";
  }
  return errorText(error);
}

export function KeySettings({ from }: { from: string | null }) {
  const credential = useCredential();
  const register = useRegisterCredential();
  const remove = useDeleteCredential();
  const [value, setValue] = useState("");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<UiError | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [removeError, setRemoveError] = useState<UiError | null>(null);

  // 화면을 떠나면 값을 지운다 (W-KEY-2)
  useEffect(
    () => () => {
      setValue("");
    },
    [],
  );

  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    const key = value.trim();
    if (key === "" || register.pending) return;
    setError(null);
    setSaved(false);
    register.run(key).then(
      () => {
        setValue("");
        setEditing(false);
        setSaved(true);
      },
      (thrown: unknown) => {
        // 입력한 값은 남긴다. 오류에는 키를 싣지 않는다 (W-KEY-7)
        setError(toUiError(thrown));
      },
    );
  };

  const status = credential.status === "ready" ? credential.data : null;
  const showForm = status !== null && (status.source !== "user" || editing);

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 p-5">
      <PageTitle title="API 키 설정" />

      <section aria-label="키 안내">
        <dl className="m-0 flex flex-col gap-3">
          {KEY_GUIDE.map((entry) => (
            <div key={entry.title} className="rounded-lg border border-line bg-surface p-4">
              <dt className="font-semibold">{entry.title}</dt>
              <dd className="m-0 mt-1 text-muted">
                {entry.body}
                {entry.title === "전용 키 권고" ? (
                  <>
                    {" "}
                    <ExternalLink href={CLAUDE_CONSOLE_KEYS_URL}>
                      Claude Console에서 키 만들기
                    </ExternalLink>
                  </>
                ) : null}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {credential.status === "loading" ? <Skeleton lines={2} /> : null}
      {credential.status === "failed" ? (
        <LoadFailure error={credential.error} onRetry={credential.retry} />
      ) : null}

      {saved ? (
        <Notice
          tone="success"
          action={
            from === null ? undefined : (
              <Link href={from} className="inline-flex min-h-11 items-center text-accent underline">
                모험으로 돌아가기
              </Link>
            )
          }
        >
          키를 등록했습니다.
        </Notice>
      ) : null}

      {status?.source === "environment" ? (
        <Notice>서버에 설정된 키로 진행합니다. 내 키를 등록하면 내 키를 씁니다.</Notice>
      ) : null}

      {status?.source === "user" ? (
        <section aria-label="등록된 키" className="flex flex-wrap items-center gap-3">
          <p>
            등록된 키 <strong className="tabular">{status.masked}</strong>
          </p>
          <Button
            onClick={() => {
              setEditing((current) => !current);
              setValue("");
              setError(null);
            }}
          >
            {editing ? "바꾸지 않기" : "바꾸기"}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setRemoveError(null);
              setConfirming(true);
            }}
          >
            지우기
          </Button>
        </section>
      ) : null}

      {showForm ? (
        <form onSubmit={submit} className="flex flex-col gap-3" autoComplete="off">
          <TextField
            label="Claude API 키"
            type="password"
            name="claude-api-key"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            data-1p-ignore="true"
            data-lpignore="true"
            value={value}
            error={error === null ? null : keyErrorText(error)}
            hint="서버가 키를 실제로 확인합니다. 몇 초가 걸릴 수 있습니다."
            onChange={(event) => {
              setValue(event.target.value);
            }}
          />
          <div>
            <Button
              type="submit"
              variant="primary"
              disabled={value.trim() === ""}
              busy={register.pending}
            >
              {register.pending ? "확인하는 중" : "등록"}
            </Button>
          </div>
        </form>
      ) : null}

      {!saved && from !== null ? (
        <p>
          <Link href={from} className="inline-flex min-h-11 items-center text-accent underline">
            모험으로 돌아가기
          </Link>
        </p>
      ) : null}

      <Dialog
        open={confirming}
        onClose={() => {
          setConfirming(false);
        }}
        locked={remove.isPending}
        title="키를 지울까요?"
        description="지우면 서버에서도 사라집니다. 모험을 이어 하려면 다시 등록해야 합니다."
        footer={
          <>
            <Button
              disabled={remove.isPending}
              onClick={() => {
                setConfirming(false);
              }}
            >
              그만두기
            </Button>
            <Button
              variant="danger"
              busy={remove.isPending}
              onClick={() => {
                remove.mutate(undefined, {
                  onSuccess: () => {
                    setConfirming(false);
                    setEditing(false);
                    setSaved(false);
                  },
                  onError: (thrown) => {
                    setRemoveError(toUiError(thrown));
                  },
                });
              }}
            >
              지우기
            </Button>
          </>
        }
      >
        {removeError === null ? undefined : <Notice tone="error">{errorText(removeError)}</Notice>}
      </Dialog>
    </main>
  );
}
