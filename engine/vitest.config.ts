import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // 테스트는 빌드 없이 shared의 소스를 직접 본다
      "@aidlc-dungeon/shared": new URL("../shared/src/index.ts", import.meta.url).pathname,
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    reporters: ["default", "json"],
    outputFile: { json: "coverage/test-results.json" },
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts", "src/types.ts"],
      reporter: ["text-summary", "json-summary"],
      // CORE-NFR-14
      thresholds: { lines: 90, functions: 90, statements: 90, branches: 85 },
    },
  },
});
