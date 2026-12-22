// 굴림 카드 (W6d). 서버가 준 것만 보여 준다 (W-ROLL-7 ~ 9).
import type { PublicRoll } from "@aidlc-dungeon/shared";
import { signed } from "@/lib/korean";
import { cx } from "@/ui/cx";
import { modeName, rollTitle, rollVerdict } from "./rollText";

export type RollDisplay = "waiting" | "rolling" | "shown";

interface RollCardProps {
  roll: PublicRoll;
  /** 패널에서는 언제나 shown */
  display?: RollDisplay;
  size?: "chat" | "panel";
}

function verdictTone(roll: PublicRoll): string {
  if (roll.kind === "amount") return "text-warning";
  return roll.outcome === "success" || roll.outcome === "critical_success"
    ? "text-success"
    : "text-failure";
}

/** 주사위 눈 하나. 쓰지 않은 것은 흐리게, 쓴 것은 테두리로 표시한다 (W-ROLL-9). */
function Die({ value, kept, dimmed }: { value: number; kept: boolean; dimmed: boolean }) {
  return (
    <span
      className={cx(
        "tabular inline-flex size-9 items-center justify-center rounded-md border text-base font-semibold",
        kept ? "border-accent text-ink" : "border-edge text-ink",
        dimmed && "opacity-60 line-through",
      )}
    >
      {value}
      {kept ? <span className="sr-only-live"> (쓴 주사위)</span> : null}
    </span>
  );
}

export function RollCard({ roll, display = "shown", size = "chat" }: RollCardProps) {
  const title = rollTitle(roll);
  if (display !== "shown") {
    return (
      <div
        className="rounded-md border border-line bg-surface px-3 py-2 text-muted"
        data-roll={display}
      >
        <span className="font-semibold">{title}</span>
        <span> · 주사위를 굴리는 중…</span>
      </div>
    );
  }
  const mode = modeName(roll);
  const verdict = rollVerdict(roll);
  // 유리함·불리함이면 쓴 주사위 하나만 표시한다. 같은 눈이 둘이면 앞의 것이다
  const keptIndex = roll.kind === "test" && mode !== null ? roll.dice.indexOf(roll.kept) : -1;
  return (
    <div
      data-roll="shown"
      className={cx(
        "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-line bg-surface px-3",
        size === "chat" ? "py-2" : "py-1.5 text-sm",
      )}
    >
      <span className="font-semibold">{title}</span>
      {mode === null ? null : <span className="text-sm text-muted">{mode}</span>}
      <span className="flex items-center gap-1">
        {roll.dice.map((value, index) => (
          <Die
            key={index}
            value={value}
            kept={index === keptIndex}
            dimmed={keptIndex !== -1 && index !== keptIndex}
          />
        ))}
      </span>
      {roll.kind === "amount" ? (
        <span className="tabular">
          {roll.modifier === 0 ? null : (
            <span className="text-muted">{signed(roll.modifier)} </span>
          )}
          <span className="text-muted">= </span>
          <strong>{roll.total}</strong>
        </span>
      ) : roll.modifier === null || roll.total === null ? null : (
        <span className="tabular">
          <span className="text-muted">{signed(roll.modifier)} = </span>
          <strong>{roll.total}</strong>
        </span>
      )}
      {verdict === null ? null : <strong className={verdictTone(roll)}>{verdict}</strong>}
    </div>
  );
}
