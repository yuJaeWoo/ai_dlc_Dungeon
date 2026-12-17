import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectNoA11yViolations } from "@/test/axe";
import { apiError, hang, stubFetch } from "@/test/fetch";
import { characterDetail, characterSummary, options } from "@/test/fixtures";
import { navigation } from "@/test/navigation";
import { renderScreen } from "@/test/render";
import { CharacterCreator } from "./CharacterCreator";
import { CharacterList } from "./CharacterList";
import { CharacterSheetPage } from "./CharacterSheetPage";

afterEach(() => {
  vi.unstubAllGlobals();
});

const next = () => userEvent.click(screen.getByRole("button", { name: "다음" }));

async function fillWizard() {
  await userEvent.click(await screen.findByRole("radio", { name: /마법사/ }));
  await next();
  await userEvent.click(screen.getByRole("radio", { name: /학자/ }));
  await next();
  const scores = { 근력: "8", 민첩: "14", 건강: "13", 지능: "15", 지혜: "12", 매력: "10" };
  for (const [name, score] of Object.entries(scores)) {
    await userEvent.selectOptions(screen.getByRole("combobox", { name }), score);
  }
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "지능 상승" }), "2");
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "건강 상승" }), "1");
  await next();
  await userEvent.click(screen.getByRole("checkbox", { name: "통찰" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "화염 화살" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "마법 화살" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "방패" }));
  await next();
}

