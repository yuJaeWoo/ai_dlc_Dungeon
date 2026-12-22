// 단추. 누르는 넓이는 44px 이상이다 (WEB-NFR-20, WP-12).
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const BASE =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent/85",
  secondary: "border border-edge bg-surface text-ink hover:bg-raised",
  ghost: "text-accent hover:bg-raised",
  danger: "border border-failure bg-surface text-failure hover:bg-raised",
};

export function buttonClass(variant: ButtonVariant = "secondary", className?: string): string {
  return cx(BASE, VARIANTS[variant], className);
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** 요청을 보내는 중. 눌리지 않고, 낭독기에 바쁨을 알린다 */
  busy?: boolean;
}

export function Button({
  variant = "secondary",
  busy = false,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled === true || busy}
      aria-busy={busy || undefined}
      className={buttonClass(variant, className)}
    >
      {children}
    </button>
  );
}

interface LinkButtonProps {
  href: string;
  variant?: ButtonVariant;
  className?: string;
  children: ReactNode;
  /** 이 서비스 밖의 주소(API 서버의 로그인 시작 주소 등)는 보통의 링크로 간다 */
  plain?: boolean;
}

export function LinkButton({
  href,
  variant = "secondary",
  className,
  children,
  plain,
}: LinkButtonProps) {
  if (plain === true) {
    return (
      <a href={href} className={buttonClass(variant, className)}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={buttonClass(variant, className)}>
      {children}
    </Link>
  );
}
