// 지난 턴을 GM에게 줄 글로 옮기고, 길어지면 묶음 단위로 줄인다 (A-CTX-4~8, AP-13).
//
// 줄이는 단위가 묶음인 까닭: 턴마다 조금씩 줄이면 입력의 앞부분이 매번 바뀌어 재사용이 깨진다.
// 어느 묶음까지 줄였는지는 저장하지 않는다. 턴 기록에서 다시 계산하며, 같은 턴에서는 같은 결과가 나온다.

import { stableJson } from "../../common/stable-json.js";

export interface HistoryTurn {
  seq: number;
  turnId: string;
  playerText: string;
  /** 판정의 요약. 판정자용에는 수치가 있고 서술자용에는 없다 */
  summary: string;
  narration: string | null;
}

export interface HistoryNote {
  afterSeq: number;
  text: string;
}

export interface HistoryOptions {
  blockSize: number;
  /** 지난 턴 전체의 분량 기준. 글자 수로 어림한다 */
  budgetChars: number;
}

function entryText(turn: HistoryTurn, withNarration: boolean): string {
  return stableJson({
    turn: turn.seq,
    turn_id: turn.turnId,
    player_text: turn.playerText,
    result: turn.summary,
    ...(withNarration && turn.narration !== null ? { narration: turn.narration } : {}),
  });
}

/**
 * 서술을 뺄 묶음의 수를 정한다. 마지막 묶음과 그 앞 묶음은 언제나 서술까지 준다.
 * 분량이 기준을 넘으면 가장 오래된 묶음부터 뺀다.
 */
export function strippedBlockCount(turns: readonly HistoryTurn[], options: HistoryOptions): number {
  const blockOf = (turn: HistoryTurn): number => Math.floor((turn.seq - 1) / options.blockSize);
  const last = turns.at(-1);
  if (last === undefined) return 0;
  const maxStrippable = Math.max(0, blockOf(last) - 1);

  let total = turns.reduce((sum, turn) => sum + entryText(turn, true).length, 0);
  let stripped = 0;
  while (total > options.budgetChars && stripped < maxStrippable) {
    for (const turn of turns) {
      if (blockOf(turn) === stripped) {
        total -= entryText(turn, true).length - entryText(turn, false).length;
      }
    }
    stripped += 1;
  }
  return stripped;
}

/**
 * 지난 턴을 턴마다 글 하나로 만든다. 오래된 것부터다.
 * 턴마다 조각을 나누는 까닭: 재사용 지점을 마지막 턴에 두면, 다음 턴에서 그 앞까지가 그대로 읽힌다 (AP-9).
 * 턴이 아닌 일의 기록(주문 고르기)은 그 일이 있었던 자리에 한 줄로 넣는다 (A-SPELL-8).
 */
export function historyEntries(
  turns: readonly HistoryTurn[],
  notes: readonly HistoryNote[],
  options: HistoryOptions,
): string[] {
  const stripped = strippedBlockCount(turns, options);
  const notesAfter = (seq: number): string[] =>
    notes.filter((note) => note.afterSeq === seq).map((note) => stableJson({ note: note.text }));

  const entries = [...notesAfter(0)];
  for (const turn of turns) {
    const block = Math.floor((turn.seq - 1) / options.blockSize);
    entries.push(entryText(turn, block >= stripped), ...notesAfter(turn.seq));
  }
  return entries;
}