describe("CharacterCreator", () => {
  it("US-3, W-CHR-1, W-CHR-8: 다섯 단계를 거쳐 캐릭터를 만들고 시트로 간다", async () => {
    const { calls } = stubFetch({
      "GET /character-options": options,
      "POST /characters": characterDetail({ id: "new1" }),
    });
    renderScreen(<CharacterCreator />);
    expect(await screen.findByRole("radio", { name: /전사/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다음" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "2. 배경" })).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: /마법사/ }));
    await next();
    expect(screen.getByRole("heading", { name: "2단계 · 배경" })).toHaveFocus();
    await userEvent.click(screen.getByRole("radio", { name: /학자/ }));
    await next();
    // 능력치의 설명은 API가 준 글이다
    expect(screen.getByText(/날래고 정확한 몸놀림/)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "근력" }), "8");
    // 이미 쓴 수는 다른 능력치에서 고를 수 없다
    expect(
      within(screen.getByRole("combobox", { name: "민첩" })).queryByRole("option", { name: "8" }),
    ).toBeNull();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "근력" }), "");
    await fillRest();

    async function fillRest() {
      const scores = { 근력: "8", 민첩: "14", 건강: "13", 지능: "15", 지혜: "12", 매력: "10" };
      for (const [name, score] of Object.entries(scores)) {
        await userEvent.selectOptions(screen.getByRole("combobox", { name }), score);
      }
      expect(screen.getByRole("button", { name: "다음" })).toBeDisabled();
      await userEvent.selectOptions(screen.getByRole("combobox", { name: "지능 상승" }), "2");
      await userEvent.selectOptions(screen.getByRole("combobox", { name: "건강 상승" }), "1");
      expect(screen.getByText(/상승을 더하면 17/)).toBeInTheDocument();
      await next();
      // 배경이 준 기술은 고른 것으로 표시되고 바꿀 수 없다
      expect(screen.getByRole("checkbox", { name: /비전학/ })).toBeDisabled();
      expect(screen.getByRole("checkbox", { name: /비전학/ })).toBeChecked();
      await userEvent.click(screen.getByRole("checkbox", { name: "통찰" }));
      await userEvent.click(screen.getByRole("checkbox", { name: "화염 화살" }));
      // 수를 채우면 나머지는 고를 수 없다
      expect(screen.getByRole("checkbox", { name: "빛" })).toBeDisabled();
      await userEvent.type(screen.getByRole("searchbox", { name: "주문 이름으로 찾기" }), "화살");
      expect(screen.queryByRole("checkbox", { name: "수면" })).toBeNull();
      await userEvent.click(screen.getByRole("checkbox", { name: "마법 화살" }));
      await userEvent.clear(screen.getByRole("searchbox", { name: "주문 이름으로 찾기" }));
      await userEvent.click(screen.getByRole("checkbox", { name: "방패" }));
      await next();
      const create = screen.getByRole("button", { name: "만들기" });
      expect(create).toBeDisabled();
      await userEvent.type(screen.getByRole("textbox", { name: "이름" }), "아린");
      expect(screen.getByText(/화염 화살 \(소마법\)/)).toBeInTheDocument();
      await expectNoA11yViolations();
      await userEvent.click(create);
    }

    await waitFor(() => {
      expect(navigation.router.push).toHaveBeenCalledWith("/characters/new1");
    });
    const body = calls.find((call) => call.method === "POST")?.body as Record<string, unknown>;
    expect(body).toMatchObject({
      name: "아린",
      classId: "wizard",
      backgroundId: "sage",
      backgroundBonus: { int: 2, con: 1 },
      classSkills: ["insight"],
      spellIds: ["fire_bolt", "magic_missile", "shield"],
    });
  });

  it("W-CHR-4: 클래스를 바꾸면 지워진 것을 알린다", async () => {
    stubFetch({ "GET /character-options": options });
    renderScreen(<CharacterCreator />);
    await fillWizard();
    await userEvent.click(screen.getByRole("button", { name: "1. 클래스" }));
    await userEvent.click(screen.getByRole("radio", { name: /전사/ }));
    expect(
      screen.getByText(/앞의 선택이 바뀌어 지워졌습니다: 클래스 기술, 주문/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "5. 이름과 확인" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "이전" }));
    expect(screen.getByRole("button", { name: "이전" })).toBeDisabled();
  });

  it("W-CHR-6: invalid_input은 그 입력이 있는 단계에 보여 주고 그 단계로 옮긴다", async () => {
    stubFetch({
      "GET /character-options": options,
      "POST /characters": apiError("invalid_input", "입력이 틀렸다", 400, [
        { field: "spellIds", message: "이 클래스가 고를 수 없는 주문이 있다." },
        { field: "name", message: "이름은 1자 이상 30자 이하여야 한다." },
      ]),
    });
    renderScreen(<CharacterCreator />);
    await fillWizard();
    await userEvent.type(screen.getByRole("textbox", { name: "이름" }), "아린");
    await userEvent.click(screen.getByRole("button", { name: "만들기" }));
    expect(await screen.findByRole("heading", { name: "4단계 · 기술과 주문" })).toBeInTheDocument();
    expect(screen.getByText("이 클래스가 고를 수 없는 주문이 있다.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "5. 이름과 확인" }));
    expect(screen.getByRole("textbox", { name: "이름" })).toBeInvalid();
    expect(screen.getByText("이름은 1자 이상 30자 이하여야 한다.")).toBeInTheDocument();
  });

  it("W-CHR-6, W-CHR-7: 그 밖의 실패는 5단계에 보여 주고, 보내는 동안 버튼을 막는다", async () => {
    const routes = stubFetch({
      "GET /character-options": options,
      "POST /characters": apiError("limit_reached", "캐릭터는 10개까지 만들 수 있다.", 409),
    });
    renderScreen(<CharacterCreator />);
    await fillWizard();
    await userEvent.type(screen.getByRole("textbox", { name: "이름" }), "아린");
    await userEvent.click(screen.getByRole("button", { name: "만들기" }));
    expect(await screen.findByText("캐릭터는 10개까지 만들 수 있다.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "캐릭터 목록으로" })).toHaveAttribute(
      "href",
      "/characters",
    );

    routes.routes["POST /characters"] = apiError("invalid_input", "모양이 틀렸다", 400, [
      { field: "weird", message: "알 수 없는 입력." },
    ]);
    await userEvent.click(screen.getByRole("button", { name: "만들기" }));
    expect(await screen.findByText("알 수 없는 입력.")).toBeInTheDocument();

    routes.routes["POST /characters"] = hang;
    await userEvent.type(screen.getByRole("textbox", { name: "이름" }), "!");
    await userEvent.click(screen.getByRole("button", { name: "만들기" }));
    const busy = await screen.findByRole("button", { name: "만드는 중" });
    expect(busy).toBeDisabled();
    await userEvent.click(busy);
    expect(routes.calls.filter((call) => call.method === "POST")).toHaveLength(3);
  });

  it("W-ERR-6: 선택지를 불러오지 못하면 까닭과 다시 시도를 보여 준다", async () => {
    const routes = stubFetch({ "GET /character-options": apiError("internal", "x", 500) });
    renderScreen(<CharacterCreator />);
    await userEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    routes.routes["GET /character-options"] = options;
    await userEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
    expect(await screen.findByRole("radio", { name: /도적/ })).toBeInTheDocument();
  });
});

describe("CharacterList", () => {
  it("US-3: 캐릭터를 보여 주고, 모험 중이면 그 모험으로 가는 링크를 둔다", async () => {
    stubFetch({
      "GET /characters": [
        characterSummary(),
        characterSummary({ id: "c2", name: "보르", activeSessionId: "s9" }),
      ],
    });
    renderScreen(<CharacterList />);
    expect(await screen.findByRole("link", { name: "아린" })).toHaveAttribute(
      "href",
      "/characters/c1",
    );
    expect(screen.getByRole("link", { name: /모험 중/ })).toHaveAttribute("href", "/play/s9");
    expect(screen.getByRole("link", { name: "새 캐릭터" })).toHaveAttribute(
      "href",
      "/characters/new",
    );
    await expectNoA11yViolations();
  });

  it("W-ERR-6: 비었을 때의 문구와 실패했을 때의 다시 시도", async () => {
    const routes = stubFetch({ "GET /characters": [] });
    const first = renderScreen(<CharacterList />);
    expect(
      await screen.findByText("아직 캐릭터가 없습니다. 첫 캐릭터를 만들어 보세요."),
    ).toBeInTheDocument();
    first.unmount();
    routes.routes["GET /characters"] = apiError("rate_limited", "x", 429);
    renderScreen(<CharacterList />);
    expect(await screen.findByText("잠시 뒤에 다시 해 주세요.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "다시 시도" })).toBeInTheDocument();
  });
});

describe("CharacterSheetPage", () => {
  const offer = {
    picks: 1,
    maxSpellLevel: 1,
    candidates: [
      { id: "shield", name: "방패", level: 1, description: "보이지 않는 방패." },
      { id: "sleep", name: "수면", level: 1, description: "잠들게 한다." },
    ],
  };

  it("W-STATE-4: 시트에는 장소, NPC, 진행, 최근 굴림 구역이 없다", async () => {
    stubFetch({ "GET /characters/c1": characterDetail({ activeSessionId: "s1" }) });
    renderScreen(<CharacterSheetPage characterId="c1" />);
    expect(await screen.findByRole("heading", { name: "아린", level: 1 })).toBeInTheDocument();
    expect(screen.getByText("끝낸 모험 2개")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "HP" })).toHaveAttribute("aria-valuenow", "11");
    expect(screen.getByRole("button", { name: /능력치와 기술/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /장소와 NPC/ })).toBeNull();
    expect(screen.queryByText("최근 굴림")).toBeNull();
    expect(screen.getByText(/모험에 들어가기 전의 모습/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "모험으로 가기" })).toHaveAttribute("href", "/play/s1");
    await expectNoA11yViolations();
  });

  it("W-CHR-9: 주문 고르기는 고를 수를 채워야 보낼 수 있고 넘겨 고를 수 없다", async () => {
    const { calls } = stubFetch({
      "GET /characters/c1": characterDetail({ spellChoice: offer }),
      "POST /characters/c1/spells": characterDetail({ spellChoice: null }),
    });
    renderScreen(<CharacterSheetPage characterId="c1" />);
    await userEvent.click(await screen.findByRole("button", { name: "주문 고르기" }));
    const submit = screen.getByRole("button", { name: "이 주문으로 정하기" });
    expect(submit).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "방패" }));
    expect(screen.getByRole("checkbox", { name: "수면" })).toBeDisabled();
    await userEvent.click(submit);
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "주문 고르기" })).toBeNull();
    });
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({ spellIds: ["shield"] });
  });

  it("W-ERR-5: 주문 고르기의 실패는 창 안에 보여 주고, 고를 것이 없다는 답이면 조용히 닫는다", async () => {
    const routes = stubFetch({
      "GET /characters/c1": characterDetail({ spellChoice: offer }),
      "POST /characters/c1/spells": apiError("invalid_input", "고를 수 없는 주문이 있다."),
    });
    renderScreen(<CharacterSheetPage characterId="c1" />);
    await userEvent.click(await screen.findByRole("button", { name: "주문 고르기" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "수면" }));
    await userEvent.click(screen.getByRole("button", { name: "이 주문으로 정하기" }));
    expect(await screen.findByText("고를 수 없는 주문이 있다.")).toBeInTheDocument();
    routes.routes["POST /characters/c1/spells"] = apiError(
      "no_spell_choice",
      "지금은 고를 주문이 없다.",
      409,
    );
    routes.routes["GET /characters/c1"] = characterDetail({ spellChoice: null });
    await userEvent.click(screen.getByRole("button", { name: "이 주문으로 정하기" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "주문 고르기" })).toBeNull();
    });
    expect(screen.queryByText("지금은 고를 주문이 없다.")).toBeNull();
  });

  it("W-ERR-6: 없는 캐릭터면 찾을 수 없다고 알리고 목록으로 가는 링크를 둔다", async () => {
    stubFetch({ "GET /characters/zz": apiError("not_found", "없다", 404) });
    renderScreen(<CharacterSheetPage characterId="zz" />);
    expect(await screen.findByText("찾을 수 없습니다.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "캐릭터 목록으로" })).toHaveAttribute(
      "href",
      "/characters",
    );
    expect(screen.queryByRole("button", { name: "다시 시도" })).toBeNull();
  });
});
