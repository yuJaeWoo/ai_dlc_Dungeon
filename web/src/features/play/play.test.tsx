import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionDetail, TurnEvent } from "@aidlc-dungeon/shared";
import { mayLeave, setLeaveQuestion } from "@/lib/leaveGuard";
import { takeAutoResumeHold } from "@/lib/sessionHandoff";
import { FAILURE_REASON_TEXT, PLAY_TEXT, STAGE_TEXT, SUGGESTIONS } from "@/lib/text";
import { expectNoA11yViolations } from "@/test/axe";
import { apiError, json, sseStream, stubFetch } from "@/test/fetch";
import {
  damageRoll,
  opening,
  sessionDetail,
  sheet,
  summary,
  testRoll,
  visibleState,
} from "@/test/fixtures";
import { NARROW_QUERY, REDUCED_MOTION_QUERY, setMedia } from "@/test/media";
import { renderScreen } from "@/test/render";
import { PlayScreen } from "./PlayScreen";

// 그리기는 가짜로 바꾼다. 굴림판의 동작만 본다 (WP-10)
vi.mock("./dice/DiceCanvas", () => ({
  DiceCanvas: ({ roll }: { roll: { key: number } | null }) => (
    <div data-testid="dice-canvas" data-rolling={roll !== null} />
  ),
}));

beforeEach(() => {
  // 대부분의 테스트는 연출 없이 본다
  setMedia(REDUCED_MOTION_QUERY, true);
  setMedia(NARROW_QUERY, false);
});

afterEach(() => {
  vi.unstubAllGlobals();
  setLeaveQuestion(null);
});

type Stream = ReturnType<typeof sseStream>;

