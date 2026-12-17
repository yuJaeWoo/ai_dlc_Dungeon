// 화면을 불러오지 못했을 때: 까닭과 "다시 시도" (W-ERR-6).
import Link from "next/link";
import { errorText, type UiError } from "@/lib/ui-error";
import { Button } from "./Button";
import { Notice } from "./Notice";

interface LoadFailureProps {
  error: UiError;
  onRetry?: () => void;
  /** 찾을 수 없을 때 돌아갈 목록 */
  back?: { href: string; label: string };
}

export function LoadFailure({ error, onRetry, back }: LoadFailureProps) {
  const notFound = error.code === "not_found";
  return (
    <Notice
      tone="error"
      action={
        <>
          {notFound || onRetry === undefined ? null : <Button onClick={onRetry}>다시 시도</Button>}
          {back === undefined ? null : (
            <Link href={back.href} className="self-center text-accent underline">
              {back.label}
            </Link>
          )}
        </>
      }
    >
      {notFound ? "찾을 수 없습니다." : errorText(error)}
    </Notice>
  );
}
