// 그리다 실패한 자리를 받는다. 화면 전체가 흰 화면이 되지 않게 한다 (WEB-NFR-58).
"use client";

import { Component, type ReactNode } from "react";
import { Button } from "./Button";

interface ErrorBoundaryProps {
  children: ReactNode;
  /** 실패했을 때 그릴 것. 없으면 안내와 "다시 불러오기" */
  fallback?: ReactNode;
  /** 실패를 알린다. 굴림판이 "쓸 수 없음"으로 바꾸는 데 쓴다 */
  onError?: () => void;
  label?: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(): void {
    this.props.onError?.();
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    return (
      <div role="alert" className="rounded-md border border-failure bg-surface p-4">
        <p>{this.props.label ?? "이 부분"}을 보여 주지 못했습니다.</p>
        <Button
          className="mt-2"
          onClick={() => {
            this.setState({ failed: false });
          }}
        >
          다시 불러오기
        </Button>
      </div>
    );
  }
}
