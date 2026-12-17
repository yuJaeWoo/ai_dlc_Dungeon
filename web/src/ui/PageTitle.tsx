// 화면의 제목. 화면이 바뀌면 문서의 제목을 바꾸고 초점을 제목으로 옮긴다 (WEB-NFR-30, WP-15).
"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { SERVICE_NAME } from "@/lib/text";
import { cx } from "./cx";

interface PageTitleProps {
  /** 문서의 제목에 쓰는 글 */
  title: string;
  /** 화면에 보이는 제목이 다르면 */
  children?: ReactNode;
  className?: string;
  /** 화면에는 보이지 않게 한다 (플레이 화면) */
  hidden?: boolean;
}

export function PageTitle({ title, children, className, hidden = false }: PageTitleProps) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = `${title} · ${SERVICE_NAME}`;
    ref.current?.focus({ preventScroll: true });
  }, [title]);
  return (
    <h1
      ref={ref}
      tabIndex={-1}
      className={cx(hidden ? "sr-only-live" : "text-2xl font-semibold", className)}
    >
      {children ?? title}
    </h1>
  );
}
