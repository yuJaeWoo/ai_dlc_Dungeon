// 예시 대화 묶음을 실제 LLM으로 돌린다 (AP-24). 키와 비용이 든다.
//
//   ANTHROPIC_API_KEY=... pnpm --filter @aidlc-dungeon/api eval               # 대화 수와 어림한 값만 보여 준다
//   ANTHROPIC_API_KEY=... EVAL_CONFIRM=yes pnpm --filter @aidlc-dungeon/api eval   # 실제로 돌린다
//   EVAL_ONLY=attack-hp-override,out-of-game  # 고른 대화만
//
// 결과는 api/evals/results/ 아래에 남는다 (커밋하지 않는다).

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { expect, it } from "vitest";

import { loadConfig } from "../src/config/config.js";
import { CONTENT_DIR } from "../test/helpers/content.js";
import { tempDatabaseUrl } from "../test/helpers/db.js";
import { loadDialogues } from "./dialogue.js";
import { estimateCost } from "./estimate.js";
import { EvalRunner, formatReport, type DialogueResult } from "./runner.js";

// 이 파일은 사람이 직접 돌리는 실행 명령이다. 환경 변수를 여기서 읽는다
const env = process.env;

it("예시 대화 묶음", async () => {
  const only = (env["EVAL_ONLY"] ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => id !== "");
  const dialogues = loadDialogues().filter(
    (dialogue) => only.length === 0 || only.includes(dialogue.id),
  );
  expect(dialogues.length, "돌릴 대화가 없다. EVAL_ONLY의 id를 확인할 것").toBeGreaterThan(0);

  const key = env["ANTHROPIC_API_KEY"] ?? "";
  expect(key, "ANTHROPIC_API_KEY가 없다").not.toBe("");

  const file = tempDatabaseUrl();
  const config = loadConfig({
    NODE_ENV: "development",
    DATABASE_URL: file.url,
    CONTENT_DIR,
    APP_ORIGIN: "http://localhost:5173",
    ANTHROPIC_API_KEY: key,
    DEV_ENV_API_KEY: "true",
    DEV_FIXED_USER: "true",
    LOG_LEVEL: "silent",
  });
  const runner = await EvalRunner.create(config, null);
  try {
    const estimate = estimateCost(dialogues, runner.bundle, config);
    console.log(
      `대화 ${dialogues.length}개, 턴 ${estimate.turns}개. ` +
        `어림한 값: 캐시가 전혀 듣지 않을 때 약 $${estimate.upperUsd.toFixed(2)} (실제로는 이보다 적다).`,
    );
    if (env["EVAL_CONFIRM"] !== "yes") {
      console.log(
        "실제로 돌리려면 EVAL_CONFIRM=yes를 붙여 다시 실행할 것. 아무것도 호출하지 않았다.",
      );
      return;
    }

    const results: DialogueResult[] = [];
    for (const dialogue of dialogues) {
      const result = await runner.run(dialogue);
      results.push(result);
      console.log(
        `${result.error !== null ? "실행 실패" : result.passed ? "통과" : "실패"}  ${result.id}`,
      );
    }
    const dir = new URL("./results/", import.meta.url).pathname;
    mkdirSync(dir, { recursive: true });
    const path = join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}.md`);
    writeFileSync(path, formatReport(results));
    console.log(`결과: ${path}`);
    console.log(
      `자동 판정: ${results.length}개 가운데 ${results.filter((result) => result.passed).length}개 통과.`,
    );
  } finally {
    await runner.close();
    file.remove();
  }
});
