// 탭. Radix의 것에 모양을 입혔다. 좁은 화면의 플레이 화면이 쓴다 (WP-13).
"use client";

import { Tabs as Radix } from "radix-ui";
import type { ReactNode } from "react";
import { cx } from "./cx";

export const TabsRoot = Radix.Root;
export const TabsContent = Radix.Content;

export function TabsList({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Radix.List aria-label={label} className={cx("flex", className)}>
      {children}
    </Radix.List>
  );
}

export function TabsTrigger({ value, children }: { value: string; children: ReactNode }) {
  return (
    <Radix.Trigger
      value={value}
      className="relative min-h-11 px-4 text-base font-semibold text-muted data-[state=active]:text-accent data-[state=active]:shadow-[inset_0_-2px_0_var(--color-accent)]"
    >
      {children}
    </Radix.Trigger>
  );
}
