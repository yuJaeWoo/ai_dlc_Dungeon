// 화면이 처음 받는 스크립트의 크기를 잰다 (WEB-NFR-9, WP-19).
//
//   - 시작 화면: 압축한 크기로 200KB 이하
//   - 플레이 화면: 입체 주사위를 빼고 300KB 이하
//   - 입체 주사위(three.js가 든 묶음): 따로 250KB 이하
//   - three.js는 어느 화면의 첫 묶음에도 섞이지 않는다. 굴림이 처음 필요할 때 따로 받는다
//
// web의 운영 빌드(.next) 뒤에 실행한다. 화면별 묶음의 목록은 Next.js가 빌드 때 쓰는
// 화면별 매니페스트(entryJSFiles)와 build-manifest.json의 rootMainFiles에서 읽는다.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { gzipSync } from "node:zlib";

const KB = 1024;
const LIMITS = { landing: 200 * KB, play: 300 * KB, dice: 250 * KB };
const THREE_MARKER = "WebGLRenderer";

const nextDir = fileURLToPath(new URL("../web/.next/", import.meta.url));
if (!existsSync(join(nextDir, "build-manifest.json"))) {
  console.error("check:bundle 실패: web의 운영 빌드가 없다. 먼저 pnpm build:web 을 실행할 것.");
  process.exit(1);
}

const rootFiles = JSON.parse(
  readFileSync(join(nextDir, "build-manifest.json"), "utf8"),
).rootMainFiles;

/** 화면의 매니페스트를 실행해 그 화면이 처음 받는 스크립트의 목록을 얻는다 */
function entryFiles(manifestPath) {
  const sandbox = { globalThis: {} };
  vm.runInNewContext(readFileSync(manifestPath, "utf8"), sandbox);
  const manifests = Object.values(sandbox.globalThis.__RSC_MANIFEST ?? {});
  const files = new Set(rootFiles);
  for (const manifest of manifests) {
    for (const list of Object.values(manifest.entryJSFiles ?? {})) {
      for (const file of list) if (file.endsWith(".js")) files.add(file);
    }
  }
  return [...files];
}

function manifestsUnder(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return manifestsUnder(path);
    return entry.name === "page_client-reference-manifest.js" ? [path] : [];
  });
}

const sizes = new Map();
function gzipSize(file) {
  if (!sizes.has(file)) sizes.set(file, gzipSync(readFileSync(join(nextDir, file))).length);
  return sizes.get(file);
}
const total = (files) => files.reduce((sum, file) => sum + gzipSize(file), 0);
const kb = (bytes) => `${(bytes / KB).toFixed(1)}KB`;

const chunkDir = join(nextDir, "static/chunks");
const threeChunks = readdirSync(chunkDir)
  .filter((name) => name.endsWith(".js"))
  .filter((name) => readFileSync(join(chunkDir, name), "utf8").includes(THREE_MARKER))
  .map((name) => `static/chunks/${name}`);

const appDir = join(nextDir, "server/app");
const routes = manifestsUnder(appDir).map((path) => ({
  route: path.slice(appDir.length, -"/page_client-reference-manifest.js".length) || "/",
  files: entryFiles(path),
}));

const problems = [];
const find = (route) => routes.find((entry) => entry.route === route);
const landing = find("/");
const play = find("/(app)/play/[sessionId]");
if (landing === undefined || play === undefined) {
  problems.push(
    "시작 화면이나 플레이 화면의 매니페스트를 찾지 못했다. Next.js의 빌드 구조가 바뀌었는지 볼 것.",
  );
}
if (threeChunks.length === 0) {
  problems.push("three.js가 든 묶음을 찾지 못했다. 입체 주사위가 빌드에서 빠졌는지 볼 것.");
}
for (const { route, files } of routes) {
  const mixed = files.filter((file) => threeChunks.includes(file));
  if (mixed.length > 0)
    problems.push(`three.js가 ${route} 의 첫 묶음에 섞였다: ${mixed.join(", ")}`);
}

const measured = [
  ["시작 화면", landing?.files ?? [], LIMITS.landing],
  ["플레이 화면 (주사위 제외)", play?.files ?? [], LIMITS.play],
  ["입체 주사위", threeChunks, LIMITS.dice],
];
for (const [label, files, limit] of measured) {
  const size = total(files);
  console.log(`check:bundle ${label}: ${kb(size)} / ${kb(limit)} (파일 ${files.length}개)`);
  if (size > limit)
    problems.push(`${label}의 스크립트가 기준을 넘었다: ${kb(size)} > ${kb(limit)}`);
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`check:bundle 실패: ${problem}`);
  process.exit(1);
}
console.log(`check:bundle 통과: 화면 ${routes.length}개 어디에도 three.js가 섞이지 않았다.`);
