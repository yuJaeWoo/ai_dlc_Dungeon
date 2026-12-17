// 주사위의 인터페이스와 테스트용 고정 주사위 (NFR 설계 패턴 2).

/** 엔진이 결과가 달라질 수 있는 유일한 원천. 밖에서 주입한다 (DICE-1). */
export interface Dice {
  /** 1 이상 sides 이하의 정수 */
  roll(sides: number): number;
}

export interface FixedDice extends Dice {
  /** 아직 쓰지 않은 눈의 수 */
  remaining(): number;
}

/**
 * 미리 정한 눈을 차례로 내는 주사위. 테스트와 재현에 쓴다.
 * 목록이 떨어지거나 면 수에 맞지 않는 눈이면 오류를 낸다.
 * 굴림의 횟수와 순서가 규칙의 일부이므로 조용히 넘어가지 않는다.
 */
export function createFixedDice(values: readonly number[]): FixedDice {
  const queue = [...values];
  return {
    roll(sides: number): number {
      const next = queue.shift();
      if (next === undefined) {
        throw new Error(`고정 주사위의 눈이 떨어졌다 (d${sides}를 굴리려 했다).`);
      }
      if (!Number.isInteger(next) || next < 1 || next > sides) {
        throw new Error(`고정 주사위의 눈 ${next}은 d${sides}에서 나올 수 없다.`);
      }
      return next;
    },
    remaining(): number {
      return queue.length;
    },
  };
}
