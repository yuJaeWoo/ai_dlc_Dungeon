// 로그인이 풀렸음을 알리는 한 곳 (W-NAV-3, WP-4). 로그인 상태를 가진 쪽이 듣는다.

type Listener = () => void;

const listeners = new Set<Listener>();

export function onUnauthenticated(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyUnauthenticated(): void {
  for (const listener of [...listeners]) listener();
}
