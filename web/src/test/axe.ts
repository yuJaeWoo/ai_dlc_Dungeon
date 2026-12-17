// 접근성 자동 검사의 도우미 (WP-16). 모든 화면이 같은 규칙으로 검사된다.
import axe from "axe-core";
import { expect } from "vitest";

/** 그려진 것에 접근성 위반이 없는지 본다. jsdom은 색을 계산하지 않으므로 대비는 브라우저 테스트가 본다. */
export async function expectNoA11yViolations(container: Element = document.body): Promise<void> {
  const results = await axe.run(container, {
    rules: {
      "color-contrast": { enabled: false },
      // 구성 요소 하나만 띄우므로 문서 수준의 규칙은 보지 않는다
      region: { enabled: false },
      "page-has-heading-one": { enabled: false },
      "landmark-one-main": { enabled: false },
    },
  });
  const summary = results.violations.map(
    (violation) =>
      `${violation.id}: ${violation.help} (${violation.nodes.map((node) => node.target.join(" ")).join(", ")})`,
  );
  expect(summary).toEqual([]);
}
