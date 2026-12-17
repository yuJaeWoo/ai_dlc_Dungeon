// 만든 방법 (business-logic-model.md 6.1절).
import { REPOSITORY_URL } from "@/lib/text";
import { ExternalLink } from "@/ui/ExternalLink";

const PIPELINE: readonly { who: string; what: string; ai: boolean }[] = [
  { who: "플레이어", what: "하고 싶은 일을 자유롭게 적는다", ai: false },
  {
    who: "판정자 (AI)",
    what: "룰과 상황을 보고 되는지, 조건이 붙는지, 안 되는지를 정한다",
    ai: true,
  },
  { who: "엔진 (코드)", what: "판정을 검증하고, 주사위를 굴리고, 상태에 반영한다", ai: false },
  { who: "서술자 (AI)", what: "확정된 결과를 이야기로 쓴다", ai: true },
];

const STAGES = ["요구사항", "사용자 스토리", "설계", "코드 생성", "빌드와 테스트"];

export function HowItWasBuilt() {
  return (
    <section aria-labelledby="built-heading" className="flex flex-col gap-4">
      <h2 id="built-heading" className="text-xl font-semibold">
        만든 방법
      </h2>
      <p>
        AI-DLC 방식으로 만들었습니다. 단계마다 질문하고, 답을 받아 문서로 남기고, 승인을 받은 뒤에
        다음 단계로 넘어갔습니다.
      </p>
      <ol className="m-0 flex list-none flex-wrap gap-2 p-0 text-sm">
        {STAGES.map((stage, index) => (
          <li key={stage} className="rounded-full border border-edge px-3 py-1">
            {index + 1}. {stage}
          </li>
        ))}
      </ol>
      <h3 className="text-lg font-semibold">AI는 판정하고 쓰고, 계산과 상태는 코드가 맡습니다</h3>
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {PIPELINE.map((step, index) => (
          <li
            key={step.who}
            className="flex items-start gap-3 rounded-lg border border-line bg-surface p-3"
          >
            <span aria-hidden="true" className="tabular text-muted">
              {index + 1}
            </span>
            <span>
              <strong className={step.ai ? "text-accent" : undefined}>{step.who}</strong>
              <span className="block text-muted">{step.what}</span>
            </span>
          </li>
        ))}
      </ol>
      <p>
        <ExternalLink href={REPOSITORY_URL}>저장소에서 설계 문서와 코드 보기</ExternalLink>
      </p>
    </section>
  );
}
