// 번호가 붙은 규칙마다 그것을 확인하는 것이 하나 이상 있는지 본다 (CORE-NFR-10, API-NFR-50).
//
// 엔진: 규칙 목록은 빌드된 engine/dist/rules.js, 테스트 이름의 "[CALC-1]" 표기가 연결 고리다.
// api: 규칙 목록은 기능 설계의 business-rules.md 표, 연결 고리는 둘이다.
//   - 테스트 이름 앞의 "A-TURN-7: ..." 표기 (코드가 지키는 규칙)
//   - 예시 대화의 covers (코드로 강제할 수 없는 GM의 품질 규칙. api/evals/dialogues)
// web: 규칙 목록은 기능 설계의 business-rules.md 표, 연결 고리는 테스트 이름의 "W-PLAY-3" 표기다.
// 빌드와 테스트 뒤에 실행해야 한다 (pnpm verify가 그 순서로 부른다).
import { readdirSync, readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

function passedTitles(path, field = "title") {
  let report;
  try {
    report = JSON.parse(read(path));
  } catch {
    console.error(`check:rules 실패: 테스트 결과가 없다 (${path}). 먼저 pnpm test를 실행할 것.`);
    process.exit(1);
  }
  return report.testResults.flatMap((file) =>
    file.assertionResults.filter((test) => test.status === "passed").map((test) => test[field]),
  );
}

let failed = false;
function report(label, ids, covered, unknown) {
  const missing = ids.filter((id) => !covered.has(id));
  if (unknown.size > 0) {
    console.error(`check:rules 실패 (${label}): 규칙 목록에 없는 번호: ${[...unknown].join(", ")}`);
  }
  if (missing.length > 0) {
    console.error(`check:rules 실패 (${label}): 확인하는 것이 없는 규칙: ${missing.join(", ")}`);
  }
  if (unknown.size > 0 || missing.length > 0) failed = true;
}

// ----- 엔진 -----
const { RULE_IDS } = await import(new URL("../engine/dist/rules.js", import.meta.url).href);
{
  const known = new Set(RULE_IDS);
  const covered = new Set();
  const unknown = new Set();
  for (const title of passedTitles("../engine/coverage/test-results.json")) {
    for (const match of title.matchAll(/\[([A-Z]+-\d+)\]/g)) {
      (known.has(match[1]) ? covered : unknown).add(match[1]);
    }
  }
  report("engine", RULE_IDS, covered, unknown);
}

// ----- api -----
const API_RULE = /A-[A-Z]+-\d+/g;
const apiRuleIds = [
  ...new Set(
    read("../aidlc-docs/construction/api/functional-design/business-rules.md")
      .split("\n")
      .map((line) => /^\| (A-[A-Z]+-\d+) \|/.exec(line)?.[1])
      .filter((id) => id !== undefined),
  ),
];
if (apiRuleIds.length === 0) {
  console.error("check:rules 실패 (api): business-rules.md에서 규칙을 하나도 읽지 못했다.");
  failed = true;
}
const byTest = new Set();
const byDialogue = new Set();
{
  const known = new Set(apiRuleIds);
  const unknown = new Set();
  for (const title of passedTitles("../api/coverage/test-results.json")) {
    // 이름 앞의 "A-AUTH-2, A-AUTH-3: " 부분만 본다
    const head = title.split(": ")[0] ?? "";
    for (const [id] of head.matchAll(API_RULE)) (known.has(id) ? byTest : unknown).add(id);
  }
  const dir = new URL("../api/evals/dialogues/", import.meta.url);
  for (const name of readdirSync(dir).filter((file) => file.endsWith(".yaml"))) {
    const covers = /^covers: \[(.*)\]$/m.exec(readFileSync(new URL(name, dir), "utf8"))?.[1] ?? "";
    for (const [id] of covers.matchAll(API_RULE)) (known.has(id) ? byDialogue : unknown).add(id);
  }
  report("api", apiRuleIds, new Set([...byTest, ...byDialogue]), unknown);
}

// ----- web -----
// 규칙 목록은 기능 설계의 business-rules.md 표, 연결 고리는 테스트 이름(묶음의 이름 포함)의 "W-PLAY-3" 표기다.
// 단위 테스트로 볼 수 없어 브라우저 테스트(web/e2e)만 확인하는 규칙이 생기면 아래에 까닭과 함께 적는다.
const WEB_EXCEPTIONS = new Map([]);
const WEB_RULE = /W-[A-Z]+-\d+/g;
const webRuleIds = [
  ...new Set(
    read("../aidlc-docs/construction/web/functional-design/business-rules.md")
      .split("\n")
      .map((line) => /^\| (W-[A-Z]+-\d+) \|/.exec(line)?.[1])
      .filter((id) => id !== undefined),
  ),
];
if (webRuleIds.length === 0) {
  console.error("check:rules 실패 (web): business-rules.md에서 규칙을 하나도 읽지 못했다.");
  failed = true;
}
{
  const known = new Set(webRuleIds);
  const covered = new Set(WEB_EXCEPTIONS.keys());
  const unknown = new Set([...WEB_EXCEPTIONS.keys()].filter((id) => !known.has(id)));
  for (const name of passedTitles("../web/coverage/test-results.json", "fullName")) {
    for (const [id] of name.matchAll(WEB_RULE)) (known.has(id) ? covered : unknown).add(id);
  }
  report("web", webRuleIds, covered, unknown);
}

if (failed) process.exit(1);
const onlyDialogue = apiRuleIds.filter((id) => !byTest.has(id));
console.log(`check:rules 통과: 엔진의 규칙 ${RULE_IDS.length}개 모두에 통과한 테스트가 있다.`);
console.log(
  `check:rules 통과: api의 규칙 ${apiRuleIds.length}개 가운데 ${byTest.size}개는 통과한 테스트가, ` +
    `${onlyDialogue.length}개는 예시 대화가 확인한다 (${onlyDialogue.join(", ")}).`,
);
console.log(
  `check:rules 통과: web의 규칙 ${webRuleIds.length}개 모두에 통과한 테스트가 있다` +
    (WEB_EXCEPTIONS.size > 0
      ? ` (예외 ${WEB_EXCEPTIONS.size}개: ${[...WEB_EXCEPTIONS.keys()].join(", ")}).`
      : "."),
);
