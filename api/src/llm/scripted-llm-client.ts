// 대본을 따르는 가짜 LLM (WP-21, WEB-NFR-65~67).
//
// DEV_FAKE_LLM=true일 때만 쓰인다. 실제 LLM을 부르지 않고, 플레이어의 글에 든 낱말에 따라
// 정해 둔 판정과 서술을 낸다. 브라우저 테스트와 키 없이 화면을 돌려 보는 데 쓴다.
// 운영 환경에서는 설정 검사가 이것을 켜지 못하게 막는다.
//
// 주사위는 엔진의 진짜 주사위가 굴린다. 이 파일은 눈을 정하지 않는다.

import type {
  CallOptions,
  LlmClient,
  LlmRequest,
  LlmResult,
  LlmUsage,
  NarrationChunk,
} from "./llm-client.js";

const USAGE: LlmUsage = {
  model: "scripted",
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  durationMs: 0,
};

/** 판정의 힌트 앞에 붙여 서술자 쪽이 어느 대본인지 알게 하는 표시 */
const MARK = (name: string): string => `[대본:${name}]`;

interface Script {
  /** 플레이어의 글에 이 낱말이 있으면 고른다 */
  keyword: string;
  name: string;
  /** 판정자의 출력. invalid면 엔진이 거절하는 판정을 낸다 */
  ruling: Record<string, unknown>;
  narration: string[];
  /** 서술이 첫 조각 뒤에 한 번 실패한다. 다시 받으면 끝까지 온다 */
  failNarrationOnce?: true;
}

const CHARACTER = { kind: "character" };
const WOLF = { kind: "npc", npcId: "wolf" };

const DEFAULT_SCRIPT: Script = {
  keyword: "",
  name: "기본",
  ruling: { kind: "allowed", rationale: "위험이 없는 행동이다.", operations: [], checks: [] },
  narration: [
    "당신은 그렇게 한다. ",
    "낡은 방앗간의 물레방아가 삐걱이며 느리게 돈다. ",
    "바람이 마른 풀을 쓸고 지나간다.",
  ],
};

export const SCRIPTS: readonly Script[] = [
  {
    keyword: "굴림",
    name: "굴림",
    ruling: {
      kind: "allowed",
      rationale: "몸을 써야 하는 일이라 판정이 필요하다.",
      operations: [
        { op: "add_item", source: { catalogId: "herb_bundle" }, quantity: 1 },
        { op: "damage", target: WOLF, amount: { dice: "1d6" } },
      ],
      checks: [
        {
          type: "check",
          label: "민첩(곡예) 판정",
          ability: "dex",
          proficiency: { kind: "skill", skill: "acrobatics" },
          difficulty: 5,
          mode: "advantage",
          onSuccess: [],
          onFailure: [],
        },
      ],
    },
    narration: ["몸을 낮추고 풀숲을 헤친다. ", "손끝에 마른 약초 꾸러미가 걸린다."],
  },
  {
    keyword: "전투",
    name: "전투",
    ruling: {
      kind: "allowed",
      rationale: "늑대와 맞붙는다.",
      operations: [
        { op: "meet_npc", npcId: "wolf" },
        { op: "damage", target: CHARACTER, amount: { dice: "1d4" } },
      ],
      checks: [
        {
          type: "attack",
          label: "늑대를 공격한다",
          ability: "str",
          targetNpcId: "wolf",
          mode: "normal",
          onSuccess: [{ op: "damage", target: WOLF, amount: { dice: "1d8" } }],
          onFailure: [],
        },
        {
          type: "npc_attack",
          label: "늑대가 문다",
          npcId: "wolf",
          attackBonus: 4,
          mode: "normal",
          onSuccess: [{ op: "damage", target: CHARACTER, amount: { dice: "1d6+2" } }],
          onFailure: [],
        },
      ],
    },
    narration: ["늑대가 낮게 으르렁거리며 달려든다. ", "발톱이 팔을 스치고, 당신은 이를 악문다."],
  },
  {
    keyword: "끊김",
    name: "끊김",
    ruling: {
      kind: "allowed",
      rationale: "서술이 끊기는 상황을 만든다.",
      operations: [{ op: "append_event", text: "방앗간 문을 두드렸다." }],
      checks: [],
    },
    narration: [
      "문을 두드리자 안에서 무언가 움직인다. ",
      "한참 뒤, 문틈으로 차가운 바람이 새어 나온다.",
    ],
    failNarrationOnce: true,
  },
  {
    keyword: "거절",
    name: "거절",
    // 시나리오에 없는 NPC라 엔진이 두 번 모두 돌려보낸다
    ruling: {
      kind: "allowed",
      rationale: "규칙에 맞지 않는 판정을 낸다.",
      operations: [{ op: "meet_npc", npcId: "scripted_missing_npc" }],
      checks: [],
    },
    narration: [],
  },
  {
    keyword: "레벨",
    name: "레벨",
    ruling: {
      kind: "allowed",
      rationale: "늑대를 지나쳤다.",
      operations: [{ op: "level_up", milestoneId: "past_the_wolf" }],
      checks: [],
    },
    narration: ["늑대를 뒤로하고 숨을 고른다. ", "몸이 한결 가볍다."],
  },
  {
    keyword: "결말",
    name: "결말",
    ruling: {
      kind: "allowed",
      rationale: "모험이 끝난다.",
      operations: [{ op: "end_session", endingId: "rescued" }],
      checks: [],
    },
    narration: ["약초꾼을 부축해 방앗간을 나선다. ", "마을의 불빛이 멀리서 반긴다."],
  },
];

