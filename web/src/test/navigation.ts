// 테스트용 가짜 이동. src/test/setup.ts가 next/navigation과 next/link를 이것으로 바꾼다.
import { vi } from "vitest";

export const navigation = {
  router: {
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
    forward: vi.fn(),
  },
  pathname: "/home",
};

export function resetNavigation(pathname = "/home"): void {
  navigation.pathname = pathname;
  for (const mock of Object.values(navigation.router)) mock.mockReset();
}
