// 패키지 의존 방향을 확인한다 (CORE-NFR-18, API-NFR-57, WEB-NFR-74).
//
// shared는 아무것도 쓰지 않고, engine은 shared와 zod만 쓴다. api는 정해 둔 목록만 쓴다.
// 가져오기 구문은 ESLint가 막지만, package.json에 의존성이 슬쩍 늘어나는 것은 여기서 막는다.
import { readFileSync } from "node:fs";

const ALLOWED = {
  shared: [],
  engine: ["@aidlc-dungeon/shared", "zod"],
  // 고른 까닭은 aidlc-docs/construction/api/nfr-requirements/tech-stack-decisions.md에 있다
  api: [
    "@aidlc-dungeon/engine",
    "@aidlc-dungeon/shared",
    "@anthropic-ai/sdk",
    "@nestjs/common",
    "@nestjs/core",
    "@nestjs/platform-express",
    "@nestjs/throttler",
    "@prisma/adapter-better-sqlite3",
    "@prisma/client",
    "pino",
    "reflect-metadata",
    "rxjs",
    "yaml",
    "zod",
  ],
  // 고른 까닭은 aidlc-docs/construction/web/nfr-requirements/tech-stack-decisions.md에 있다.
  // web은 engine과 api를 쓰지 않는다 (WEB-NFR-74)
  web: [
    "@aidlc-dungeon/shared",
    "@fontsource/noto-serif-kr",
    "@tanstack/react-query",
    "eventsource-parser",
    "next",
    "pretendard",
    "radix-ui",
    "react",
    "react-dom",
    "three",
  ],
};

const problems = [];
for (const [dir, allowed] of Object.entries(ALLOWED)) {
  const manifest = JSON.parse(
    readFileSync(new URL(`../${dir}/package.json`, import.meta.url), "utf8"),
  );
  for (const field of ["dependencies", "peerDependencies", "optionalDependencies"]) {
    for (const name of Object.keys(manifest[field] ?? {})) {
      if (!allowed.includes(name)) {
        problems.push(`${dir}/package.json의 ${field}에 허용되지 않은 패키지가 있다: ${name}`);
      }
    }
  }
  for (const name of allowed) {
    if (!(name in (manifest.dependencies ?? {}))) {
      problems.push(`${dir}/package.json의 dependencies에 ${name}이 없다.`);
    }
  }
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`check:deps 실패: ${problem}`);
  process.exit(1);
}
console.log(
  "check:deps 통과: shared는 의존성이 없고, engine은 shared와 zod만, api와 web은 정해 둔 목록만 쓴다.",
);