/** 턴을 보낼 때마다 새 스트림을 주는 가짜 서버 */
function server(
  detail: SessionDetail | (() => SessionDetail) = sessionDetail(),
  extra: Record<string, unknown> = {},
) {
  const streams: Stream[] = [];
  const open = (): Response => {
    const stream = sseStream();
    streams.push(stream);
    return stream.response;
  };
  const fake = stubFetch({
    "GET /sessions/s1": () => json(typeof detail === "function" ? detail() : detail),
    "POST /sessions/s1/turns": open,
    "POST /sessions/s1/turns/t0/narration": open,
    "POST /sessions/s1/turns/t1/narration": open,
    ...(extra as Record<string, object>),
  });
  const send = async (...events: TurnEvent[]): Promise<void> => {
    await act(async () => {
      for (const event of events) streams.at(-1)?.send(event);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  };
  return { ...fake, streams, send };
}

/** 대화 기록 안에서 찾는다. 같은 글이 낭독기의 알림 자리에도 있다 */
const log = () => within(screen.getByRole("group", { name: "대화 기록" }));

const input = (): Promise<HTMLElement> => screen.findByRole("textbox", { name: "행동" });

async function submit(text = "문을 연다"): Promise<void> {
  const user = userEvent.setup();
  await user.type(await input(), `${text}{Enter}`);
}

const begin: TurnEvent[] = [
  { type: "turn_started", turnId: "t1" },
  { type: "stage", stage: "adjudicating" },
];
const hurt = visibleState({ character: sheet({ hp: 7 }) });

const interrupted = (): SessionDetail =>
  sessionDetail({
    summary: summary({ turnCount: 1 }),
    transcript: [
      opening,
      { role: "player", turnId: "t0", text: "둘러본다" },
      { role: "gm", turnId: "t0", text: "마당은", rolls: [], complete: false },
    ],
    pendingTurnId: "t0",
  });

describe("PlayScreen: 한 턴의 흐름", () => {
  it("US-4, W-PLAY-11: 모험을 열면 첫 장면과 제안 예시, 입력창이 보인다", async () => {
    server();
    renderScreen(<PlayScreen sessionId="s1" />);
    expect(await screen.findByText(opening.text)).toBeInTheDocument();
    expect(await input()).toBeEnabled();
    const first = SUGGESTIONS[0]?.text ?? "";
    await userEvent.click(screen.getByRole("button", { name: first }));
    expect(await input()).toHaveValue(first);
    expect(await input()).toHaveFocus();
    await expectNoA11yViolations();
  });

  it("US-5, W-PLAY-1, W-PLAY-4, W-PLAY-6: 보내면 단계가 보이고, 서술은 다 오기 전에 앞부분부터 보인다", async () => {
    const { calls, send } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    await submit("  문을 연다  ");
    expect(calls.at(-1)).toMatchObject({
      url: "/api/sessions/s1/turns",
      body: { text: "문을 연다" },
    });
    expect(screen.getByText(STAGE_TEXT.submitting)).toBeInTheDocument();
    expect(await input()).toBeDisabled();
    expect(await input()).toHaveValue("");
    expect(screen.queryByRole("region", { name: "제안 예시" })).toBeNull();

    await send(...begin);
    expect(screen.getByTestId("stage")).toHaveTextContent(STAGE_TEXT.adjudicating);
    await send({ type: "stage", stage: "retrying" });
    expect(screen.getByTestId("stage")).toHaveTextContent(STAGE_TEXT.retrying);
    await send({ type: "stage", stage: "narrating" });
    expect(screen.getByTestId("stage")).toHaveTextContent(STAGE_TEXT.narrating);
    await send({ type: "narration_delta", text: "문이 " });
    expect(log().getByText(/문이/)).toBeInTheDocument();
    expect(screen.queryByTestId("stage")).toBeNull();
    expect(await input()).toBeDisabled();

    await send(
      { type: "narration_delta", text: "열린다." },
      { type: "turn_completed", turnId: "t1", sessionStatus: "active" },
    );
    expect(log().getByText("문이 열린다.")).toBeInTheDocument();
    await waitFor(async () => {
      expect(await input()).toBeEnabled();
    });
    expect(await input()).toHaveFocus();
    // 서술 전체를 낭독기에 한 번에 전한다 (WP-14)
    expect(screen.getByRole("status")).toHaveTextContent("문이 열린다.");
    await expectNoA11yViolations();
  });

  it("W-PLAY-7, W-PLAY-12: 글은 글자 그대로 그리고 판정 유형의 딱지가 없다", async () => {
    const { send } = server();
    const { container } = renderScreen(<PlayScreen sessionId="s1" />);
    await submit("<b>문</b>을 연다");
    await send(
      ...begin,
      {
        type: "narration_delta",
        text: "<img src=x onerror=alert(1)> [링크](http://example.com)\n둘째 줄",
      },
      { type: "turn_completed", turnId: "t1", sessionStatus: "active" },
    );
    expect(container.querySelector("article img, article a, article b")).toBeNull();
    expect(log().getByText(/<img src=x/)).toHaveTextContent("[링크](http://example.com)");
    expect(screen.getByText("<b>문</b>을 연다")).toBeInTheDocument();
    expect(screen.queryByText(/조건부 가능|불가능/)).toBeNull();
  });

  it("W-PLAY-2: 글자 수와 500을 보여 주고 500자를 넘으면 보낼 수 없다", async () => {
    const { calls } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    const field = await input();
    expect(screen.getByText("0 / 500")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "보내기" })).toBeDisabled();
    fireEvent.change(field, { target: { value: "가".repeat(501) } });
    expect(screen.getByText("501 / 500")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "보내기" })).toBeDisabled();
    fireEvent.keyDown(field, { key: "Enter" });
    expect(calls.filter((call) => call.method === "POST")).toEqual([]);
    fireEvent.change(field, { target: { value: "가".repeat(500) } });
    expect(screen.getByRole("button", { name: "보내기" })).toBeEnabled();
  });

  it("W-PLAY-3: 한글을 조합하는 중의 Enter와 Shift+Enter는 보내지 않는다", async () => {
    const { calls } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    const field = await input();
    fireEvent.change(field, { target: { value: "문을 연다" } });
    fireEvent.keyDown(field, { key: "Enter", isComposing: true });
    fireEvent.keyDown(field, { key: "Enter", keyCode: 229 });
    fireEvent.keyDown(field, { key: "Enter", shiftKey: true });
    expect(calls.filter((call) => call.method === "POST")).toEqual([]);
    fireEvent.keyDown(field, { key: "Enter" });
    expect(calls.filter((call) => call.method === "POST")).toHaveLength(1);
  });

  it("W-PLAY-10: 턴이 처리되는 중에 떠나려 하면 한 번 묻는다", async () => {
    const { send } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    await input();
    const ask = vi.fn(() => false);
    expect(mayLeave(ask)).toBe(true);
    await submit();
    await send(...begin);
    expect(mayLeave(ask)).toBe(false);
    expect(ask).toHaveBeenCalledWith(PLAY_TEXT.leaveConfirm);
    await send({ type: "turn_completed", turnId: "t1", sessionStatus: "active" });
    await waitFor(() => {
      expect(mayLeave(ask)).toBe(true);
    });
  });

  it("W-PLAY-9: 위로 올려 읽고 있으면 따라가지 않고 '새 내용'을 알린다", async () => {
    const { send } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    await submit();
    const log = screen.getByRole("group", { name: "대화 기록" });
    Object.defineProperties(log, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 300 },
    });
    log.scrollTop = 100;
    fireEvent.scroll(log);
    await send(...begin, { type: "narration_delta", text: "문이 열린다." });
    const more = await screen.findByRole("button", { name: /새 내용/ });
    expect(log.scrollTop).toBe(100);
    await userEvent.click(more);
    expect(log.scrollTop).toBe(1000);
    expect(screen.queryByRole("button", { name: /새 내용/ })).toBeNull();
  });
});

