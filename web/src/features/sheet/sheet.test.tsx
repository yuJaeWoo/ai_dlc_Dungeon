import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { expectNoA11yViolations } from "@/test/axe";
import { damageRoll, npcRoll, sheet, testRoll, visibleState } from "@/test/fixtures";
import { RollCard } from "./RollCard";
import { rollSentence, rollTitle, rollVerdict } from "./rollText";
import { StatusPanel } from "./StatusPanel";

const state = visibleState();

function panel(overrides: Partial<Parameters<typeof StatusPanel>[0]> = {}) {
  return render(
    <StatusPanel
      mode="play"
      character={state.character}
      derived={state.derived}
      inventory={state.inventory}
      location={state.location}
      npcs={state.npcs}
      progress={state.progress}
      latestRolls={[testRoll]}
      {...overrides}
    />,
  );
}

describe("StatusPanel", () => {
  it("W-STATE-1, W-BOUND-1: 받은 값을 그대로 그리고, 값을 고치는 길이 없다", async () => {
    // 능력치와 맞지 않는 수정치와 방어도를 줘도 계산하지 않고 받은 대로 보인다
    const derived = {
      ...state.derived,
      abilityModifiers: { ...state.derived.abilityModifiers, str: 9 },
      armorClass: 31,
    };
    const { container } = panel({ derived });
    expect(screen.getByText("(+9)")).toBeInTheDocument();
    expect(screen.getByText("31")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "HP" })).toHaveAttribute(
      "aria-valuenow",
      String(state.character.hp),
    );
    expect(container.querySelector("input, textarea, select, [contenteditable]")).toBeNull();
    // 단추는 구역을 여닫는 것뿐이다
    for (const button of screen.getAllByRole("button"))
      expect(button).toHaveAttribute("aria-expanded");
    await expectNoA11yViolations();
  });

  it("W-STATE-2: 구역은 정해진 차례이고, HP와 최근 굴림은 늘 펼쳐져 있으며 나머지는 접을 수 있다", async () => {
    panel();
    const headings = screen.getAllByRole("heading", { level: 3 }).map((node) => node.textContent);
    expect(headings.map((text) => text.replace(/[−+]$/, ""))).toEqual([
      "최근 굴림",
      "능력치와 기술",
      "자원과 주문",
      "소지품",
      "장소와 NPC",
      "진행",
    ]);
    // HP와 최근 굴림에는 여닫는 단추가 없다
    expect(screen.queryByRole("button", { name: /최근 굴림/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /HP/ })).toBeNull();
    const toggle = screen.getByRole("button", { name: /소지품/ });
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("횃불")).toBeInTheDocument();
    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("횃불")).toBeNull();
  });

  it("W-STATE-3: 바뀐 자리를 강조하고, 접힌 구역 안이면 구역의 제목을 강조한다", async () => {
    panel({ highlights: new Set(["hp", "item:i2", "location"]) });
    expect(screen.getByText("횃불").closest("li")).toHaveClass("highlighted");
    expect(screen.getByText("지팡이").closest("li")).not.toHaveClass("highlighted");
    expect(screen.getByRole("progressbar", { name: "HP" }).parentElement).toHaveClass(
      "highlighted",
    );
    const toggle = screen.getByRole("button", { name: /소지품/ });
    // 펼쳐져 있으면 제목은 강조하지 않는다
    expect(toggle).not.toHaveClass("highlighted");
    await userEvent.click(toggle);
    expect(toggle).toHaveClass("highlighted");
    await userEvent.click(screen.getByRole("button", { name: /진행/ }));
    expect(screen.getByRole("button", { name: /진행/ })).not.toHaveClass("highlighted");
  });

  it("W-STATE-4: 시트로 쓰일 때는 장소, NPC, 진행, 최근 굴림이 없다", () => {
    panel({ mode: "sheet" });
    for (const title of ["최근 굴림", "장소와 NPC", "진행"])
      expect(screen.queryByText(title)).toBeNull();
    expect(screen.getByText("능력치와 기술")).toBeInTheDocument();
  });

  it("비어 있는 구역은 그리지 않는다", () => {
    panel({
      character: sheet({ resources: [], spells: [] }),
      inventory: [],
      npcs: [],
      progress: [],
      latestRolls: [],
    });
    for (const title of ["최근 굴림", "자원과 주문", "소지품", "진행"]) {
      expect(screen.queryByText(title)).toBeNull();
    }
    expect(screen.getByText("장소와 NPC")).toBeInTheDocument();
  });
});

