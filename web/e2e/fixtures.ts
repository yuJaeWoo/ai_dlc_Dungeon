// 모든 브라우저 테스트가 함께 쓰는 것: 콘텐츠 보안 정책 위반을 듣고, 접근성 자동 검사를 돌린다.
import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

interface Watch {
  /** 정책 위반과 페이지의 오류. 테스트가 끝날 때 비어 있어야 한다 (WP-17) */
  problems: string[];
}

export const test = base.extend<{ watch: Watch }>({
  watch: [
    async ({ page }, use) => {
      const problems: string[] = [];
      await page.exposeFunction("__reportCsp", (detail: string) => {
        problems.push(`정책 위반: ${detail}`);
      });
      await page.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (event) => {
          const report = (window as unknown as { __reportCsp: (detail: string) => void })
            .__reportCsp;
          report(`${event.violatedDirective} ${event.blockedURI}`);
        });
      });
      page.on("pageerror", (error) => problems.push(`페이지 오류: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() === "error" && /Content Security Policy/i.test(message.text())) {
          problems.push(`콘솔: ${message.text()}`);
        }
      });
      await use({ problems });
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** 지금 화면에 접근성 위반이 없는지 본다. 색의 대비도 본다 (WP-16) */
export async function expectAccessible(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const summary = results.violations.map(
    (violation) =>
      `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`,
  );
  expect(summary).toEqual([]);
}

/** 대화 기록 */
export const chatLog = (page: Page) => page.getByRole("group", { name: "대화 기록" });
export const actionInput = (page: Page) => page.getByRole("textbox", { name: "행동" });

/** 행동을 보내고, 턴이 끝나 입력창이 다시 열릴 때까지 기다린다 */
export async function act(page: Page, text: string): Promise<void> {
  await actionInput(page).fill(text);
  await actionInput(page).press("Enter");
  await expect(chatLog(page).getByRole("article", { name: "플레이어" }).last()).toHaveText(text);
}

export async function turnDone(page: Page): Promise<void> {
  await expect(actionInput(page)).toBeEnabled({ timeout: 30_000 });
}
