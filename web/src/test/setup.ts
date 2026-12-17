// 테스트의 준비. jsdom에 없는 브라우저의 것을 채운다.
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, vi } from "vitest";
import { navigation, resetNavigation } from "./navigation";

afterEach(() => {
  cleanup();
  resetNavigation();
});

vi.mock("next/navigation", () => ({
  useRouter: () => navigation.router,
  usePathname: () => navigation.pathname,
}));

// 화면 사이의 이동은 테스트하지 않는다. 링크는 보통의 <a>로 그린다
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children?: unknown }) =>
    createElement("a", { href, ...rest }, children as never),
}));

// <dialog>의 열고 닫기. jsdom은 모양만 있고 동작이 없다
if (typeof HTMLDialogElement !== "undefined") {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}

if (typeof window !== "undefined") {
  /** 테스트가 폭과 움직임 줄이기를 바꿀 수 있다: setMedia("(max-width: 1023px)", true) */
  const media = new Map<string, boolean>();
  const listeners = new Map<string, Set<(event: MediaQueryListEvent) => void>>();
  window.matchMedia = (query: string): MediaQueryList => {
    const list = {
      get matches() {
        return media.get(query) ?? false;
      },
      media: query,
      onchange: null,
      addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => {
        if (!listeners.has(query)) listeners.set(query, new Set());
        listeners.get(query)?.add(listener);
      },
      removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) => {
        listeners.get(query)?.delete(listener);
      },
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => true,
    };
    return list as unknown as MediaQueryList;
  };
  (globalThis as { setMedia?: (query: string, matches: boolean) => void }).setMedia = (
    query,
    matches,
  ) => {
    media.set(query, matches);
    for (const listener of listeners.get(query) ?? []) {
      listener({ matches, media: query } as MediaQueryListEvent);
    }
  };
  afterEach(() => {
    media.clear();
    listeners.clear();
  });

  class Observer {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
    takeRecords = (): never[] => [];
  }
  const target = window as unknown as Record<string, unknown>;
  target["IntersectionObserver"] = Observer;
  target["ResizeObserver"] = Observer;
  const element = Element.prototype as unknown as Record<string, unknown>;
  element["scrollIntoView"] = vi.fn();
  element["scrollTo"] = vi.fn();
}
