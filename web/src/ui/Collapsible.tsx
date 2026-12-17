// 접는 구역 (W-STATE-2). Radix의 것에 모양을 입혔다.
"use client";

import { Collapsible as Radix } from "radix-ui";
import { useState, type ReactNode } from "react";
import { cx } from "./cx";

interface CollapsibleProps {
  title: string;
  defaultOpen?: boolean;
  /** 접힌 구역 안의 값이 바뀌었을 때 제목을 강조한다 (W-STATE-3) */
  highlighted?: boolean;
  children: ReactNode;
}

export function Collapsible({
  title,
  defaultOpen = true,
  highlighted = false,
  children,
}: CollapsibleProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Radix.Root open={open} onOpenChange={setOpen} className="border-t border-line">
      <h3 className="m-0">
        <Radix.Trigger
          className={cx(
            "flex min-h-11 w-full items-center justify-between px-4 py-2 text-left text-sm font-semibold text-muted hover:bg-raised",
            highlighted && !open && "highlighted",
          )}
        >
          <span>{title}</span>
          <span aria-hidden="true">{open ? "−" : "+"}</span>
        </Radix.Trigger>
      </h3>
      <Radix.Content className="px-4 pb-4">{children}</Radix.Content>
    </Radix.Root>
  );
}