describe("RollCard", () => {
  it("W-ROLL-7, W-BOUND-4: 서버가 준 것만 보인다. 난이도와 방어도는 어디에도 없다", async () => {
    const { container } = render(<RollCard roll={testRoll} />);
    expect(container).toHaveTextContent("민첩 (곡예) 판정");
    expect(container).toHaveTextContent("유리함");
    expect(container).toHaveTextContent("+4 = 19");
    expect(container).toHaveTextContent("성공");
    expect(container.textContent).not.toMatch(/난이도|DC|방어도|AC/);
    await expectNoA11yViolations(container);
  });

  it("W-ROLL-7, W-ROLL-9: NPC의 굴림에는 이름이 붙고 수정치와 합계가 없다", () => {
    const { container } = render(<RollCard roll={npcRoll} />);
    expect(container).toHaveTextContent("늑대 · 공격");
    expect(container).toHaveTextContent("12");
    expect(container).toHaveTextContent("실패");
    expect(container.textContent).not.toMatch(/=|[+−]\d/);
  });

  it("W-ROLL-7: 피해와 회복은 주사위 눈, 수정치, 합계, 치명타를 보인다", () => {
    const { container } = render(<RollCard roll={damageRoll} />);
    expect(container).toHaveTextContent("피해");
    expect(container).toHaveTextContent("+2 = 10");
    expect(container).toHaveTextContent("치명타");
    const heal = render(
      <RollCard
        roll={{
          kind: "amount",
          purpose: "heal",
          sides: 8,
          dice: [5],
          modifier: 0,
          total: 5,
          critical: false,
        }}
      />,
    );
    expect(heal.container).toHaveTextContent("회복");
    expect(heal.container.textContent).not.toMatch(/치명타|[+−]0/);
  });

  it("W-ROLL-3: 연출이 끝나기 전에는 결과를 드러내지 않는다", () => {
    for (const display of ["waiting", "rolling"] as const) {
      const { container, unmount } = render(<RollCard roll={testRoll} display={display} />);
      expect(container).toHaveTextContent("민첩 (곡예) 판정");
      expect(container.textContent).not.toMatch(/19|15|성공/);
      unmount();
    }
  });

  it("W-ROLL-8: 낭독기에 전하는 글은 카드에 보이는 것과 같은 값을 말한다", () => {
    for (const roll of [testRoll, npcRoll, damageRoll]) {
      const { container, unmount } = render(<RollCard roll={roll} />);
      const sentence = rollSentence(roll);
      expect(sentence).toContain(rollTitle(roll));
      const verdict = rollVerdict(roll);
      if (verdict !== null) {
        expect(sentence).toContain(verdict);
        expect(within(container).getByText(verdict)).toBeInTheDocument();
      }
      if (roll.kind === "amount" || roll.total !== null) {
        expect(sentence).toContain(String(roll.total));
        expect(container).toHaveTextContent(String(roll.total));
      }
      unmount();
    }
    expect(rollSentence(testRoll)).toBe(
      "민첩 (곡예) 판정: 유리함, 주사위 7와 15 가운데 15, 수정치 +4, 합계 19. 성공.",
    );
    expect(rollSentence(npcRoll)).toBe("늑대 · 공격: 주사위 12. 실패.");
    expect(rollSentence(damageRoll)).toBe("피해 10. 치명타.");
  });
});
