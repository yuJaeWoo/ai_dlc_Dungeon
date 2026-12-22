"use client";

// 바탕 틀까지 실패했을 때. 스타일 파일에 기대지 않는다.
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="ko">
      <body>
        <main>
          <h1>화면을 보여 주지 못했습니다</h1>
          <p>문제가 생겼습니다. 다시 시도해 주세요.</p>
          <button type="button" onClick={reset}>
            다시 시도
          </button>
        </main>
      </body>
    </html>
  );
}
