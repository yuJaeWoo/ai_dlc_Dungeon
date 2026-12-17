// 위쪽 메뉴 (W2). 로그인이 필요한 모든 화면에 있다 (W-NAV-5).
"use client";

import type { Me } from "@aidlc-dungeon/shared";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type MouseEvent } from "react";
import { useLogout } from "@/api/queries";
import { mayLeave } from "@/lib/leaveGuard";
import { SERVICE_NAME } from "@/lib/text";
import { cx } from "@/ui/cx";

const LINKS = [
  { href: "/home", label: "홈" },
  { href: "/characters", label: "캐릭터" },
  { href: "/adventures", label: "모험" },
  { href: "/settings/key", label: "API 키" },
];

const ask = (question: string): boolean => window.confirm(question);

export function TopNav({ me, compact }: { me: Me; compact: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const logout = useLogout();
  const [open, setOpen] = useState(false);

  const guard = (event: MouseEvent): void => {
    if (!mayLeave(ask)) event.preventDefault();
    else setOpen(false);
  };

  const signOut = (): void => {
    if (!mayLeave(ask)) return;
    // 확인 없이 곧바로 한다. 실패해도 시작 화면으로 보낸다
    logout.mutate(undefined, {
      onSettled: () => {
        router.replace("/");
      },
    });
  };

  const item = "inline-flex min-h-11 items-center rounded-md px-3 text-base hover:bg-raised";
  return (
    <header className="border-b border-line bg-surface">
      <nav
        aria-label="주 메뉴"
        className={cx(
          "mx-auto flex max-w-6xl flex-wrap items-center gap-x-1 px-3",
          compact ? "py-0" : "py-1",
        )}
      >
        <Link href="/home" onClick={guard} className={cx(item, "font-semibold text-accent")}>
          {SERVICE_NAME}
        </Link>
        <button
          type="button"
          className={cx(item, "ml-auto lg:hidden")}
          aria-expanded={open}
          aria-controls="top-nav-links"
          onClick={() => {
            setOpen((value) => !value);
          }}
        >
          메뉴
        </button>
        <ul
          id="top-nav-links"
          className={cx(
            "m-0 w-full list-none flex-col p-0 lg:flex lg:w-auto lg:flex-1 lg:flex-row lg:items-center",
            open ? "flex" : "hidden",
          )}
        >
          {LINKS.map((link) => {
            const current = pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={guard}
                  aria-current={current ? "page" : undefined}
                  className={cx(item, current && "text-accent")}
                >
                  {link.label}
                </Link>
              </li>
            );
          })}
          <li className="lg:ml-auto">
            <span className={cx(item, "text-muted hover:bg-transparent")}>{me.displayName}</span>
          </li>
          <li>
            <button type="button" className={item} onClick={signOut} disabled={logout.isPending}>
              로그아웃
            </button>
          </li>
        </ul>
      </nav>
    </header>
  );
}
