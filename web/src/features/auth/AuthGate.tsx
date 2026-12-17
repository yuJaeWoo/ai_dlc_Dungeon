// 로그인 상태 관리 (W2). 로그인이 필요한 화면을 감싼다 (W-NAV-2, W-NAV-3).
"use client";

import type { Me } from "@aidlc-dungeon/shared";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, type ReactNode } from "react";
import { onUnauthenticated } from "@/api/authEvents";
import { useInvalidate, useMe } from "@/api/queries";
import { LoadFailure } from "@/ui/LoadFailure";
import { Spinner } from "@/ui/Spinner";
import { TopNav } from "./TopNav";

const MeContext = createContext<Me | null>(null);

/** 로그인한 사람. AuthGate 아래에서만 쓴다. */
export function useSignedInUser(): Me {
  const me = useContext(MeContext);
  if (me === null) throw new Error("AuthGate 밖에서 불렀다.");
  return me;
}

/** 로그인이 풀렸을 때 갈 곳. 플레이 중이었으면 알림을 붙인다 (W-ERR-4). */
export function signedOutPath(pathname: string): string {
  return pathname.startsWith("/play/") ? "/?expired=1" : "/";
}

export function AuthGate({ children }: { children: ReactNode }) {
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const { signedOut } = useInvalidate();
  const unauthenticated = me.status === "failed" && me.error.code === "unauthenticated";

  useEffect(() => {
    if (unauthenticated) router.replace(signedOutPath(pathname));
  }, [unauthenticated, router, pathname]);

  useEffect(
    () =>
      onUnauthenticated(() => {
        signedOut();
        router.replace(signedOutPath(pathname));
      }),
    [router, pathname, signedOut],
  );

  // 확인하는 동안과 로그인이 없을 때는 내용을 그리지 않는다
  if (me.status === "loading" || unauthenticated) {
    return (
      <main className="flex min-h-dvh items-center justify-center">
        <Spinner label="로그인을 확인하는 중" />
      </main>
    );
  }
  const play = pathname.startsWith("/play/");
  if (me.status === "failed") {
    return (
      <main className="mx-auto max-w-xl p-6">
        <LoadFailure error={me.error} onRetry={me.retry} />
      </main>
    );
  }
  return (
    <MeContext.Provider value={me.data}>
      {/* 플레이 화면은 창의 높이에 맞추고 안에서 굴린다. 나머지는 문서가 굴러간다 */}
      <div className={play ? "flex h-dvh flex-col" : undefined}>
        <TopNav me={me.data} compact={play} />
        {children}
      </div>
    </MeContext.Provider>
  );
}