const OPENING = [
  "해 질 녘, 당신은 버려진 방앗간 앞마당에 선다. ",
  "물레방아는 멈춘 지 오래고, 문은 반쯤 열려 있다. ",
  "안쪽 어둠에서 무언가 낮게 숨을 쉰다.",
];

const PLAYER_TEXT = /"player_text":("(?:[^"\\]|\\.)*")/g;

/** 요청에서 이번 턴의 플레이어의 글을 꺼낸다. 지난 턴의 것이 앞에 있으므로 마지막 것을 쓴다 */
export function playerTextOf(request: LlmRequest): string {
  const text = request.user.map((block) => block.text).join("\n");
  let last = "";
  for (const match of text.matchAll(PLAYER_TEXT)) {
    try {
      last = JSON.parse(match[1] ?? '""') as string;
    } catch {
      // 깨진 값은 건너뛴다
    }
  }
  return last;
}

export function scriptFor(playerText: string): Script {
  return SCRIPTS.find((script) => playerText.includes(script.keyword)) ?? DEFAULT_SCRIPT;
}

function wait(ms: number, signal: AbortSignal | undefined): Promise<boolean> {
  if (signal?.aborted === true) return Promise.resolve(false);
  if (ms <= 0) return Promise.resolve(true);
  return new Promise((resolve) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export class ScriptedLlmClient implements LlmClient {
  /** 한 번 실패시킨 서술. 같은 요청이 다시 오면 끝까지 낸다 */
  private readonly failedOnce = new Set<string>();

  constructor(private readonly chunkDelayMs: number) {}

  async adjudicate(
    request: LlmRequest & { outputSchema: Record<string, unknown> },
    options: CallOptions,
  ): Promise<LlmResult<unknown>> {
    if (!(await wait(this.chunkDelayMs, options.signal))) {
      return { ok: false, failure: "aborted", usage: null };
    }
    const script = scriptFor(playerTextOf(request));
    return {
      ok: true,
      value: {
        ruling: structuredClone(script.ruling),
        narrationHint: `${MARK(script.name)} 대본대로 서술한다.`,
      },
      usage: USAGE,
    };
  }

  async *narrate(request: LlmRequest, options: CallOptions): AsyncIterable<NarrationChunk> {
    const text = request.user.map((block) => block.text).join("\n");
    const script = [...SCRIPTS, DEFAULT_SCRIPT].find((item) => text.includes(MARK(item.name)));
    // 판정의 표시가 없는 서술 요청은 모험의 첫 장면이다
    const chunks = script === undefined ? OPENING : script.narration;
    const failAfterFirst =
      script?.failNarrationOnce === true && !this.failedOnce.has(text) ? text : null;

    for (const [index, chunk] of chunks.entries()) {
      if (!(await wait(this.chunkDelayMs, options.signal))) {
        yield { type: "failed", failure: "aborted", usage: null };
        return;
      }
      yield { type: "text", text: chunk };
      if (failAfterFirst !== null && index === 0) {
        this.failedOnce.add(failAfterFirst);
        yield { type: "failed", failure: "gm_unavailable", usage: null };
        return;
      }
    }
    yield { type: "done", usage: USAGE, truncated: false };
  }

  /** "invalid"가 든 키만 틀린 키로 본다. 키 오류의 화면을 볼 수 있게 한다 */
  verifyKey(apiKey: string): Promise<"valid" | "invalid" | "unavailable"> {
    return Promise.resolve(apiKey.includes("invalid") ? "invalid" : "valid");
  }
}
