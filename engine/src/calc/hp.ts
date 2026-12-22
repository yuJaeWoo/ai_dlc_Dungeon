// HP (CALC-8, CALC-9).
import { abilityModifier } from "./abilities.js";

/** CALC-8. 1레벨의 최대 HP. */
export function initialMaxHp(hitDie: number, constitution: number): number {
  return Math.max(1, hitDie + abilityModifier(constitution));
}

/** CALC-9. 굴리지 않고 평균값을 쓴다. 결과가 정해져 있어 조작 여지가 없다. */
export function levelUpHpGain(hitDie: number, constitution: number): number {
  return Math.max(1, Math.floor(hitDie / 2) + 1 + abilityModifier(constitution));
}
