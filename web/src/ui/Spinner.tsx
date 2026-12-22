// 불러오는 표시. 움직임 줄이기에서는 돌지 않는다 (globals.css).

export function Spinner({ label = "불러오는 중" }: { label?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-muted">
      <span
        aria-hidden="true"
        className="inline-block size-4 animate-spin rounded-full border-2 border-edge border-t-accent"
      />
      <span>{label}</span>
    </span>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div role="status" aria-label="불러오는 중" className="flex flex-col gap-2">
      {Array.from({ length: lines }, (_, index) => (
        <span key={index} aria-hidden="true" className="h-5 animate-pulse rounded bg-raised" />
      ))}
    </div>
  );
}
