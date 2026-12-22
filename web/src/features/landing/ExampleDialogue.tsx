// 예시 대화 네 토막 (business-logic-model.md 6.1절). 화면에 고정된 글이다 (W-TEXT-3).

const EXAMPLES: readonly { kind: string; player: string; gm: string; roll?: string }[] = [
  {
    kind: "가능",
    player: "문틈으로 안을 들여다본다.",
    gm: "문틈 사이로 어둑한 방이 보인다. 탁자 위에 꺼져 가는 등잔, 그 옆에 엎어진 의자 하나. 인기척은 없다.",
  },
  {
    kind: "조건부 가능",
    player: "잠긴 문을 연다.",
    gm: "자물쇠는 낡았지만 맨손으로 열릴 물건이 아니다. 가는 철사나 도둑 도구 같은 것이 있다면 이야기가 달라질 것이다.",
  },
  {
    kind: "주사위",
    player: "지붕으로 기어올라 창문으로 들어간다.",
    roll: "민첩 판정 · 주사위 14 +3 = 17 · 성공",
    gm: "젖은 기와가 발밑에서 미끄러지지만 당신은 처마를 붙잡고 몸을 끌어올린다. 창문은 안쪽으로 조용히 열린다.",
  },
  {
    kind: "불가능",
    player: "주머니에서 열쇠를 꺼낸다.",
    gm: "주머니를 뒤져 보지만 손에 잡히는 것은 동전 몇 닢뿐이다. 이 문의 열쇠를 당신은 가진 적이 없다.",
  },
];

export function ExampleDialogue() {
  return (
    <section aria-labelledby="examples-heading" className="flex flex-col gap-4">
      <h2 id="examples-heading" className="text-xl font-semibold">
        이런 식으로 진행됩니다
      </h2>
      <p className="text-sm text-muted">
        아래는 보여 주려고 만든 예시입니다. 실제 판정 결과가 아닙니다.
      </p>
      <ol className="m-0 flex list-none flex-col gap-4 p-0">
        {EXAMPLES.map((example) => (
          <li key={example.kind} className="rounded-lg border border-line bg-surface p-4">
            <p className="text-sm font-semibold text-accent">{example.kind}</p>
            <p className="mt-2 rounded-md bg-raised px-3 py-2">
              <span className="text-sm text-muted">플레이어 </span>
              {example.player}
            </p>
            {example.roll === undefined ? null : (
              <p className="tabular mt-2 text-sm text-success">{example.roll}</p>
            )}
            <p className="narration mt-2">
              <span className="font-sans text-sm text-muted">GM </span>
              {example.gm}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
