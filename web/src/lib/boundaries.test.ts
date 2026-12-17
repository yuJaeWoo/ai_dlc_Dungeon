// 코드의 모양으로 지키는 규칙을 소스를 읽어 확인한다.
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(process.cwd(), "src");

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

const sources = files(SRC).filter((path) => /\.(ts|tsx)$/.test(path));
const production = sources.filter(
  (path) => !/\.test\.(ts|tsx)$/.test(path) && !path.includes("/src/test/"),
);

describe("웹의 경계", () => {
  it("W-BOUND-2: 타입은 shared의 것뿐이다. engine과 api를 가져다 쓰지 않는다", () => {
    const offenders = sources.filter((path) =>
      /from "(@aidlc-dungeon\/(engine|api)|(\.\.\/)+(engine|api)\/)/.test(
        readFileSync(path, "utf8"),
      ),
    );
    expect(offenders).toEqual([]);
    const manifest = JSON.parse(readFileSync(resolve(process.cwd(), "package.json"), "utf8")) as {
      dependencies: Record<string, string>;
    };
    expect(
      Object.keys(manifest.dependencies).filter((name) => name.startsWith("@aidlc-dungeon/")),
    ).toEqual(["@aidlc-dungeon/shared"]);
  });

  it("W-BOUND-3: 요청을 만드는 곳은 api/ 뿐이다", () => {
    const offenders = production.filter(
      (path) =>
        !path.includes("/src/api/") &&
        /\bfetch\(|XMLHttpRequest|new EventSource|new WebSocket/.test(readFileSync(path, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("W-TEXT-5: 화면은 어두운 모양 하나다. 밝은 모양으로 바꾸는 길이 없다", () => {
    const css = readFileSync(join(SRC, "styles/globals.css"), "utf8");
    expect(css).not.toMatch(/prefers-color-scheme/);
    expect(css).toMatch(/color-scheme:\s*dark/);
    const switches = production.filter((path) =>
      /prefers-color-scheme|data-theme|setTheme/.test(readFileSync(path, "utf8")),
    );
    expect(switches).toEqual([]);
  });

  it("WP-8: three.js를 아는 파일은 그리는 파일 하나뿐이다", () => {
    const users = production.filter((path) => /from "three"/.test(readFileSync(path, "utf8")));
    expect(users.map((path) => path.slice(SRC.length))).toEqual([
      "/features/play/dice/DiceCanvas.tsx",
    ]);
  });
});
