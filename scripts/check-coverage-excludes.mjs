// 커버리지에서 빠지는 파일의 목록이 약속대로인지 본다 (WEB-NFR-70, 72).
//   - web/vitest.config.ts의 COVERAGE_EXCLUDES가 정해진 목록과 같다 (슬쩍 늘지 않는다)
//   - 낱개로 적힌 파일이 실제로 있다
//   - 틀 파일(src/app/**)은 얇다: 줄 수의 상한, 상태와 효과를 쓰지 않는다
//   - types.ts는 타입만 담는다
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const WEB = new URL("../web/", import.meta.url).pathname;
const ALLOWED = [
  "src/app/**",
  "src/features/play/dice/DiceCanvas.tsx",
  "src/**/*.d.ts",
  "src/**/types.ts",
  "src/test/**",
  "src/**/*.test.{ts,tsx}",
];
/** 틀 파일의 줄 수 상한. 넘으면 판단이 들어간 것이다 */
const FRAME_MAX_LINES = 40;

const errors = [];
const config = readFileSync(join(WEB, "vitest.config.ts"), "utf8");
const block = /export const COVERAGE_EXCLUDES = \[([\s\S]*?)\];/.exec(config)?.[1];
if (block === undefined) {
  errors.push("vitest.config.ts에서 COVERAGE_EXCLUDES를 찾지 못했다.");
} else {
  const listed = [...block.matchAll(/^\s*"([^"]+)",?\s*$/gm)].map((match) => match[1]);
  const extra = listed.filter((entry) => !ALLOWED.includes(entry));
  const gone = ALLOWED.filter((entry) => !listed.includes(entry));
  if (extra.length > 0) errors.push(`약속에 없는 제외: ${extra.join(", ")}`);
  if (gone.length > 0) errors.push(`목록에서 사라진 제외: ${gone.join(", ")}`);
  for (const entry of listed.filter((item) => !item.includes("*"))) {
    if (!existsSync(join(WEB, entry))) errors.push(`제외 목록의 파일이 없다: ${entry}`);
  }
}

function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

const frames = files(join(WEB, "src/app")).filter((path) => /\.(ts|tsx)$/.test(path));
for (const path of frames) {
  const text = readFileSync(path, "utf8");
  const lines = text.split("\n").length;
  const name = path.slice(WEB.length);
  if (lines > FRAME_MAX_LINES)
    errors.push(`틀 파일이 길다 (${lines}줄 > ${FRAME_MAX_LINES}줄): ${name}`);
  if (/\buse(State|Reducer|Effect|Memo|Callback|Ref)\b/.test(text)) {
    errors.push(`틀 파일이 상태나 효과를 쓴다: ${name}`);
  }
}

const typeFiles = files(join(WEB, "src")).filter((path) => path.endsWith("/types.ts"));
for (const path of typeFiles) {
  const code = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
  if (/^\s*(export\s+)?(default\s+)?(async\s+)?(function|const|let|var|class|enum)\b/m.test(code)) {
    errors.push(`types.ts에 실행되는 코드가 있다: ${path.slice(WEB.length)}`);
  }
}

if (errors.length > 0) {
  for (const error of errors) console.error(`check:coverage-excludes 실패: ${error}`);
  process.exit(1);
}
console.log(
  `check:coverage-excludes 통과: 제외 ${ALLOWED.length}갈래, 틀 파일 ${frames.length}개(모두 ${FRAME_MAX_LINES}줄 이하), types.ts ${typeFiles.length}개.`,
);
