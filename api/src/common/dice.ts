import { createCryptoDice, type Dice } from "@aidlc-dungeon/engine";

/** 턴마다 새 주사위를 만든다. 테스트는 정해진 눈을 내는 주사위를 넣는다. */
export type DiceFactory = () => Dice;
export const DICE_FACTORY = Symbol("DICE_FACTORY");
export const cryptoDiceFactory: DiceFactory = () => createCryptoDice();
