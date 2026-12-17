// 대화 기록 (W-PLAY-5 ~ 9). 글은 글자 그대로 그린다: 표시를 해석하지 않고 줄바꿈만 살린다 (W-PLAY-7).
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { RollCard } from "@/features/sheet/RollCard";
import { PLAY_TEXT } from "@/lib/text";
import { Button } from "@/ui/Button";
import { cx } from "@/ui/cx";
import type { ChatEntry } from "../state/types";

const LIST = "m-0 list-none p-0";
/** 맨 아래에서 이만큼 안이면 "맨 아래를 보고 있다"로 친다 */
const NEAR_BOTTOM_PX = 48;

function Entry({ entry }: { entry: ChatEntry }) {
  switch (entry.kind) {
    case "opening":
      return (
        <article aria-label="GM" className="narration whitespace-pre-wrap">
          {entry.text}
        </article>
      );
    case "player":
      return (
        <article
          aria-label="플레이어"
          data-delivery={entry.delivery}
          className={cx(
            "ml-auto max-w-[85%] rounded-md border px-3 py-2 whitespace-pre-wrap",
            entry.delivery === "failed" ? "border-failure" : "border-line bg-raised",
            entry.delivery === "sending" && "text-muted",
          )}
        >
          {entry.text}
          {entry.delivery === "failed" ? (
            <span className="mt-1 block text-sm text-failure">{PLAY_TEXT.notSent}</span>
          ) : null}
        </article>
      );
    case "rolls":
      return (
        <ul aria-label="굴림" className={cx(LIST, "flex flex-col gap-1")}>
          {entry.rolls.map((card, index) => (
            <li key={index}>
              <RollCard roll={card.roll} display={card.display} />
            </li>
          ))}
        </ul>
      );
    case "changes":
      return (
        <ul aria-label="변화" className={cx(LIST, "flex flex-col gap-0.5 text-sm text-muted")}>
          {entry.lines.map((line, index) => (
            <li key={index} className="tabular">
              {line}
            </li>
          ))}
        </ul>
      );
    case "gm":
      // 글이 아직 없으면 단계의 글이 대신 보인다
      if (entry.text === "" && entry.status !== "interrupted") return null;
      return (
        <article
          aria-label="GM"
          data-status={entry.status}
          className="narration whitespace-pre-wrap"
        >
          {entry.text}
          {entry.status === "streaming" ? (
            <span aria-hidden="true" className="caret">
              ▍
            </span>
          ) : null}
          {entry.status === "interrupted" ? (
            <span className="mt-1 block font-sans text-sm text-warning">
              {PLAY_TEXT.narrationInterrupted}
            </span>
          ) : null}
        </article>
      );
    case "note":
      return <p className="text-center text-sm text-muted">{entry.text}</p>;
  }
}

interface ChatLogProps {
  entries: ChatEntry[];
  /** 대화 기록 끝에 붙는 것: 단계의 글, 실패의 안내, 제안 예시 */
  tail: ReactNode;
  /** 대화 기록 위에 겹치는 것: 굴림판 */
  overlay?: ReactNode;
  /** 굴림판이 떠 있다. 가려지는 만큼 아래를 비운다 */
  overlayActive?: boolean;
}

export function ChatLog({ entries, tail, overlay, overlayActive = false }: ChatLogProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [unseen, setUnseen] = useState(false);

  const toBottom = (): void => {
    const element = scroller.current;
    if (element === null) return;
    element.scrollTop = element.scrollHeight;
    pinned.current = true;
    setUnseen(false);
  };

  // 새 내용을 따라 맨 아래로 간다. 위로 올려 읽고 있으면 따라가지 않고 알린다 (W-PLAY-9)
  useEffect(() => {
    const element = scroller.current;
    if (element === null) return;
    if (pinned.current) element.scrollTop = element.scrollHeight;
    else setUnseen(true);
  }, [entries, tail, overlayActive]);

  const onScroll = (): void => {
    const element = scroller.current;
    if (element === null) return;
    const atBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight < NEAR_BOTTOM_PX;
    pinned.current = atBottom;
    if (atBottom) setUnseen(false);
  };

  return (
    <div className="relative min-h-0 flex-1">
      {/* 스크롤되는 구역은 키보드로도 굴릴 수 있게 초점을 받아야 한다 (axe: scrollable-region-focusable) */}
      <div
        ref={scroller}
        onScroll={onScroll}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="group"
        aria-label="대화 기록"
        className={cx("h-full overflow-y-auto px-4 pt-4", overlayActive ? "pb-48" : "pb-4")}
      >
        <ol className={cx(LIST, "mx-auto flex max-w-3xl flex-col gap-4")}>
          {entries.map((entry, index) => (
            <li key={index} className="flex flex-col">
              <Entry entry={entry} />
            </li>
          ))}
        </ol>
        <div className="mx-auto mt-4 flex max-w-3xl flex-col gap-3">{tail}</div>
      </div>
      {unseen ? (
        <div className="absolute inset-x-0 bottom-3 flex justify-center">
          <Button variant="primary" onClick={toBottom}>
            새 내용 ↓
          </Button>
        </div>
      ) : null}
      {overlay}
    </div>
  );
}
