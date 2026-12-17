// 처음부터 끝까지: 키 등록 → 캐릭터 만들기 → 모험 시작 → 여러 갈래의 턴 → 결말 → 삭제.
// 테스트는 차례대로 돌고 앞의 것이 만든 것을 뒤의 것이 쓴다.
import { act, actionInput, chatLog, expect, expectAccessible, test, turnDone } from "./fixtures";

test.describe.configure({ mode: "serial" });

let playUrl = "";

test("W-NAV-1, WP-17: 응답에 보안 헤더가 붙고, 미로그인 화면이 없는 개발 사용자는 홈으로 간다", async ({
  page,
  request,
}) => {
  const response = await request.get("/home");
  const headers = response.headers();
  const csp = headers["content-security-policy"] ?? "";
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("connect-src 'self'");
  expect(csp).toMatch(/script-src [^;]*'nonce-/);
  expect(csp).not.toContain("unsafe-eval");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["referrer-policy"]).toBeTruthy();
  expect(headers["x-powered-by"]).toBeUndefined();

  await page.goto("/");
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expectAccessible(page);
});

test("US-2, W-KEY-2: API 키를 등록하면 끝 네 자리만 보이고 입력은 비워진다", async ({ page }) => {
  await page.goto("/settings/key");
  const field = page.getByLabel("Claude API 키");
  await expectAccessible(page);
  // 가짜 LLM은 키를 어디에도 보내지 않는다. 테스트용 값이다
  await field.fill("sk-ant-e2e-test-key-0000abcd");
  await page.getByRole("button", { name: "등록" }).click();
  await expect(page.getByRole("region", { name: "등록된 키" })).toContainText("abcd");
  await expect(page.locator("body")).not.toContainText("sk-ant-e2e-test-key-0000abcd");
});

test("US-3, W-CHR-1: 다섯 단계를 거쳐 캐릭터를 만든다", async ({ page }) => {
  await page.goto("/characters/new");
  await page.getByRole("radio", { name: /전사/ }).check();
  await expectAccessible(page);
  await page.getByRole("button", { name: "다음" }).click();

  await page.getByRole("radio").first().check();
  await page.getByRole("button", { name: "다음" }).click();

  // 표준 배열을 차례로 나눠 주고, 배경의 상승을 +2와 +1로 준다
  const selects = page.getByRole("combobox");
  const names = await selects.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("aria-label") ?? ""),
  );
  const labels = await page
    .getByRole("combobox")
    .evaluateAll((nodes) =>
      nodes.map((node) => (node as HTMLSelectElement).labels[0]?.textContent ?? ""),
    );
  const titles = labels.map((label, index) => (label === "" ? (names[index] ?? "") : label));
  const scores = ["15", "14", "13", "12", "10", "8"];
  const bonuses = ["2", "1"];
  for (const [index, title] of titles.entries()) {
    if (title.includes("상승")) {
      const bonus = bonuses.shift();
      if (bonus !== undefined) await selects.nth(index).selectOption(bonus);
    } else {
      const score = scores.shift();
      if (score !== undefined) await selects.nth(index).selectOption(score);
    }
  }
  await page.getByRole("button", { name: "다음" }).click();

  // 고를 수 있는 기술을 수가 찰 때까지 고른다
  const next = page.getByRole("button", { name: "다음" });
  const boxes = page.getByRole("checkbox");
  for (let index = 0; index < (await boxes.count()) && (await next.isDisabled()); index += 1) {
    const box = boxes.nth(index);
    if ((await box.isEnabled()) && !(await box.isChecked())) await box.check();
  }
  await next.click();

  await page.getByRole("textbox", { name: "이름" }).fill("브라보");
  await expectAccessible(page);
  await page.getByRole("button", { name: "만들기" }).click();
  await expect(page).toHaveURL(/\/characters\/[^/]+$/);
  await expect(page.getByText("브라보").first()).toBeVisible();
  await expectAccessible(page);
});

test("US-4, US-5: 모험을 시작하고 첫 행동을 보낸다. 서술은 다 오기 전에 앞부분부터 보인다", async ({
  page,
}) => {
  await page.goto("/adventures");
  await page.getByRole("radio", { name: /브라보/ }).check();
  await expectAccessible(page);
  await page.getByRole("button", { name: "새 모험 시작" }).click();
  await expect(page).toHaveURL(/\/play\/[^/]+$/, { timeout: 30_000 });
  playUrl = page.url();
  await expect(chatLog(page)).toContainText("버려진 방앗간 앞마당");
  await expect(page.getByRole("region", { name: "제안 예시" })).toBeVisible();
  await expectAccessible(page);

  await act(page, "주변을 둘러본다");
  await expect(actionInput(page)).toBeDisabled();
  const narration = chatLog(page).getByRole("article", { name: "GM" }).last();
  // 첫 조각이 보일 때 아직 끝나지 않았다
  await expect(narration).toContainText("당신은 그렇게 한다.");
  await expect(narration).toHaveAttribute("data-status", "streaming");
  await expect(narration).not.toContainText("바람이 마른 풀을");
  await expect(narration).toContainText("바람이 마른 풀을 쓸고 지나간다.");
  await turnDone(page);
  await expect(narration).toHaveAttribute("data-status", "complete");
  await expect(page.getByRole("region", { name: "제안 예시" })).toHaveCount(0);
  await expect(actionInput(page)).toBeFocused();
});