describe("PlayScreen: 굴림과 상태", () => {
  it("US-8, US-13, W-ROLL-3, W-CHANGE-3: 굴림을 연출한 뒤에 결과, 변화 줄, 패널의 값을 차례로 보인다", async () => {
    setMedia(REDUCED_MOTION_QUERY, false);
    const { send } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    const tray = await screen.findByTestId("dice-tray");
    expect(tray).toHaveAttribute("aria-hidden", "true");
    expect(tray).toHaveAttribute("data-active", "false");
    await submit();
    await send(
      ...begin,
      { type: "roll", roll: damageRoll },
      { type: "state_updated", state: hurt },
    );
    expect(tray).toHaveAttribute("data-active", "true");
    expect(screen.getByTestId("dice-canvas")).toHaveAttribute("data-rolling", "true");
    expect(screen.getByText(/주사위를 굴리는 중/)).toBeInTheDocument();
    // 연출이 끝나기 전에는 결과가 드러나지 않는다
    expect(screen.queryByText("HP 11 → 7")).toBeNull();
    const panel = screen.getByRole("complementary", { name: "캐릭터" });
    expect(within(panel).getByRole("progressbar", { name: "HP" })).toHaveAttribute(
      "aria-valuenow",
      "11",
    );

    expect(await screen.findByText("HP 11 → 7", undefined, { timeout: 2500 })).toBeInTheDocument();
    expect(tray).toHaveAttribute("data-active", "false");
    expect(within(panel).getByRole("progressbar", { name: "HP" })).toHaveAttribute(
      "aria-valuenow",
      "7",
    );
    expect(within(panel).getByText("최근 굴림")).toBeInTheDocument();
    const order = screen
      .getByRole("group", { name: "대화 기록" })
      .querySelectorAll("ul[aria-label]");
    expect([...order].map((node) => node.getAttribute("aria-label"))).toEqual(["굴림", "변화"]);
    await expectNoA11yViolations();
  });

  it("W-ROLL-6: Esc나 굴림판을 누르면 남은 연출을 건너뛴다", async () => {
    setMedia(REDUCED_MOTION_QUERY, false);
    const { send } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    const tray = await screen.findByTestId("dice-tray");
    await submit();
    await send(...begin, { type: "roll", roll: testRoll }, { type: "roll", roll: damageRoll });
    expect(screen.getAllByText(/주사위를 굴리는 중/)).toHaveLength(2);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByText(/주사위를 굴리는 중/)).toBeNull();
    expect(tray).toHaveAttribute("data-active", "false");
  });

  it("W-ROLL-5, WP-10: 움직임 줄이기면 굴림판이 없고 결과가 곧바로 보인다", async () => {
    const { send } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    await submit();
    await send(...begin, { type: "roll", roll: testRoll }, { type: "state_updated", state: hurt });
    expect(screen.queryByTestId("dice-tray")).toBeNull();
    expect(screen.queryByText(/주사위를 굴리는 중/)).toBeNull();
    expect(screen.getByText("HP 11 → 7")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("HP 11에서 7");
  });

  it("US-11, WP-13: 좁은 화면에서는 두 탭이고 HP와 방어도가 늘 보이며, 새 내용은 점으로 알린다", async () => {
    setMedia(NARROW_QUERY, true);
    const { send } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    await submit();
    const chatTab = screen.getByRole("tab", { name: "대화" });
    const sheetTab = screen.getByRole("tab", { name: "캐릭터" });
    expect(chatTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("11/11")).toBeInTheDocument();
    await userEvent.click(sheetTab);
    expect(sheetTab).toHaveAttribute("aria-selected", "true");
    // 대화는 문서에 남아 있고 숨겨질 뿐이다
    expect(screen.getByText(opening.text)).toBeInTheDocument();
    expect(screen.getByRole("tabpanel", { name: "캐릭터" })).toBeVisible();

    await send(...begin, { type: "roll", roll: testRoll }, { type: "state_updated", state: hurt });
    // 화면을 저절로 바꾸지 않는다
    expect(sheetTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /^대화\s*새 내용$/ })).toBeInTheDocument();
    expect(screen.getByText("7/11")).toBeInTheDocument();
    await expectNoA11yViolations();
    await userEvent.click(screen.getByRole("tab", { name: /대화/ }));
    expect(screen.getByRole("tab", { name: "대화" })).toHaveAttribute("aria-selected", "true");
  });

  it("W-PLAY-13: 고를 주문이 있으면 띠가 남고, 누르면 후보를 받아 창을 연다", async () => {
    const leveled = visibleState({ character: sheet({ pendingSpellPicks: 1 }) });
    const offer = {
      picks: 1,
      maxSpellLevel: 1,
      candidates: [{ id: "shield", name: "방패", level: 1, school: "방호", description: "막는다" }],
    };
    let withOffer = false;
    const { calls } = server(
      () => sessionDetail({ state: leveled, spellChoice: withOffer ? offer : null }),
      { "POST /sessions/s1/spells": () => json(sessionDetail()) },
    );
    renderScreen(<PlayScreen sessionId="s1" />);
    expect(await screen.findByText(PLAY_TEXT.spellChoice)).toBeInTheDocument();
    // 행동을 막지 않는다
    expect(await input()).toBeEnabled();
    withOffer = true;
    await userEvent.click(screen.getByRole("button", { name: "주문 고르기" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("checkbox", { name: /방패/ }));
    await userEvent.click(within(dialog).getByRole("button", { name: "이 주문으로 정하기" }));
    await waitFor(() => {
      expect(screen.queryByText(PLAY_TEXT.spellChoice)).toBeNull();
    });
    expect(calls.at(-1)).toMatchObject({
      url: "/api/sessions/s1/spells",
      body: { spellIds: ["shield"] },
    });
  });
});

