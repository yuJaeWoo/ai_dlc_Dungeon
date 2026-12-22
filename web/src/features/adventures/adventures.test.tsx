import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { takeSessionHandoff } from "@/lib/sessionHandoff";
import { expectNoA11yViolations } from "@/test/axe";
import { apiError, hang, stubFetch } from "@/test/fetch";
import {
  characterSummary,
  noKey,
  scenario,
  sessionDetail,
  summary,
  userKey,
} from "@/test/fixtures";
import { navigation } from "@/test/navigation";
import { renderScreen } from "@/test/render";
import { Adventures, startBlocker } from "./Adventures";

afterEach(() => {
  vi.unstubAllGlobals();
});

const base = () => ({
  "GET /sessions": [] as unknown[],
  "GET /scenarios": [scenario],
  "GET /characters": [
    characterSummary(),
    characterSummary({ id: "c2", name: "보르", activeSessionId: "s9" }),
  ],
  "GET /credential": userKey,
});

describe("Adventures", () => {
  it("W-ADV-1: 세션을 진행 중과 끝난 것으로 나눠 최근에 바뀐 것부터 보여 준다", async () => {
    stubFetch({
      ...base(),
      "GET /sessions": [
        summary({ id: "a", scenarioTitle: "먼저 한 모험", updatedAt: "2026-12-10T00:00:00Z" }),
        summary({ id: "b", scenarioTitle: "나중에 한 모험", updatedAt: "2026-12-16T00:00:00Z" }),
        summary({ id: "z", scenarioTitle: "끝낸 모험", status: "completed", endingTitle: "구출" }),
      ],
    });
    renderScreen(<Adventures />);
    const active = (await screen.findByRole("heading", { name: "진행 중" })).closest("section");
    await within(active as HTMLElement).findByText("나중에 한 모험");
    const titles = within(active as HTMLElement).getAllByText(/한 모험$/);
    expect(titles.map((node) => node.textContent)).toEqual(["나중에 한 모험", "먼저 한 모험"]);
    expect(
      within(active as HTMLElement).getAllByRole("link", { name: "이어 하기" })[0],
    ).toHaveAttribute("href", "/play/b");
    const done = screen
      .getByRole("heading", { name: "끝난 모험" })
      .closest("section") as HTMLElement;
    expect(within(done).getByText("결말: 구출")).toBeInTheDocument();
    expect(within(done).getByRole("link", { name: "다시 읽기" })).toHaveAttribute(
      "href",
      "/play/z",
    );
    await expectNoA11yViolations();
  });

  it("US-4, W-ADV-2, W-ADV-4: 시나리오와 캐릭터를 골라 시작하면 기다리는 화면을 거쳐 플레이로 간다", async () => {
    let finish: (response: Response) => void = () => undefined;
    const { calls } = stubFetch({
      ...base(),
      "POST /sessions": () => new Promise<Response>((resolve) => (finish = resolve)),
    });
    renderScreen(<Adventures />);
    expect(await screen.findByText("진행 중인 모험이 없습니다.")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "끝난 모험" })).toBeNull();
    // 시나리오가 하나뿐이면 골라 둔다
    expect(await screen.findByRole("radio", { name: /버려진 방앗간/ })).toBeChecked();
    const start = screen.getByRole("button", { name: "새 모험 시작" });
    expect(start).toBeDisabled();
    expect(screen.getByText("캐릭터를 골라 주세요.")).toBeInTheDocument();
    // 모험 중인 캐릭터는 보이되 고를 수 없고 까닭이 적혀 있다
    expect(screen.getByRole("radio", { name: /보르/ })).toBeDisabled();
    expect(screen.getByText("다른 모험을 하고 있어 고를 수 없습니다.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: /아린/ }));
    await userEvent.click(start);
    expect(
      await screen.findByRole("heading", { name: "GM이 첫 장면을 준비하고 있습니다" }),
    ).toBeInTheDocument();
    expect(screen.getByText("길면 수십 초가 걸립니다.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "새 모험 시작" })).toBeNull();
    finish(new Response(JSON.stringify(sessionDetail()), { status: 201 }));
    await waitFor(() => {
      expect(navigation.router.push).toHaveBeenCalledWith("/play/s1");
    });
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      characterId: "c1",
      scenarioId: "abandoned-mill",
    });
    // 응답을 플레이 화면에 그대로 넘긴다
    expect(takeSessionHandoff("s1")?.summary.id).toBe("s1");
    expect(takeSessionHandoff("s1")).toBeNull();
  });

  it("W-ADV-3: 시작할 수 없는 까닭과 그것을 푸는 화면으로 가는 링크를 보여 준다", async () => {
    stubFetch({ ...base(), "GET /credential": noKey });
    renderScreen(<Adventures />);
    expect(await screen.findByText(/API 키를 먼저 등록해 주세요/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "API 키 설정으로" })).toHaveAttribute(
      "href",
      "/settings/key",
    );
    expect(screen.getByRole("button", { name: "새 모험 시작" })).toBeDisabled();
    expect(startBlocker(userKey, [])?.href).toBe("/characters/new");
    expect(startBlocker(userKey, [characterSummary({ activeSessionId: "s" })])?.text).toMatch(
      /모든 캐릭터가 모험 중/,
    );
    expect(startBlocker(userKey, [characterSummary()])).toBeNull();
  });

  it("W-ADV-5: 시작이 실패하면 모험 화면으로 돌아와 까닭을 보여 주고 고른 것은 남는다", async () => {
    const routes = stubFetch({
      ...base(),
      "POST /sessions": apiError("key_invalid", "API 키가 거절됐다.", 400),
    });
    renderScreen(<Adventures />);
    await userEvent.click(await screen.findByRole("radio", { name: /아린/ }));
    await userEvent.click(screen.getByRole("button", { name: "새 모험 시작" }));
    expect(await screen.findByText("API 키가 거절됐다.")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: "API 키 설정으로" })[0]).toHaveAttribute(
      "href",
      "/settings/key",
    );
    expect(screen.getByRole("radio", { name: /아린/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /버려진 방앗간/ })).toBeChecked();

    routes.routes["POST /sessions"] = apiError("gm_unavailable", "GM과 연결하지 못했다.", 503);
    await userEvent.click(screen.getByRole("button", { name: "새 모험 시작" }));
    expect(await screen.findByText("GM과 연결하지 못했다.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeEnabled();

    routes.routes["POST /sessions"] = apiError("character_busy", "x", 409);
    await userEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    expect(await screen.findByText("이 캐릭터는 다른 모험을 하고 있습니다.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /아린/ })).not.toBeChecked();
  });

  it("US-15, W-ADV-6: 지우기는 확인 창을 거치고 잃는 것을 다르게 알린다", async () => {
    const routes = stubFetch({
      ...base(),
      "GET /sessions": [
        summary(),
        summary({ id: "z", scenarioTitle: "끝낸 모험", status: "completed" }),
      ],
      "DELETE /sessions/s1": new Response(null, { status: 204 }),
    });
    renderScreen(<Adventures />);
    await userEvent.click(await screen.findByRole("button", { name: "끝낸 모험 지우기" }));
    expect(
      screen.getByText(/대화 기록이 사라집니다. 캐릭터가 얻은 것은 그대로입니다/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "그만두기" }));
    expect(routes.calls.some((call) => call.method === "DELETE")).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "버려진 방앗간 지우기" }));
    const dialog = screen.getByRole("dialog", { name: "모험을 지울까요?" });
    expect(within(dialog).getByText("버려진 방앗간 · 아린")).toBeInTheDocument();
    expect(
      within(dialog).getByText(/이 모험에서 얻은 것은 캐릭터에 남지 않습니다/),
    ).toBeInTheDocument();
    routes.routes["GET /sessions"] = [];
    await userEvent.click(within(dialog).getByRole("button", { name: "지우기" }));
    expect(await screen.findByText("진행 중인 모험이 없습니다.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("W-ADV-7: 지우기가 turn_in_progress로 거절되면 까닭을 창 안에 보여 준다", async () => {
    const routes = stubFetch({
      ...base(),
      "GET /sessions": [summary()],
      "DELETE /sessions/s1": apiError("turn_in_progress", "x", 409),
    });
    renderScreen(<Adventures />);
    await userEvent.click(await screen.findByRole("button", { name: "버려진 방앗간 지우기" }));
    await userEvent.click(screen.getByRole("button", { name: "지우기" }));
    expect(
      await screen.findByText("처리 중인 행동이 끝난 뒤에 지울 수 있습니다."),
    ).toBeInTheDocument();
    routes.routes["DELETE /sessions/s1"] = apiError("not_found", "x", 404);
    await userEvent.click(screen.getByRole("button", { name: "지우기" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("W-ERR-6: 목록을 불러오지 못하면 그 자리에 다시 시도를 준다", async () => {
    stubFetch({
      "GET /sessions": apiError("internal", "x", 500),
      "GET /scenarios": [],
      "GET /characters": hang,
      "GET /credential": apiError("internal", "x", 500),
    });
    renderScreen(<Adventures />);
    expect(await screen.findAllByRole("button", { name: "다시 시도" })).toHaveLength(2);
    expect(await screen.findByText("지금은 고를 수 있는 시나리오가 없습니다.")).toBeInTheDocument();
  });
});
