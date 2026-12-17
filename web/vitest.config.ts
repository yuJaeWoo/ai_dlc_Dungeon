import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const path = (relative: string): string => new URL(relative, import.meta.url).pathname;

/**
 * 커버리지에서 빠지는 파일 (WEB-NFR-70, 72). 경로로 적는다.
 * scripts/check-coverage-excludes.mjs가 이 목록과 실제 파일을 대조한다.
 */
export const COVERAGE_EXCLUDES = [
  // 주소와 기능을 잇는 얇은 틀 파일. 판단이 없다
  "src/app/**",
  // 입체 주사위를 그리는 파일. WebGL이 있어야 돈다. 브라우저 테스트가 맡는다
  "src/features/play/dice/DiceCanvas.tsx",
  // 타입만 있는 파일과 테스트의 도우미
  "src/**/*.d.ts",
  "src/**/types.ts",
  "src/test/**",
  "src/**/*.test.{ts,tsx}",
];

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path("./src"),
      // 테스트는 빌드 없이 shared의 소스를 직접 본다
      "@aidlc-dungeon/shared": path("../shared/src/index.ts"),
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["src/test/setup.ts"],
    reporters: ["default", "json"],
    outputFile: { json: "coverage/test-results.json" },
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: COVERAGE_EXCLUDES,
      reporter: ["text-summary", "json-summary"],
      // WEB-NFR-69
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 75 },
    },
  },
});
