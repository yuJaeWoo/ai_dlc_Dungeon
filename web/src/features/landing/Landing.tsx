// 시작 화면 (W1). 로그인 없이 열린다 (W-NAV-1, W-TEXT-2, W-TEXT-3).
import { LOGIN_URL } from "@/api/endpoints";
import { REPOSITORY_URL, SERVICE_NAME, SRD_LICENSE_URL, SRD_NOTICE } from "@/lib/text";
import { LinkButton } from "@/ui/Button";
import { ExternalLink } from "@/ui/ExternalLink";
import { Notice } from "@/ui/Notice";
import { ExampleDialogue } from "./ExampleDialogue";
import { HowItWasBuilt } from "./HowItWasBuilt";
import { RedirectSignedIn } from "./RedirectSignedIn";

export type LandingNotice = "login_failed" | "expired" | null;

const NOTICE_TEXT: Record<Exclude<LandingNotice, null>, string> = {
  login_failed: "로그인하지 못했습니다. 다시 시도해 주세요.",
  expired: "로그인이 풀렸습니다. 다시 로그인해 주세요.",
};

export function Landing({ notice }: { notice: LandingNotice }) {
  return (
    <>
      <RedirectSignedIn />
      <main className="mx-auto flex max-w-3xl flex-col gap-12 px-5 py-12">
        <section className="flex flex-col gap-5">
          <p className="text-sm font-semibold text-accent">{SERVICE_NAME}</p>
          <h1 className="font-serif text-4xl leading-tight font-bold">
            무엇이든 제안하세요. GM이 판정합니다.
          </h1>
          <p className="text-lg text-muted">
            정해진 선택지가 없는 솔로 TRPG. AI 게임 마스터가 룰과 상황을 보고 되는지, 조건이 붙는지,
            안 되는지를 가르고, 애매하면 주사위를 굴립니다.
          </p>
          {notice === null ? null : <Notice tone="error">{NOTICE_TEXT[notice]}</Notice>}
          <div>
            <LinkButton href={LOGIN_URL} variant="primary" plain>
              카카오로 로그인
            </LinkButton>
          </div>
        </section>

        <ExampleDialogue />

        <section aria-labelledby="needs-heading" className="flex flex-col gap-2">
          <h2 id="needs-heading" className="text-xl font-semibold">
            필요한 것
          </h2>
          <p>
            카카오 계정으로 로그인합니다. 플레이에는 본인의 Claude API 키가 필요합니다. 30턴 모험에
            2달러 안팎이 듭니다.
          </p>
        </section>

        <HowItWasBuilt />
      </main>
      <footer className="border-t border-line px-5 py-6 text-sm text-muted">
        <p className="mx-auto max-w-3xl">
          {SRD_NOTICE} <ExternalLink href={SRD_LICENSE_URL}>CC-BY-4.0 전문</ExternalLink>
          {" · "}
          <ExternalLink href={REPOSITORY_URL}>저장소</ExternalLink>
        </p>
      </footer>
    </>
  );
}
