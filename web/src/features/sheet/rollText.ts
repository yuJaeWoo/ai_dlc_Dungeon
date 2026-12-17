// 굴림 하나를 글로 적는다. 굴림 카드와 낭독기의 알림이 함께 쓴다 (W-ROLL-7, 8, WP-14).
// 서버가 준 것만 쓴다. 난이도와 방어도는 타입에 없다.
import type { PublicRoll } from "@aidlc-dungeon/shared";
import { signed } from "@/lib/korean";
import { OUTCOME_NAME } from "./labels";

/** 카드의 제목 */
export function rollTitle(roll: PublicRoll): string {
  if (roll.kind === "amount") return roll.purpose === "damage" ? "피해" : "회복";
  return roll.actor === "npc" && roll.actorName !== null
    ? `${roll.actorName} · ${roll.label}`
    : roll.label;
}

/** 유리함·불리함의 이름. 보통이면 null */
export function modeName(roll: PublicRoll): string | null {
  if (roll.kind !== "test" || roll.mode === "normal") return null;
  return roll.mode === "advantage" ? "유리함" : "불리함";
}

/** 성패 또는 치명타의 글. 없으면 null */
export function rollVerdict(roll: PublicRoll): string | null {
  if (roll.kind === "test") return OUTCOME_NAME[roll.outcome];
  return roll.critical ? "치명타" : null;
}

/** 낭독기에 전할 한 문장 */
export function rollSentence(roll: PublicRoll): string {
  if (roll.kind === "amount") {
    const critical = roll.critical ? " 치명타." : "";
    return `${rollTitle(roll)} ${roll.total}.${critical}`;
  }
  const mode = modeName(roll);
  const dice =
    mode === null
      ? `주사위 ${roll.kept}`
      : `${mode}, 주사위 ${roll.dice.join("와 ")} 가운데 ${roll.kept}`;
  const total =
    roll.modifier === null || roll.total === null
      ? ""
      : `, 수정치 ${signed(roll.modifier)}, 합계 ${roll.total}`;
  return `${rollTitle(roll)}: ${dice}${total}. ${OUTCOME_NAME[roll.outcome]}.`;
}
