/** 시각의 원천. 테스트는 손으로 돌리는 시계를 넣는다. */
export interface Clock {
  now(): Date;
}

export const CLOCK = Symbol("CLOCK");

export const systemClock: Clock = {
  now: () => new Date(),
};
