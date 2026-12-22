// 바깥 링크. 새 창으로 열고 연 쪽을 넘기지 않는다 (WEB-NFR-44, WP-19).
import type { ReactNode } from "react";
import { cx } from "./cx";

export function ExternalLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={cx("text-accent underline underline-offset-2", className)}
    >
      {children}
      <span className="sr-only-live"> (새 창)</span>
    </a>
  );
}
