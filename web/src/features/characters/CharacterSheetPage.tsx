// 캐릭터 시트 (W4s). 상태 패널과 같은 구성 요소로 그린다 (W-STATE-4).
"use client";

import Link from "next/link";
import { useState } from "react";
import { useCharacter, useChooseCharacterSpells, useInvalidate } from "@/api/queries";
import { SpellChoiceDialog } from "@/features/sheet/SpellChoiceDialog";
import { StatusPanel } from "@/features/sheet/StatusPanel";
import { toUiError, type UiError } from "@/lib/ui-error";
import { Button } from "@/ui/Button";
import { LoadFailure } from "@/ui/LoadFailure";
import { Notice } from "@/ui/Notice";
import { PageTitle } from "@/ui/PageTitle";
import { Skeleton } from "@/ui/Spinner";

export function CharacterSheetPage({ characterId }: { characterId: string }) {
  const character = useCharacter(characterId);
  const choose = useChooseCharacterSpells(characterId);
  const invalidate = useInvalidate();
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<UiError | null>(null);

  if (character.status !== "ready") {
    return (
      <main className="mx-auto flex max-w-3xl flex-col gap-5 p-5">
        <PageTitle title="캐릭터 시트" />
        {character.status === "loading" ? (
          <Skeleton lines={6} />
        ) : (
          <LoadFailure
            error={character.error}
            onRetry={character.retry}
            back={{ href: "/characters", label: "캐릭터 목록으로" }}
          />
        )}
      </main>
    );
  }

  const detail = character.data;
  const offer = detail.spellChoice;
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-5 p-5">
      <PageTitle title={`${detail.sheet.name} · 캐릭터 시트`}>{detail.sheet.name}</PageTitle>
      <p className="text-muted">끝낸 모험 {detail.adventuresCompleted}개</p>

      {detail.activeSessionId === null ? null : (
        <Notice
          action={
            <Link
              href={`/play/${encodeURIComponent(detail.activeSessionId)}`}
              className="inline-flex min-h-11 items-center text-accent underline"
            >
              모험으로 가기
            </Link>
          }
        >
          지금 모험 중입니다. 여기 보이는 것은 모험에 들어가기 전의 모습입니다.
        </Notice>
      )}

      {offer === null ? null : (
        <Notice
          tone="success"
          action={
            <Button
              variant="primary"
              onClick={() => {
                setError(null);
                setPicking(true);
              }}
            >
              주문 고르기
            </Button>
          }
        >
          레벨이 올라 새 주문을 고를 수 있습니다.
        </Notice>
      )}

      <div className="overflow-hidden rounded-lg border border-line">
        <StatusPanel
          mode="sheet"
          character={detail.sheet}
          derived={detail.derived}
          inventory={detail.items.map((entry, index) => ({
            id: `${index}`,
            name: entry.item.name,
            kind: entry.item.kind,
            quantity: entry.quantity,
          }))}
        />
      </div>

      <SpellChoiceDialog
        offer={picking ? offer : null}
        submitting={choose.isPending}
        error={error}
        onClose={() => {
          setPicking(false);
        }}
        onSubmit={(spellIds) => {
          setError(null);
          choose.mutate(spellIds, {
            onSuccess: () => {
              setPicking(false);
            },
            onError: (thrown) => {
              const failure = toUiError(thrown);
              // 고를 것이 없다는 답이면 창을 닫고 다시 받는다. 안내하지 않는다
              if (failure.code === "no_spell_choice") {
                setPicking(false);
                invalidate.character(characterId);
              } else {
                setError(failure);
              }
            },
          });
        }}
      />
    </main>
  );
}
