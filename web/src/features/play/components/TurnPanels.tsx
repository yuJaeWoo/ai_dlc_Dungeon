// 대화 기록 끝에 붙는 것들: 단계의 글, 실패의 안내, 제안 예시, 주문 고르기의 띠, 결말.
"use client";

import Link from "next/link";
import { useState } from "react";
import { holdAutoResume } from "@/lib/sessionHandoff";
import {
  FAILURE_REASON_TEXT,
  PLAY_TEXT,
  STAGE_TEXT,
  SUGGESTIONS,
  SUGGESTIONS_HEADING,
} from "@/lib/text";
import { Button, LinkButton, buttonClass } from "@/ui/Button";
import { Notice } from "@/ui/Notice";
import { Spinner } from "@/ui/Spinner";
import type { PlayState } from "../state/types";

/** 지금 단계 (W-PLAY-4). 낭독기에는 알림 자리가 전하므로 여기서는 알리지 않는다 */
export function StageIndicator({ text }: { text: string }) {
  return (
    <div className="flex items-center gap-2 text-muted" data-testid="stage">
      <span aria-hidden="true">
        <Spinner label="" />
      </span>
      <span>{text}</span>
    </div>
  );
}

interface TurnFailureProps {
  sessionId: string;
  phase: PlayState["phase"];
  /** "보내지 못함"으로 남은 글 */
  failedText: string | null;
  onResend: () => void;
  onEdit: () => void;
  onResume: () => void;
  onReconnect: () => void;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState<"idle" | "done" | "failed">("idle");
  const copy = (): void => {
    navigator.clipboard.writeText(text).then(
      () => {
        setCopied("done");
      },
      () => {
        setCopied("failed");
      },
    );
  };
  return (
    <Button onClick={copy}>
      {copied === "done"
        ? "복사했습니다"
        : copied === "failed"
          ? "복사하지 못했습니다"
          : "보낸 글 복사"}
    </Button>
  );
}

/** 실패의 갈래마다 까닭과 할 수 있는 일을 보여 준다 (W-FAIL-2, 5, 6, W-RESUME-1, WP-6) */
export function TurnFailure({
  sessionId,
  phase,
  failedText,
  onResend,
  onEdit,
  onResume,
  onReconnect,
}: TurnFailureProps) {
  switch (phase.kind) {
    case "failed":
      return (
        <Notice
          tone="warning"
          quiet
          action={
            <>
              <Button variant="primary" onClick={onResend}>
                다시 보내기
              </Button>
              <Button onClick={onEdit}>고쳐 쓰기</Button>
            </>
          }
        >
          {FAILURE_REASON_TEXT[phase.reason]}
        </Notice>
      );
    case "needs_key": {
      const resume = phase.then === "resume";
      return (
        <Notice
          tone="warning"
          quiet
          action={
            <>
              <Link
                href={`/settings/key?from=${encodeURIComponent(`/play/${sessionId}`)}`}
                className={buttonClass("primary")}
                onClick={() => {
                  // 돌아왔을 때 서술을 자동으로 다시 받지 않는다 (W-FAIL-5)
                  if (resume) holdAutoResume(sessionId);
                }}
              >
                API 키 설정으로
              </Link>
              {!resume && failedText !== null ? <CopyButton text={failedText} /> : null}
            </>
          }
        >
          <p>{FAILURE_REASON_TEXT[phase.reason]}</p>
          {!resume && failedText !== null ? (
            <p className="mt-1 text-sm">{PLAY_TEXT.copyHint}</p>
          ) : null}
        </Notice>
      );
    }
    case "interrupted":
      if (phase.resuming) return null;
      return (
        <Notice
          tone="warning"
          quiet
          action={
            <Button variant="primary" onClick={onResume}>
              서술 이어 받기
            </Button>
          }
        >
          <p>
            {phase.reason === null
              ? `${PLAY_TEXT.narrationInterrupted}.`
              : FAILURE_REASON_TEXT[phase.reason]}
          </p>
          {phase.note === null ? null : <p className="mt-1 text-sm">{phase.note}</p>}
        </Notice>
      );
    case "disconnected":
      return (
        <Notice
          tone="warning"
          quiet
          action={
            <Button variant="primary" onClick={onReconnect}>
              다시 연결
            </Button>
          }
        >
          {STAGE_TEXT.disconnected}
        </Notice>
      );
    default:
      return null;
  }
}

/** 제안 예시. 턴이 0개인 모험에서만 보인다 (W-PLAY-11) */
export function Suggestions({ onPick }: { onPick: (text: string) => void }) {
  return (
    <section aria-label="제안 예시" className="rounded-md border border-line bg-surface px-4 py-3">
      <p className="mb-2 text-sm text-muted">{SUGGESTIONS_HEADING}</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {SUGGESTIONS.map((suggestion) => (
          <li key={suggestion.text}>
            {suggestion.hintOnly ? (
              <p className="px-3 py-2 text-sm text-muted">{suggestion.text}</p>
            ) : (
              <Button
                className="w-full justify-start text-left"
                onClick={() => {
                  onPick(suggestion.text);
                }}
              >
                {suggestion.text}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 고를 주문이 있다. 고를 때까지 남고 행동을 막지 않는다 (W-PLAY-13) */
export function SpellChoiceBanner({
  enabled,
  loading,
  onOpen,
}: {
  enabled: boolean;
  loading: boolean;
  onOpen: () => void;
}) {
  return (
    <Notice
      action={
        <Button variant="primary" disabled={!enabled} busy={loading} onClick={onOpen}>
          주문 고르기
        </Button>
      }
    >
      {PLAY_TEXT.spellChoice}
    </Notice>
  );
}

/** 끝난 모험. 입력창의 자리에 온다 (W-PLAY-8) */
export function EndingBar({ title, characterId }: { title: string | null; characterId: string }) {
  return (
    <section aria-label="결말" className="border-t border-line bg-surface px-4 py-4">
      <div className="mx-auto flex max-w-3xl flex-col gap-2">
        <h2 className="text-lg font-semibold">
          모험이 끝났습니다{title === null ? "" : `: ${title}`}
        </h2>
        <p className="text-muted">{PLAY_TEXT.endingKept}</p>
        <div className="flex flex-wrap gap-2">
          <LinkButton href={`/characters/${encodeURIComponent(characterId)}`}>
            캐릭터 보기
          </LinkButton>
          <LinkButton href="/adventures" variant="primary">
            새 모험 시작
          </LinkButton>
        </div>
      </div>
    </section>
  );
}
