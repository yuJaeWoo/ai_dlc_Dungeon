// 입력창 (W-PLAY-1 ~ 4). Enter는 보내고 Shift+Enter는 줄을 바꾼다. 한글을 조합하는 중의 Enter는 보내지 않는다.
"use client";

import { useEffect, useId, useRef, type KeyboardEvent } from "react";
import { SETTINGS } from "@/lib/settings";
import { PLAY_TEXT } from "@/lib/text";
import { Button } from "@/ui/Button";
import { Notice } from "@/ui/Notice";
import { cx } from "@/ui/cx";

interface ActionInputProps {
  draft: string;
  /** 막힌 까닭. 열려 있으면 null */
  blocked: string | null;
  canSubmit: boolean;
  /** 스트림 전에 거절된 까닭 (W-FAIL-1) */
  notice: string | null;
  /** 값이 늘면 초점을 옮긴다 */
  focusToken: number;
  /** 초점을 옮겨도 되는가. 좁은 화면에서 캐릭터 탭을 보고 있으면 아니다 (WP-13) */
  mayFocus: boolean;
  onChange: (text: string) => void;
  onSubmit: () => void;
}

export function ActionInput({
  draft,
  blocked,
  canSubmit,
  notice,
  focusToken,
  mayFocus,
  onChange,
  onSubmit,
}: ActionInputProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  const hintId = useId();
  const length = draft.trim().length;
  const over = length > SETTINGS.actionMaxLength;

  const seen = useRef(focusToken);
  useEffect(() => {
    if (seen.current === focusToken) return;
    seen.current = focusToken;
    if (mayFocus) field.current?.focus();
  }, [focusToken, mayFocus]);

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== "Enter" || event.shiftKey) return;
    // 글자를 조합하는 중의 Enter는 조합을 끝낼 뿐이다 (W-PLAY-3)
    // Safari는 조합을 끝내는 Enter에 isComposing을 거짓으로 주고 keyCode만 229로 준다
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (canSubmit) onSubmit();
  };

  return (
    <form
      className="border-t border-line bg-surface px-4 py-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSubmit) onSubmit();
      }}
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-2">
        {notice === null ? null : <Notice tone="error">{notice}</Notice>}
        <div className="flex items-end gap-2">
          <textarea
            ref={field}
            value={draft}
            rows={2}
            disabled={blocked !== null}
            aria-label="행동"
            aria-describedby={hintId}
            aria-invalid={over}
            placeholder={PLAY_TEXT.inputPlaceholder}
            onChange={(event) => {
              onChange(event.target.value);
            }}
            onKeyDown={onKeyDown}
            className="min-h-11 flex-1 resize-none rounded-md border border-edge bg-bg px-3 py-2 placeholder:text-muted disabled:opacity-60"
          />
          <Button type="submit" variant="primary" disabled={!canSubmit}>
            보내기
          </Button>
        </div>
        <p id={hintId} className="flex justify-between gap-3 text-sm text-muted">
          <span>
            {blocked ??
              (over
                ? `${SETTINGS.actionMaxLength}자까지 보낼 수 있습니다.`
                : "Enter로 보내고 Shift+Enter로 줄을 바꿉니다.")}
          </span>
          <span className={cx("tabular", over && "text-failure")}>
            {length} / {SETTINGS.actionMaxLength}
          </span>
        </p>
      </div>
    </form>
  );
}
