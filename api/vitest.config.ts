import { defineConfig } from "vitest/config";

const src = (path: string): string => new URL(path, import.meta.url).pathname;

export default defineConfig({
  resolve: {
    alias: {
      // 테스트는 빌드 없이 다른 패키지의 소스를 직접 본다
      "@aidlc-dungeon/shared": src("../shared/src/index.ts"),
      "@aidlc-dungeon/engine": src("../engine/src/index.ts"),
    },
  },
  test: {
    include: ["test/**/*.test.ts"],
    reporters: ["default", "json"],
    outputFile: { json: "coverage/test-results.json" },
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/main.ts", "src/**/*.module.ts"],
      reporter: ["text-summary", "json-summary"],
      // API-NFR-51
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 75 },
    },
  },
});