describe("PlayScreen: 실패와 재개", () => {
  it("W-FAIL-1: 스트림 전에 거절되면 글이 입력창에 돌아오고 까닭이 보인다", async () => {
    server(sessionDetail(), {
      "POST /sessions/s1/turns": () => apiError("key_missing", "API 키를 먼저 등록해 주세요.", 409),
    });
    renderScreen(<PlayScreen sessionId="s1" />);
    await submit();
    expect(
      (await screen.findByText("API 키를 먼저 등록해 주세요.")).closest('[role="alert"]'),
    ).not.toBeNull();
    expect(await input()).toHaveValue("문을 연다");
    expect(await input()).toBeEnabled();
    expect(screen.queryByRole("article", { name: "플레이어" })).toBeNull();
  });

  it("W-FAIL-2, W-FAIL-3, W-FAIL-4, W-FAIL-6: 다시 보낼 수 있는 실패는 까닭과 '다시 보내기', '고쳐 쓰기'를 보인다", async () => {
    const { calls, send } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    await submit();
    await send(...begin, {
      type: "turn_failed",
      reason: "ruling_rejected",
      retry: "resend_action",
    });
    expect(screen.getByText(PLAY_TEXT.notSent)).toBeInTheDocument();
    expect(log().getByText(FAILURE_REASON_TEXT.ruling_rejected)).toBeInTheDocument();
    expect(await input()).toBeEnabled();
    const posts = (): number => calls.filter((call) => call.method === "POST").length;
    // 스스로 다시 보내지 않는다
    expect(posts()).toBe(1);
    await userEvent.click(screen.getByRole("button", { name: "다시 보내기" }));
    expect(posts()).toBe(2);
    expect(calls.at(-1)?.body).toEqual({ text: "문을 연다" });
    await send(...begin, { type: "turn_failed", reason: "gm_unavailable", retry: "resend_action" });
    expect(screen.getAllByText(PLAY_TEXT.notSent)).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "고쳐 쓰기" }));
    expect(screen.queryByText(PLAY_TEXT.notSent)).toBeNull();
    expect(await input()).toHaveValue("문을 연다");
    await expectNoA11yViolations();
  });

  it("W-FAIL-5: 판정 단계의 키 문제면 키 설정의 링크와 보낸 글을 복사하는 단추를 보인다", async () => {
    const { send } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    const user = userEvent.setup();
    await user.type(await input(), "문을 연다{Enter}");
    await send(...begin, { type: "turn_failed", reason: "key_invalid", retry: "fix_key" });
    expect(log().getByText(FAILURE_REASON_TEXT.key_invalid)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "API 키 설정으로" })).toHaveAttribute(
      "href",
      "/settings/key?from=%2Fplay%2Fs1",
    );
    expect(screen.getByText(PLAY_TEXT.copyHint)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "보낸 글 복사" }));
    expect(await screen.findByRole("button", { name: "복사했습니다" })).toBeInTheDocument();
    expect(await window.navigator.clipboard.readText()).toBe("문을 연다");
    expect(await input()).toBeEnabled();
  });

  it("W-FAIL-5, W-RESUME-1, W-RESUME-3: 서술 단계의 키 문제면 입력창이 막히고, 다녀온 뒤에도 자동으로 받지 않는다", async () => {
    const { calls, send } = server();
    renderScreen(<PlayScreen sessionId="s1" />);
    await submit();
    await send(
      ...begin,
      { type: "state_updated", state: hurt },
      { type: "stage", stage: "narrating" },
      { type: "turn_failed", reason: "key_invalid", retry: "fix_key" },
    );
    expect(await input()).toBeDisabled();
    expect(screen.queryByRole("button", { name: "보낸 글 복사" })).toBeNull();
    expect(calls.filter((call) => call.url.endsWith("/narration"))).toEqual([]);
    const link = screen.getByRole("link", { name: "API 키 설정으로" });
    link.addEventListener("click", (event) => {
      event.preventDefault();
    });
    await userEvent.click(link);
    expect(takeAutoResumeHold("s1")).toBe(true);
  });

  it("US-14, W-RESUME-2, W-RESUME-4: 끊긴 서술이 있는 모험을 열면 자동으로 한 번 다시 받아 새 글로 채운다", async () => {
    const { calls, send } = server(interrupted());
    renderScreen(<PlayScreen sessionId="s1" />);
    expect(await screen.findByText(STAGE_TEXT.resuming)).toBeInTheDocument();
    await waitFor(() => {
      expect(calls.at(-1)?.url).toBe("/api/sessions/s1/turns/t0/narration");
    });
    expect(await input()).toBeDisabled();
    await send(
      { type: "turn_started", turnId: "t0" },
      { type: "stage", stage: "narrating" },
      { type: "narration_delta", text: "마당은 조용하다." },
      { type: "turn_completed", turnId: "t0", sessionStatus: "active" },
    );
    expect(log().getByText("마당은 조용하다.")).toBeInTheDocument();
    expect(screen.queryByText(PLAY_TEXT.narrationInterrupted)).toBeNull();
    expect(await input()).toBeEnabled();
  });

  it("W-RESUME-2: 자동으로 받은 것도 끊기면 '서술 이어 받기'를 누를 때만 다시 부른다", async () => {
    const { calls, send } = server(interrupted());
    renderScreen(<PlayScreen sessionId="s1" />);
    await screen.findByText(STAGE_TEXT.resuming);
    await send({ type: "turn_failed", reason: "gm_unavailable", retry: "resume_narration" });
    const resumes = (): number => calls.filter((call) => call.url.endsWith("/narration")).length;
    expect(resumes()).toBe(1);
    expect(log().getByText(FAILURE_REASON_TEXT.gm_unavailable)).toBeInTheDocument();
    expect(await input()).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "서술 이어 받기" }));
    expect(resumes()).toBe(2);
  });

  it("W-FAIL-7, WP-6: 스트림이 끊기면 세션을 다시 받아 서버의 상태대로 그린다", async () => {
    let detail = sessionDetail();
    const { calls, send, streams } = server(() => detail);
    renderScreen(<PlayScreen sessionId="s1" />);
    await submit();
    await send(...begin);
    detail = sessionDetail({
      summary: summary({ turnCount: 1 }),
      transcript: [
        opening,
        { role: "player", turnId: "t1", text: "문을 연다" },
        { role: "gm", turnId: "t1", text: "문이 열린다.", rolls: [], complete: true },
      ],
    });
    await act(async () => {
      streams.at(-1)?.close();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByTestId("stage")).toHaveTextContent(STAGE_TEXT.reconnecting);
    expect(screen.getByRole("alert")).toHaveTextContent(STAGE_TEXT.reconnecting);
    expect(
      await screen.findByText("문이 열린다.", undefined, { timeout: 2500 }),
    ).toBeInTheDocument();
    expect(calls.filter((call) => call.method === "GET")).toHaveLength(2);
    expect(await input()).toBeEnabled();
  });
});

