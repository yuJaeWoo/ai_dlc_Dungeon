import "@fontsource/noto-serif-kr/400.css";
import "@fontsource/noto-serif-kr/700.css";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "@/styles/globals.css";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { QueryProvider } from "@/api/QueryProvider";
import { SERVICE_NAME } from "@/lib/text";

export const metadata: Metadata = {
  title: SERVICE_NAME,
  description: "무엇이든 제안하세요. GM이 판정합니다. 정해진 선택지가 없는 솔로 TRPG.",
  robots: { index: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#12151c" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // 요청마다 그려야 nonce가 스크립트에 붙는다 (WP-17)
  await headers();
  return (
    <html lang="ko">
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
