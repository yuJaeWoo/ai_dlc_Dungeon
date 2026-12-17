import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "@/test/axe";
import { apiError, hang, stubFetch } from "@/test/fetch";
import { noKey, serverKey, userKey } from "@/test/fixtures";
import { renderScreen } from "@/test/render";
import { KeySettings, keyErrorText } from "./KeySettings";

afterEach(() => {
  vi.unstubAllGlobals();
});

const SECRET = "sk-ant-test-secret-9999";

describe("KeySettings", () => {
  it("US-2, W-KEY-1, W-KEY-3, W-TEXT-4: 네 가지 안내를 접지 않고 보여 주고, 입력 칸은 가려져 있다", async () => {
    stubFetch({ "GET /credential": noKey });
    renderScreen(<KeySettings from={null} />);
    for (const title of ["보관과 전송", "예상 비용", "전용 키 권고", "삭제"]) {
      expect(screen.getByText(title)).toBeVisible();
    }
    expect(screen.getByText(/어림한 값이며/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Claude Console에서 키 만들기/ })).toHaveAttribute(
      "target",
      "_blank",
    );
    const input = await screen.findByLabelText("Claude API 키");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveAttribute("autocomplete", "off");
    expect(screen.getByRole("button", { name: "등록" })).toBeDisabled();
    expect(screen.queryByRole("link", { name: "모험으로 돌아가기" })).toBeNull();
    await expectNoA11yViolations();
  });

  it("W-KEY-2, W-KEY-4, W-NAV-6: 등록에 성공하면 입력을 비우고 가린 키와 돌아가는 링크를 보여 준다", async () => {
    const { calls } = stubFetch({ "GET /credential": noKey, "PUT /credential": userKey });
    const { client } = renderScreen(<KeySettings from="/play/s1" />);
    expect(screen.getByRole("link", { name: "모험으로 돌아가기" })).toHaveAttribute(
      "href",
      "/play/s1",
    );
    await userEvent.type(await screen.findByLabelText("Claude API 키"), ` ${SECRET} `);
    await userEvent.click(screen.getByRole("button", { name: "등록" }));
    expect(await screen.findByText("키를 등록했습니다.")).toBeInTheDocument();
    expect(screen.getByText("sk-ant-…1234")).toBeInTheDocument();
    expect(screen.queryByLabelText("Claude API 키")).toBeNull();
    expect(calls.find((call) => call.method === "PUT")?.body).toEqual({ apiKey: SECRET });
    expect(document.body.innerHTML).not.toContain(SECRET);
    // 도구가 입력을 보관하지 않는다
    expect(
      JSON.stringify(
        client
          .getMutationCache()
          .getAll()
          .map((entry) => entry.state),
      ),
    ).not.toContain(SECRET);
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((entry) => entry.state),
      ),
    ).not.toContain(SECRET);
    expect(screen.getAllByRole("link", { name: "모험으로 돌아가기" })).toHaveLength(1);
  });

  it("W-KEY-7: key_invalid면 입력 칸 아래에 안내하고 입력한 값은 남긴다. 오류의 글에 키가 없다", async () => {
    const routes = stubFetch({
      "GET /credential": noKey,
      "PUT /credential": apiError("key_invalid", "API 키가 거절됐다. 키를 확인해 달라."),
    });
    renderScreen(<KeySettings from={null} />);
    const input = await screen.findByLabelText("Claude API 키");
    await userEvent.type(input, SECRET);
    await userEvent.click(screen.getByRole("button", { name: "등록" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("API 키가 거절됐다. 키를 확인해 달라.");
    expect(alert.textContent).not.toContain(SECRET);
    expect(input).toHaveValue(SECRET);
    expect(input).toBeInvalid();

    routes.routes["PUT /credential"] = apiError("gm_unavailable", "x", 503);
    await userEvent.click(screen.getByRole("button", { name: "등록" }));
    expect(await screen.findByText(/지금은 키를 확인할 수 없습니다/)).toBeInTheDocument();
    expect(keyErrorText({ code: "internal", message: "", fields: [], network: true })).toMatch(
      /연결을 확인/,
    );
  });

  it("W-KEY-3: 서버가 키를 확인하는 동안 버튼을 막는다", async () => {
    const { calls } = stubFetch({ "GET /credential": noKey, "PUT /credential": hang });
    renderScreen(<KeySettings from={null} />);
    await userEvent.type(await screen.findByLabelText("Claude API 키"), SECRET);
    await userEvent.click(screen.getByRole("button", { name: "등록" }));
    const busy = await screen.findByRole("button", { name: "확인하는 중" });
    expect(busy).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Claude API 키"), "{Enter}");
    expect(calls.filter((call) => call.method === "PUT")).toHaveLength(1);
  });

  it("W-KEY-5: 등록된 키는 바꾸거나, 확인을 한 번 거쳐 지운다", async () => {
    const routes = stubFetch({
      "GET /credential": userKey,
      "DELETE /credential": apiError("internal", "x", 500),
    });
    renderScreen(<KeySettings from={null} />);
    expect(await screen.findByText("sk-ant-…1234")).toBeInTheDocument();
    expect(screen.queryByLabelText("Claude API 키")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "바꾸기" }));
    expect(screen.getByLabelText("Claude API 키")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "바꾸지 않기" }));
    expect(screen.queryByLabelText("Claude API 키")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "지우기" }));
    const dialog = screen.getByRole("dialog", { name: "키를 지울까요?" });
    expect(routes.calls.some((call) => call.method === "DELETE")).toBe(false);
    await userEvent.click(within(dialog).getByRole("button", { name: "그만두기" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "지우기" }));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "지우기" }),
    );
    expect(await screen.findByText("문제가 생겼습니다. 다시 시도해 주세요.")).toBeInTheDocument();
    routes.routes["DELETE /credential"] = noKey;
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "지우기" }),
    );
    expect(await screen.findByLabelText("Claude API 키")).toBeInTheDocument();
    expect(screen.queryByText("sk-ant-…1234")).toBeNull();
  });

  it("W-KEY-6: 서버의 키로 진행한다는 것을 알리고 내 키의 등록은 그대로 받는다", async () => {
    stubFetch({ "GET /credential": serverKey });
    renderScreen(<KeySettings from={null} />);
    expect(
      await screen.findByText(/서버에 설정된 키로 진행합니다. 내 키를 등록하면 내 키를 씁니다/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Claude API 키")).toBeInTheDocument();
  });

  it("W-ERR-6: 상태를 불러오지 못하면 다시 시도를 준다", async () => {
    stubFetch({ "GET /credential": apiError("internal", "x", 500) });
    renderScreen(<KeySettings from={null} />);
    expect(await screen.findByRole("button", { name: "다시 시도" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Claude API 키")).toBeNull();
  });
});
