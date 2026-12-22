import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { notifyUnauthenticated } from "@/api/authEvents";
import { mayLeave, setLeaveQuestion } from "@/lib/leaveGuard";
import { expectNoA11yViolations } from "@/test/axe";
import { apiError, hang, stubFetch } from "@/test/fetch";
import { navigation } from "@/test/navigation";
import { renderScreen } from "@/test/render";
import { AuthGate, signedOutPath, useSignedInUser } from "./AuthGate";

afterEach(() => {
  vi.unstubAllGlobals();
  setLeaveQuestion(null);
});

function Inside() {
  return <p>안쪽 화면 — {useSignedInUser().displayName}</p>;
}

const me = { id: "u1", displayName: "모험가" };

describe("AuthGate", () => {
  it("W-NAV-2: 확인이 끝나기 전에는 내용을 그리지 않고, 로그인했으면 메뉴와 함께 그린다", async () => {
    stubFetch({ "GET /me": me });
    renderScreen(
      <AuthGate>
        <Inside />
      </AuthGate>,
    );
    expect(screen.queryByText(/안쪽 화면/)).toBeNull();
    expect(screen.getByText("로그인을 확인하는 중")).toBeInTheDocument();
    expect(await screen.findByText("안쪽 화면 — 모험가")).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "주 메뉴" });
    expect(nav).toBeInTheDocument();
    for (const name of ["홈", "캐릭터", "모험", "API 키"]) {
      expect(screen.getByRole("link", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "홈" })).toHaveAttribute("aria-current", "page");
    await expectNoA11yViolations();
  });

  it("W-NAV-2: unauthenticated면 내용을 그리지 않고 시작 화면으로 보낸다", async () => {
    stubFetch({ "GET /me": apiError("unauthenticated", "로그인이 필요하다", 401) });
    renderScreen(
      <AuthGate>
        <Inside />
      </AuthGate>,
    );
    await waitFor(() => {
      expect(navigation.router.replace).toHaveBeenCalledWith("/");
    });
    expect(screen.queryByText(/안쪽 화면/)).toBeNull();
  });

  it("W-NAV-3, W-ERR-4: 어느 요청에서든 로그인이 풀리면 시작 화면으로 보낸다. 플레이 중이었으면 알림을 붙인다", async () => {
    navigation.pathname = "/play/s1";
    stubFetch({ "GET /me": me });
    renderScreen(
      <AuthGate>
        <Inside />
      </AuthGate>,
    );
    await screen.findByText(/안쪽 화면/);
    notifyUnauthenticated();
    expect(navigation.router.replace).toHaveBeenCalledWith("/?expired=1");
    expect(signedOutPath("/home")).toBe("/");
  });

  it("W-ERR-6: 서버에 닿지 못하면 까닭과 다시 시도를 보여 준다", async () => {
    stubFetch({ "GET /me": () => Promise.reject(new TypeError("offline")) });
    renderScreen(
      <AuthGate>
        <Inside />
      </AuthGate>,
    );
    expect(await screen.findByText(/연결을 확인해 주세요/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeInTheDocument();
    expect(navigation.router.replace).not.toHaveBeenCalled();
  });

  it("AuthGate 밖에서는 로그인한 사람을 쓸 수 없다", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => renderScreen(<Inside />)).toThrow();
    quiet.mockRestore();
  });
});

describe("TopNav", () => {
  it("W-NAV-5: 로그아웃은 요청을 보낸 뒤 시작 화면으로 간다", async () => {
    const { calls } = stubFetch({
      "GET /me": me,
      "POST /auth/logout": new Response(null, { status: 204 }),
    });
    renderScreen(
      <AuthGate>
        <Inside />
      </AuthGate>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "메뉴" }));
    expect(screen.getByRole("button", { name: "메뉴" })).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("button", { name: "로그아웃" }));
    await waitFor(() => {
      expect(navigation.router.replace).toHaveBeenCalledWith("/");
    });
    expect(calls.some((call) => call.url === "/api/auth/logout" && call.method === "POST")).toBe(
      true,
    );
  });

  it("W-NAV-5: 로그아웃 요청이 실패해도 시작 화면으로 보낸다", async () => {
    stubFetch({ "GET /me": me, "POST /auth/logout": apiError("internal", "x", 500) });
    renderScreen(
      <AuthGate>
        <Inside />
      </AuthGate>,
    );
    await userEvent.click(await screen.findByRole("button", { name: "로그아웃" }));
    await waitFor(() => {
      expect(navigation.router.replace).toHaveBeenCalledWith("/");
    });
  });

  it("W-PLAY-13: 턴을 처리하는 중에 떠나려 하면 한 번 묻는다", async () => {
    const { calls } = stubFetch({ "GET /me": me, "POST /auth/logout": hang });
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    renderScreen(
      <AuthGate>
        <Inside />
      </AuthGate>,
    );
    await screen.findByText(/안쪽 화면/);
    setLeaveQuestion("떠날까요?");
    await userEvent.click(screen.getByRole("button", { name: "로그아웃" }));
    expect(confirm).toHaveBeenCalledWith("떠날까요?");
    expect(calls.some((call) => call.url === "/api/auth/logout")).toBe(false);
    const link = screen.getByRole("link", { name: "모험" });
    const clicked = new MouseEvent("click", { bubbles: true, cancelable: true });
    link.dispatchEvent(clicked);
    expect(clicked.defaultPrevented).toBe(true);
    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole("button", { name: "로그아웃" }));
    expect(calls.some((call) => call.url === "/api/auth/logout")).toBe(true);
    // 한 번 허락하면 다시 묻지 않는다
    expect(mayLeave(() => false)).toBe(true);
  });
});
