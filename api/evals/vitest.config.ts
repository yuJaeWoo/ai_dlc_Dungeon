// 예시 대화 묶음의 실행 설정. `pnpm --filter @aidlc-dungeon/api eval`이 쓴다.
// 실행기가 NestJS의 데코레이터를 쓰기 때문에 테스트와 같은 변환기를 거쳐 돌린다.
import { defineConfig } from "vitest/config";

const src = (path: string): string => new URL(path, import.meta.url).pathname;

export default defineConfig({
  resolve: {
    alias: {
      "@aidlc-dungeon/shared": src("../../shared/src/index.ts"),
      "@aidlc-dungeon/engine": src("../../engine/src/index.ts"),
    },
  },
  test: {
    root: src(".."),
    include: ["evals/run.eval.ts"],
    // 대화 하나가 LLM 호출 여러 번이다
    testTimeout: 30 * 60 * 1000,
    hookTimeout: 60 * 1000,
    reporters: ["default"],
  },
});
