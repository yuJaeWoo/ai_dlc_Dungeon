import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "@/test/axe";
import { apiError, hang, stubFetch } from "@/test/fetch";
import { characterSummary, noKey, serverKey, summary, userKey } from "@/test/fixtures";
import { renderScreen } from "@/test/render";
import { Home } from "./Home";
import { todosFor } from "./todos";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("홈의 할 일", () => {
  it("W-NAV-7: 빠진 것을 할 일로 보여 준다", () => {
    expect(todosFor(noKey, 0, 0).map((todo) => todo.key)).toEqual(["key", "character"]);
    expect(todosFor(userKey, 0, 0).map((todo) => todo.key)).toEqual(["character"]);
    expect(todosFor(userKey, 1, 0).map((todo) => todo.key)).toEqual(["adventure"]);
    expect(todosFor(noKey, 1, 0).map((todo) => todo.key)).toEqual(["key"]);
    expect(todosFor(userKey, 1, 1)).toEqual([]);
  });

  it("W-KEY-6: 서버의 키가 있으면 키 할 일은 나타나지 않는다", () => {
    expect(todosFor(serverKey, 1, 0).map((todo) => todo.key)).toEqual(["adventure"]);
  });
});

describe("Home", () => {
  it("W-NAV-7: 처음 온 사람에게 할 일과 빈 카드를 보여 주고 어느 화면도 막지 않는다", async () => {
    stubFetch({ "GET /characters": [], "GET /sessions": [], "GET /credential": noKey });
    renderScreen(<Home />);
    expect(
      await screen.findByRole("link", { name: "Claude API 키를 등록해 주세요" }),
    ).toHaveAttribute("href", "/settings/key");
    expect(screen.getByRole("link", { name: "첫 캐릭터를 만들어 보세요" })).toHaveAttribute(
      "href",
      "/characters/new",
    );
    expect(screen.getByText("진행 중인 모험이 없습니다.")).toBeInTheDocument();
    expect(screen.getByText("등록된 키가 없습니다.")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "모두 보기" })).toHaveLength(2);
    await expectNoA11yViolations();
  });

  it("US-14: 진행 중인 모험을 최근 것부터 셋까지, 캐릭터를 셋까지 보여 준다", async () => {
    stubFetch({
      "GET /characters": [1, 2, 3, 4].map((n) =>
        characterSummary({
          id: `c${n}`,
          name: `캐릭터${n}`,
          activeSessionId: n === 1 ? "s1" : null,
        }),
      ),
      "GET /sessions": [
        summary({ id: "old", scenarioTitle: "오래된 모험", updatedAt: "2026-12-01T00:00:00Z" }),
        summary({
          id: "s2",
          scenarioTitle: "둘째",
          updatedAt: "2026-12-16T00:00:00Z",
          turnCount: 4,
        }),
        summary({ id: "s3", scenarioTitle: "셋째", updatedAt: "2026-12-15T00:00:00Z" }),
        summary({ id: "s1", scenarioTitle: "첫째", updatedAt: "2026-12-17T00:00:00Z" }),
        summary({
          id: "done",
          scenarioTitle: "끝난 것",
          status: "completed",
          updatedAt: "2026-12-18T00:00:00Z",
        }),
      ],
      "GET /credential": userKey,
    });
    renderScreen(<Home />);
    expect(await screen.findByRole("link", { name: "첫째" })).toHaveAttribute("href", "/play/s1");
    expect(screen.getByRole("link", { name: "둘째" })).toBeInTheDocument();
    expect(screen.getByText(/4턴/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "오래된 모험" })).toBeNull();
    expect(screen.queryByRole("link", { name: "끝난 것" })).toBeNull();
    expect(screen.getByText(/모험 중/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "캐릭터4" })).toBeNull();
    expect(screen.getByText("sk-ant-…1234")).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "할 일" })).toBeNull();
  });

  it("W-ERR-5: 하나가 실패해도 나머지 카드는 그리고, 다 받기 전에는 할 일을 그리지 않는다", async () => {
    stubFetch({
      "GET /characters": apiError("internal", "x", 500),
      "GET /sessions": hang,
      "GET /credential": serverKey,
    });
    renderScreen(<Home />);
    expect(await screen.findByText("서버에 설정된 키로 진행합니다.")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "다시 시도" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "할 일" })).toBeNull();
  });
});
