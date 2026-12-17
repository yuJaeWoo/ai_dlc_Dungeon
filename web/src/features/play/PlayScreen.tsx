// 플레이 화면 (W6). 그리기만 한다: 판단은 상태를 바꾸는 함수가, 통신과 시계는 일꾼이 한다.
// 판정 유형의 딱지를 붙이지 않는다. 서버가 보내지 않고, 화면이 서술에서 짐작하지 않는다 (W-PLAY-12).
"use client";

import { useCallback, useMemo, type ReactNode } from "react";
import { SpellChoiceDialog } from "@/features/sheet/SpellChoiceDialog";
import { StatusPanel } from "@/features/sheet/StatusPanel";
import { LiveRegion } from "@/ui/LiveRegion";
import { LoadFailure } from "@/ui/LoadFailure";
import { PageTitle } from "@/ui/PageTitle";
import { Skeleton } from "@/ui/Spinner";
import { TabsContent, TabsList, TabsRoot, TabsTrigger } from "@/ui/Tabs";
import { cx } from "@/ui/cx";
import { ActionInput } from "./components/ActionInput";
import { ChatLog } from "./components/ChatLog";
import {
  EndingBar,
  SpellChoiceBanner,
  StageIndicator,
  Suggestions,
  TurnFailure,
} from "./components/TurnPanels";
import { DiceTray } from "./dice/DiceTray";
import { useIsNarrow } from "./runtime/media";
import { usePlaySession, type PlaySession } from "./runtime/usePlaySession";
import { canChooseSpells, canSubmit, inputBlockedReason, stageText } from "./state/playReducer";
import type { DiceStatus, PlayState } from "./state/types";