describe("PlayScreen: 결말과 열기의 실패", () => {
  it("US-15, W-PLAY-8: 끝난 모험에는 입력창이 없고 결말과 다음에 할 일이 있다", async () => {
    server(
      sessionDetail({
        summary: summary({ status: "completed", endingTitle: "방앗간의 비밀", turnCount: 1 }),
        transcript: [
          opening,
          { role: "player", turnId: "t0", text: "둘러본다" },
          { role: "gm", turnId: "t0", text: "끝이다.", rolls: [testRoll], complete: true },
        ],
      }),
    );
    renderScreen(<PlayScreen sessionId="s1" />);
    expect(
      await screen.findByRole("heading", { name: "모험이 끝났습니다: 방앗간의 비밀" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "행동" })).toBeNull();
    expect(screen.getByText(PLAY_TEXT.endingKept)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "캐릭터 보기" })).toHaveAttribute(
      "href",
      "/characters/c1",
    );
    expect(screen.getByRole("link", { name: "새 모험 시작" })).toHaveAttribute(
      "href",
      "/adventures",
    );
    await expectNoA11yViolations();
  });

  it("US-15: 마지막 턴이 끝나면 세션을 다시 받아 결말의 이름을 보인다", async () => {
    let detail = sessionDetail();
    const { send } = server(() => detail);
    renderScreen(<PlayScreen sessionId="s1" />);
    await submit();
    detail = sessionDetail({
      summary: summary({ status: "completed", endingTitle: "방앗간의 비밀", turnCount: 1 }),
      transcript: [
        opening,
        { role: "player", turnId: "t1", text: "문을 연다" },
        { role: "gm", turnId: "t1", text: "끝이다.", rolls: [], complete: true },
      ],
    });
    await send(
      ...begin,
      { type: "narration_delta", text: "끝이다." },
      { type: "turn_completed", turnId: "t1", sessionStatus: "completed" },
    );
    expect(
      await screen.findByRole("heading", { name: "모험이 끝났습니다: 방앗간의 비밀" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "행동" })).toBeNull();
  });

  it("W-ERR-1: 없는 모험이면 찾을 수 없다고 알리고 목록으로 가는 길을 둔다", async () => {
    stubFetch({ "GET /sessions/s1": () => apiError("not_found", "찾을 수 없습니다.", 404) });
    renderScreen(<PlayScreen sessionId="s1" />);
    expect(await screen.findByText("찾을 수 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "모험 목록으로" })).toHaveAttribute(
      "href",
      "/adventures",
    );
  });
});
