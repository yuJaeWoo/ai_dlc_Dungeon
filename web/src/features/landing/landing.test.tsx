import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "@/test/axe";
import { apiError, stubFetch } from "@/test/fetch";
import { navigation } from "@/test/navigation";
import { renderScreen } from "@/test/render";
import { Landing } from "./Landing";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Landing", () => {
  it("US-1, W-NAV-5, W-TEXT-2, W-TEXT-3: 소개, 로그인 링크, 예시임을 밝힌 대화, 룰의 출처를 보여 준다", async () => {
    stubFetch({ "GET /me": apiError("unauthenticated", "x", 401) });
    renderScreen(<Landing notice={null} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "무엇이든 제안하세요. GM이 판정합니다." }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "카카오로 로그인" })).toHaveAttribute(
      "href",
      "/api/auth/kakao/start",
    );
    expect(screen.getByText(/실제 판정 결과가 아닙니다/)).toBeInTheDocument();
    for (const kind of ["가능", "조건부 가능", "주사위", "불가능"]) {
      expect(screen.getByText(kind)).toBeInTheDocument();
    }
    expect(screen.getByText(/SRD 5\.2\.1/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /CC-BY-4\.0 전문/ })).toHaveAttribute(
      "rel",
      "noopener noreferrer",
    );
    expect(screen.getByText(/30턴 모험에\s+2달러 안팎/)).toBeInTheDocument();
    expect(
      screen.getByText("AI는 판정하고 쓰고, 계산과 상태는 코드가 맡습니다"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
    await expectNoA11yViolations();
    expect(navigation.router.replace).not.toHaveBeenCalled();
  });

  it("W-NAV-1: 이미 로그인한 사람은 홈으로 넘긴다", async () => {
    stubFetch({ "GET /me": { id: "u1", displayName: "모험가" } });
    renderScreen(<Landing notice={null} />);
    await waitFor(() => {
      expect(navigation.router.replace).toHaveBeenCalledWith("/home");
    });
  });

  it("W-NAV-4, W-ERR-4: 로그인 실패와 로그인이 풀린 것을 버튼 위에 알린다", () => {
    stubFetch({ "GET /me": apiError("unauthenticated", "x", 401) });
    const first = renderScreen(<Landing notice="login_failed" />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "로그인하지 못했습니다. 다시 시도해 주세요.",
    );
    first.unmount();
    renderScreen(<Landing notice="expired" />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "로그인이 풀렸습니다. 다시 로그인해 주세요.",
    );
  });
});