function Ready({ session, state }: { session: PlaySession; state: PlayState }) {
  const { dispatch } = session;
  const narrow = useIsNarrow();
  const highlights = useMemo(() => new Set(state.highlights), [state.highlights]);
  const onStatus = useCallback(
    (status: DiceStatus) => {
      dispatch({ type: "dice_status", status });
    },
    [dispatch],
  );
  const onSkip = useCallback(() => {
    dispatch({ type: "skip_rolls" });
  }, [dispatch]);

  const stage = stageText(state);
  const failed = state.entries.find(
    (entry) => entry.kind === "player" && entry.delivery === "failed",
  );
  const ended = state.phase.kind === "ended";
  const character = state.state.character;

  const chat = (
    <div className="flex min-h-0 flex-1 flex-col">
      <ChatLog
        entries={state.entries}
        overlay={<DiceTray roll={session.roll} onStatus={onStatus} onSkip={onSkip} />}
        overlayActive={session.roll !== null}
        tail={
          <>
            {stage === null ? null : <StageIndicator text={stage} />}
            <TurnFailure
              sessionId={state.sessionId}
              phase={state.phase}
              failedText={failed?.kind === "player" ? failed.text : null}
              onResend={() => {
                dispatch({ type: "resend" });
              }}
              onEdit={() => {
                dispatch({ type: "edit_failed" });
              }}
              onResume={() => {
                dispatch({ type: "resume_requested" });
              }}
              onReconnect={() => {
                dispatch({ type: "reconnect_requested" });
              }}
            />
            {state.showSuggestions ? (
              <Suggestions
                onPick={(text) => {
                  dispatch({ type: "suggestion_picked", text });
                }}
              />
            ) : null}
            {state.spellChoiceAvailable ? (
              <SpellChoiceBanner
                enabled={canChooseSpells(state)}
                loading={state.spellDialog.status === "loading"}
                onOpen={() => {
                  dispatch({ type: "spell_choice_requested" });
                }}
              />
            ) : null}
          </>
        }
      />
      {ended ? (
        <EndingBar title={state.summary.endingTitle} characterId={state.summary.characterId} />
      ) : (
        <ActionInput
          draft={state.draft}
          blocked={inputBlockedReason(state)}
          canSubmit={canSubmit(state)}
          notice={state.inputNotice}
          focusToken={session.focusToken}
          mayFocus={!narrow || state.narrowTab === "chat"}
          onChange={(text) => {
            dispatch({ type: "draft_changed", text });
          }}
          onSubmit={() => {
            dispatch({ type: "submit" });
          }}
        />
      )}
    </div>
  );

  const sheet = (
    <StatusPanel
      mode="play"
      character={character}
      derived={state.state.derived}
      inventory={state.state.inventory}
      location={state.state.location}
      npcs={state.state.npcs}
      progress={state.state.progress}
      latestRolls={state.latestRolls}
      highlights={highlights}
    />
  );

  let layout: ReactNode;
  if (narrow) {
    // 두 탭. 둘 다 언제나 문서에 있고 보지 않는 쪽을 숨긴다 (WP-13)
    layout = (
      <TabsRoot
        value={state.narrowTab}
        onValueChange={(tab) => {
          dispatch({ type: "tab_selected", tab: tab === "sheet" ? "sheet" : "chat" });
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex items-center justify-between border-b border-line bg-surface pr-4">
          <TabsList label="플레이 화면의 구역">
            <TabsTrigger value="chat">
              대화
              {state.chatUnread ? (
                <span className="ml-1 text-accent">
                  <span aria-hidden="true">•</span>
                  <span className="sr-only-live">새 내용</span>
                </span>
              ) : null}
            </TabsTrigger>
            <TabsTrigger value="sheet">캐릭터</TabsTrigger>
          </TabsList>
          <p className={cx("tabular rounded-sm text-sm", highlights.has("hp") && "highlighted")}>
            <span className="text-muted">HP </span>
            <strong>
              {character.hp}/{character.maxHp}
            </strong>
            <span className="ml-3 text-muted">방어도 </span>
            <strong>{state.state.derived.armorClass}</strong>
          </p>
        </div>
        <TabsContent
          value="chat"
          forceMount
          className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
        >
          {chat}
        </TabsContent>
        <TabsContent
          value="sheet"
          forceMount
          className="min-h-0 flex-1 overflow-y-auto data-[state=inactive]:hidden"
        >
          {sheet}
        </TabsContent>
      </TabsRoot>
    );
  } else {
    layout = (
      <div className="flex min-h-0 flex-1">
        <section aria-label="대화" className="flex min-h-0 min-w-0 flex-1 flex-col">
          {chat}
        </section>
        <aside aria-label="캐릭터" className="w-90 shrink-0 overflow-y-auto border-l border-line">
          {sheet}
        </aside>
      </div>
    );
  }

  return (
    <>
      <PageTitle title={`${state.summary.scenarioTitle} · ${state.summary.characterName}`} hidden />
      <LiveRegion polite={session.polite} assertive={session.assertive} />
      {layout}
      <SpellChoiceDialog
        offer={state.spellDialog.offer}
        submitting={state.spellDialog.status === "submitting"}
        error={state.spellDialog.error}
        onSubmit={(spellIds) => {
          dispatch({ type: "spells_submitted", spellIds });
        }}
        onClose={() => {
          dispatch({ type: "spell_choice_closed" });
        }}
      />
    </>
  );
}

export function PlayScreen({ sessionId }: { sessionId: string }) {
  const session = usePlaySession(sessionId);
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      {session.status === "failed" && session.error !== null ? (
        <div className="mx-auto w-full max-w-3xl p-4">
          <LoadFailure
            error={session.error}
            onRetry={session.retry}
            back={{ href: "/adventures", label: "모험 목록으로" }}
          />
        </div>
      ) : session.state === null ? (
        <div className="mx-auto w-full max-w-3xl p-4" aria-busy="true">
          <Skeleton lines={6} />
        </div>
      ) : (
        <Ready session={session} state={session.state} />
      )}
    </main>
  );
}
