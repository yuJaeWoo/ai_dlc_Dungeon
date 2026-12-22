// 안내와 오류. 나타난 글이 알림의 역할을 가진다 (WP-14, W-ERR-5).
import type { ReactNode } from "react";
import { cx } from "./cx";

export type NoticeTone = "info" | "error" | "warning" | "success";

const TONES: Record<NoticeTone, string> = {
  info: "border-edge text-ink",
  error: "border-failure text-failure",
  warning: "border-warning text-warning",
  success: "border-success text-success",
};

interface NoticeProps {
  tone?: NoticeTone;
  children: ReactNode;
  /** 안내 아래에 두는 단추나 링크 */
  action?: ReactNode;
  className?: string;
  /** 낭독기에 따로 알리지 않는다. 같은 글을 알림 자리가 이미 전할 때 쓴다 */
  quiet?: boolean;
}

export function Notice({ tone = "info", children, action, className, quiet = false }: NoticeProps) {
  return (
    <div
      role={quiet ? undefined : tone === "error" ? "alert" : "status"}
      className={cx("rounded-md border bg-surface px-4 py-3", TONES[tone], className)}
    >
      <div>{children}</div>
      {action === undefined ? null : <div className="mt-2 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}
