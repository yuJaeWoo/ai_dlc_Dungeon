// 창. 브라우저의 <dialog>를 쓴다: 열리면 초점이 안으로 가고, 뒤는 눌리지 않고,
// Esc로 닫히고, 닫히면 초점이 연 자리로 돌아간다 (WEB-NFR-28, WP-15).
// Radix의 창은 nonce 없는 스타일을 넣어 보안 정책에 걸리므로 쓰지 않는다 (WP-17, V-4).
"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "./cx";

interface DialogProps {
  open: boolean;
  /** Esc, 바깥 누름, 닫기 단추 */
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  /** 아래쪽의 단추들 */
  footer?: ReactNode;
  /** 요청을 보내는 중에는 닫히지 않게 한다 */
  locked?: boolean;
  wide?: boolean;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  locked = false,
  wide = false,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description === undefined ? undefined : descriptionId}
      onCancel={(event) => {
        // 브라우저가 스스로 닫지 않게 하고, 열림은 부른 쪽의 상태가 정한다
        event.preventDefault();
        if (!locked) onClose();
      }}
      onClose={() => {
        if (open && !locked) onClose();
      }}
      className={cx(
        "m-auto max-h-[90dvh] w-[calc(100%-2rem)] rounded-lg border border-edge bg-raised p-0 text-ink",
        wide ? "max-w-2xl" : "max-w-md",
      )}
    >
      {open ? (
        <div className="flex max-h-[90dvh] flex-col">
          <div className="border-b border-line px-5 py-4">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            {description === undefined ? null : (
              <p id={descriptionId} className="mt-1 text-muted">
                {description}
              </p>
            )}
          </div>
          {children === undefined ? null : (
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
          )}
          {footer === undefined ? null : (
            <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4">
              {footer}
            </div>
          )}
        </div>
      ) : null}
    </dialog>
  );
}