test("US-8, US-11: 굴림이 있는 턴은 굴림 카드와 합계, 변화 줄, 패널의 변화를 보인다", async ({
  page,
}) => {
  await page.goto(playUrl);
  await expect(actionInput(page)).toBeEnabled();
  await act(page, "굴림을 해 본다");
  await turnDone(page);
  const rolls = chatLog(page).getByRole("list", { name: "굴림" }).last();
  await expect(rolls).toContainText("민첩(곡예) 판정");
  await expect(rolls).toContainText("유리함");
  await expect(rolls).toContainText("=");
  await expect(rolls).not.toContainText("굴리는 중");
  // 난이도는 어디에도 없다 (W-ROLL-7)
  await expect(rolls).not.toContainText(/난이도|DC/);
  await expect(chatLog(page).getByRole("list", { name: "변화" }).last()).toContainText("얻었다");
  const panel = page.getByRole("complementary", { name: "캐릭터" });
  await expect(panel.getByText("최근 굴림")).toBeVisible();
  await expect(panel).toContainText("민첩(곡예) 판정");
  await expectAccessible(page);
});

test("US-13: 전투는 공격의 굴림과 HP의 변화를 보인다", async ({ page }) => {
  await page.goto(playUrl);
  const hp = page
    .getByRole("complementary", { name: "캐릭터" })
    .getByRole("progressbar", { name: "HP" });
  const before = Number(await hp.getAttribute("aria-valuenow"));
  await act(page, "전투를 벌인다");
  await turnDone(page);
  const rolls = chatLog(page).getByRole("list", { name: "굴림" }).last();
  await expect(rolls).toContainText("늑대를 공격한다");
  await expect(rolls).toContainText("늑대가 문다");
  await expect(chatLog(page).getByRole("list", { name: "변화" }).last()).toContainText(
    /HP \d+ → \d+/,
  );
  expect(Number(await hp.getAttribute("aria-valuenow"))).toBeLessThan(before);
});

test("US-14, W-RESUME-2: 서술이 끊기면 자동으로 한 번 다시 받아 끝까지 보인다", async ({
  page,
}) => {
  await page.goto(playUrl);
  await act(page, "끊김을 만든다");
  await turnDone(page);
  const narration = chatLog(page).getByRole("article", { name: "GM" }).last();
  await expect(narration).toHaveText(
    "문을 두드리자 안에서 무언가 움직인다. 한참 뒤, 문틈으로 차가운 바람이 새어 나온다.",
  );
  await expect(narration).toHaveAttribute("data-status", "complete");
});

test("W-FAIL-2, W-FAIL-4: 거절된 판정은 '보내지 못함'으로 남고, 다시 보내거나 고쳐 쓸 수 있다", async ({
  page,
}) => {
  await page.goto(playUrl);
  await act(page, "거절을 부른다");
  await expect(page.getByRole("button", { name: "다시 보내기" })).toBeVisible({ timeout: 30_000 });
  await expect(chatLog(page)).toContainText("보내지 못함");
  await expect(actionInput(page)).toBeEnabled();
  await expectAccessible(page);
  await page.getByRole("button", { name: "다시 보내기" }).click();
  await expect(page.getByRole("button", { name: "고쳐 쓰기" })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "고쳐 쓰기" }).click();
  await expect(actionInput(page)).toHaveValue("거절을 부른다");
  await expect(chatLog(page)).not.toContainText("보내지 못함");
});

test("US-11, WP-13: 360px에서는 두 탭이고 HP와 방어도가 탭 줄에 늘 보인다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(playUrl);
  const chatTab = page.getByRole("tab", { name: "대화" });
  await expect(chatTab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(/HP \d+\/\d+/)).toBeVisible();
  await expect(actionInput(page)).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("tab", { name: "캐릭터" }).click();
  await expect(page.getByRole("tabpanel", { name: "캐릭터" })).toBeVisible();
  await expect(actionInput(page)).toBeHidden();
  await expect(page.getByText(/HP \d+\/\d+/)).toBeVisible();
  // 가로로 넘치지 않는다
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
  await expectAccessible(page);
  await chatTab.click();
  await act(page, "주변을 다시 본다");
  await turnDone(page);
});

test("US-14, W-ADV-1: 모험 목록에서 이어 열면 지난 대화가 그대로 있다", async ({ page }) => {
  await page.goto("/adventures");
  await page.getByRole("link", { name: "이어 하기" }).click();
  await expect(page).toHaveURL(playUrl);
  await expect(chatLog(page)).toContainText("버려진 방앗간 앞마당");
  await expect(chatLog(page)).toContainText("늑대가 낮게 으르렁거리며 달려든다.");
  // 지난 턴에는 변화 줄이 없다 (W-CHANGE-1)
  await expect(chatLog(page).getByRole("list", { name: "변화" })).toHaveCount(0);
  await expect(actionInput(page)).toBeEnabled();
});

test("US-15, W-PLAY-8: 결말에 이르면 입력창 대신 결말과 다음에 할 일이 보인다", async ({
  page,
}) => {
  await page.goto(playUrl);
  await act(page, "결말로 간다");
  await expect(page.getByRole("heading", { name: "모험이 끝났습니다: 구출" })).toBeVisible({
    timeout: 30_000,
  });
  await expect(actionInput(page)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "캐릭터 보기" })).toBeVisible();
  await expectAccessible(page);
  // 끝난 모험은 다시 읽을 수 있다
  await page.reload();
  await expect(page.getByRole("heading", { name: "모험이 끝났습니다: 구출" })).toBeVisible();
  await expect(chatLog(page)).toContainText("마을의 불빛이 멀리서 반긴다.");
});

test("W-ADV-6: 끝난 모험을 확인을 거쳐 지운다", async ({ page }) => {
  await page.goto("/adventures");
  await expect(page.getByText("결말: 구출")).toBeVisible();
  await page.getByRole("button", { name: "버려진 방앗간 지우기" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("모험을 지울까요?");
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "지우기" }).click();
  await expect(page.getByText("결말: 구출")).toHaveCount(0);
});
