// 실제 주사위. 엔진에서 난수를 쓸 수 있는 유일한 파일이다 (CORE-NFR-3, 9).
import { randomInt } from "node:crypto";
import type { Dice } from "./dice.js";

/** 운영체제의 암호학적 난수로 굴리는 주사위. 치우침 없는 추출은 randomInt가 보장한다. */
export function createCryptoDice(): Dice {
  return {
    roll(sides: number): number {
      if (!Number.isInteger(sides) || sides < 1) {
        throw new Error(`주사위의 면 수가 올바르지 않다: ${sides}`);
      }
      return randomInt(1, sides + 1);
    },
  };
}
