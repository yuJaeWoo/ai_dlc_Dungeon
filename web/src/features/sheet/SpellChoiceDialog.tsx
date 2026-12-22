// 주문 고르기 창. 캐릭터 시트와 플레이 화면이 함께 쓴다 (W-CHR-9).
"use client";

import type { SpellChoiceOffer } from "@aidlc-dungeon/shared";
import { useState } from "react";
import { errorText, type UiError } from "@/lib/ui-error";
import { Button } from "@/ui/Button";
import { Dialog } from "@/ui/Dialog";
import { Notice } from "@/ui/Notice";
import { SpellPicker } from "./SpellPicker";

interface SpellChoiceDialogProps {
  offer: SpellChoiceOffer | null;
  submitting: boolean;
  error: UiError | null;
  onSubmit: (spellIds: string[]) => void;
  onClose: () => void;
}

export function SpellChoiceDialog({
  offer,
  submitting,
  error,
  onSubmit,
  onClose,
}: SpellChoiceDialogProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [offerKey, setOfferKey] = useState<SpellChoiceOffer | null>(offer);
  // 후보가 바뀌면 고른 것을 비운다
  if (offer !== offerKey) {
    setOfferKey(offer);
    setSelected([]);
  }
  // 고를 수가 채워져야 보낼 수 있다. 후보가 모자라면 후보의 수가 고를 수다 (W-CHR-9)
  const picks = offer === null ? 0 : Math.min(offer.picks, offer.candidates.length);
  return (
    <Dialog
      open={offer !== null}
      onClose={onClose}
      locked={submitting}
      wide
      title="새 주문 고르기"
      description={`${picks}개를 골라 주세요. 지금 ${selected.length}개를 골랐습니다.`}
      footer={
        <>
          <Button onClick={onClose} disabled={submitting}>
            나중에
          </Button>
          <Button
            variant="primary"
            busy={submitting}
            disabled={picks === 0 || selected.length !== picks}
            onClick={() => {
              onSubmit(selected);
            }}
          >
            이 주문으로 정하기
          </Button>
        </>
      }
    >
      {error === null ? null : (
        <Notice tone="error" className="mb-3">
          {errorText(error)}
        </Notice>
      )}
      {offer === null ? null : (
        <SpellPicker
          candidates={offer.candidates}
          selected={selected}
          onChange={setSelected}
          canAdd={() => selected.length < picks}
          disabled={submitting}
        />
      )}
    </Dialog>
  );
}
