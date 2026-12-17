// 굴림판: 대화 기록의 아래쪽을 덮는 한 자리 (Q2=A, WP-9, WP-10).
// 입체 주사위의 묶음을 따로 받아 오고, 쓸 수 있는지를 알린다. 낭독기에는 보이지 않는다:
// 굴림의 결과는 굴림 카드와 알림이 전한다.
"use client";

import { useEffect, useState, type ComponentType } from "react";
import { ErrorBoundary } from "@/ui/ErrorBoundary";
import { cx } from "@/ui/cx";
import { useReducedMotion } from "../runtime/media";
import type { DiceStatus } from "../state/types";
import type { DiceCanvasProps } from "./DiceCanvas";
import type { RollPlan } from "./rollPlan";

interface DiceTrayProps {
  roll: { key: number; plan: RollPlan } | null;
  onStatus: (status: DiceStatus) => void;
  onSkip: () => void;
}

export function DiceTray({ roll, onStatus, onSkip }: DiceTrayProps) {
  const reduced = useReducedMotion();
  const [Canvas, setCanvas] = useState<ComponentType<DiceCanvasProps> | null>(null);
  const [broken, setBroken] = useState(false);

  // 움직임 줄이기면 묶음을 받지 않는다 (WP-10)
  useEffect(() => {
    if (reduced) {
      onStatus("off");
      return;
    }
    if (broken) {
      onStatus("unavailable");
      return;
    }
    let alive = true;
    onStatus("loading");
    import("./DiceCanvas").then(
      (module) => {
        if (!alive) return;
        setCanvas(() => module.DiceCanvas);
        onStatus("ready");
      },
      () => {
        if (alive) onStatus("unavailable");
      },
    );
    return () => {
      alive = false;
    };
  }, [reduced, broken, onStatus]);

  const active = roll !== null;
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") onSkip();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [active, onSkip]);

  if (reduced || broken || Canvas === null) return null;
  const lose = (): void => {
    setBroken(true);
  };
  return (
    <div
      aria-hidden="true"
      data-testid="dice-tray"
      data-active={active}
      className={cx(
        "absolute inset-x-0 bottom-0 h-44 border-t border-line bg-bg/85 backdrop-blur-sm",
        !active && "pointer-events-none invisible",
      )}
    >
      <ErrorBoundary fallback={null} onError={lose}>
        <Canvas roll={roll} onLost={lose} />
      </ErrorBoundary>
      <p className="pointer-events-none absolute top-2 left-3 text-sm text-muted">
        {roll?.plan.caption}
      </p>
      {/* 낭독기와 탭 차례에서는 빠진다. 키보드로는 Esc가 같은 일을 한다 */}
      <button
        type="button"
        tabIndex={-1}
        onClick={onSkip}
        className="absolute inset-0 flex items-start justify-end p-2 text-sm text-muted"
      >
        건너뛰기 (Esc)
      </button>
    </div>
  );
}
