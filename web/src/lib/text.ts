// 화면의 고정 문구 (business-logic-model.md 4.6절, 6장). 한국어뿐이다 (W-TEXT-1).
import type { TurnFailureReason } from "@aidlc-dungeon/shared";

export const SERVICE_NAME = "TRPG 메이커";

/** 실패 까닭의 문구 (W-FAIL-6) */
export const FAILURE_REASON_TEXT: Record<TurnFailureReason, string> = {
  key_missing: "등록된 API 키가 없습니다.",
  key_invalid: "API 키가 거절됐습니다. 키가 지워졌거나 바뀌었는지 확인해 주세요.",
  key_limit:
    "API 키의 사용량 한도에 걸렸습니다. 잠시 뒤에 다시 시도하거나 Claude Console에서 한도를 확인해 주세요.",
  gm_unavailable: "GM과 연결하지 못했습니다. 잠시 뒤에 다시 시도해 주세요.",
  gm_declined: "GM이 이 행동에 답하지 않았습니다. 다르게 적어 보세요.",
  ruling_rejected: "GM이 판정을 정리하지 못했습니다. 다시 보내거나 다르게 적어 보세요.",
  internal: "문제가 생겼습니다. 다시 시도해 주세요.",
};

export const STAGE_TEXT = {
  submitting: "보내는 중",
  adjudicating: "GM이 판정하고 있습니다",
  retrying: "GM이 판정을 다시 살피고 있습니다",
  narrating: "GM이 서술하고 있습니다",
  resuming: "서술을 이어 받고 있습니다",
  reconnecting: "연결이 끊겼습니다. 다시 연결하고 있습니다",
  disconnected: "연결이 끊겼습니다.",
} as const;

export const PLAY_TEXT = {
  inputPlaceholder: "무엇을 하시겠습니까? 자유롭게 적어 주세요.",
  blockedByNarration: "서술을 마저 받은 뒤에 다음 행동을 보낼 수 있습니다.",
  spellChoice: "레벨이 올라 새 주문을 고를 수 있습니다.",
  endingKept: "이 모험에서 얻은 것이 캐릭터에 남았습니다.",
  notSent: "보내지 못함",
  narrationInterrupted: "서술이 끊겼습니다",
  copyHint: "보낸 글을 복사해 두세요. 키 설정에서 돌아오면 이 글은 남아 있지 않습니다.",
  leaveConfirm: "GM이 아직 답하고 있습니다. 지금 떠나면 서술을 놓칠 수 있습니다. 떠날까요?",
} as const;

/** 제안 예시 (6.3절). 마지막 것은 누를 수 없는 안내다 */
export const SUGGESTIONS_HEADING = "이렇게 해 볼 수 있어요. 정해진 답은 없습니다.";
export const SUGGESTIONS: readonly { text: string; hintOnly: boolean }[] = [
  { text: "주변을 자세히 살펴본다.", hintOnly: false },
  { text: "가까이 있는 사람에게 무슨 일이 있었는지 묻는다.", hintOnly: false },
  { text: "가진 물건으로 할 수 있는 엉뚱한 일을 떠올려 시도해 본다.", hintOnly: false },
  {
    text: "(판정이 이상하다고 느껴질 때) 방금 판정은 이런 까닭으로 달라져야 한다고 생각해.",
    hintOnly: true,
  },
];

/** API 키 안내 네 항목 (6.2절, W-KEY-1) */
export const KEY_GUIDE: readonly { title: string; body: string }[] = [
  {
    title: "보관과 전송",
    body: "키는 서버에 암호화해 보관합니다. 화면에는 끝 네 자리만 보이고, 등록한 뒤에는 누구도 전체를 다시 볼 수 없습니다. 키는 Anthropic의 API를 부르는 데에만 쓰입니다.",
  },
  {
    title: "예상 비용",
    body: "30턴 안팎의 모험 한 번에 2달러 안팎이 듭니다. 어림한 값이며 실제 비용은 Claude Console에서 확인할 수 있습니다.",
  },
  {
    title: "전용 키 권고",
    body: "이 서비스 전용 키를 새로 만들고, 지출 한도를 낮게 걸어 두기를 권합니다.",
  },
  {
    title: "삭제",
    body: "키는 언제든 이 화면에서 지울 수 있습니다. 지우면 서버에서도 사라집니다.",
  },
];

export const CLAUDE_CONSOLE_KEYS_URL = "https://console.anthropic.com/settings/keys";
export const REPOSITORY_URL = "https://github.com/yuJaeWoo/ai_dlc_Dungeon";
export const SRD_NOTICE =
  "이 서비스의 룰은 Wizards of the Coast LLC의 System Reference Document 5.2.1(SRD 5.2.1)을 바탕으로 하며, SRD 5.2.1은 Creative Commons Attribution 4.0 International License(CC-BY-4.0)로 제공됩니다.";
export const SRD_LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/legalcode";
