// 이미 로그인한 사람을 홈으로 넘긴다 (W-NAV-1). 그리는 것은 없다.
"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useMe } from "@/api/queries";

export function RedirectSignedIn() {
  const me = useMe();
  const router = useRouter();
  const signedIn = me.status === "ready";
  useEffect(() => {
    if (signedIn) router.replace("/home");
  }, [signedIn, router]);
  return null;
}
