import { Inject, Injectable } from "@nestjs/common";

import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import {
  LLM_CLIENT,
  type CallOptions,
  type LlmClient,
  type LlmFailureKind,
  type LlmUsage,
} from "../llm/llm-client.js";
import { buildAdjudicatorRequest, type AdjudicatorContext } from "./context/adjudicator-request.js";
import {
  ADJUDICATOR_OUTPUT_JSON_SCHEMA,
  parseAdjudicatorOutput,
  type AdjudicatorOutput,
} from "./schema/adjudicator-output.js";

export type Adjudication =
  | { kind: "output"; output: AdjudicatorOutput; usage: LlmUsage }
  /** 출력이 정해진 모양이 아니다. 통과하지 못한 판정으로 다룬다 (A-TURN-5) */
  | { kind: "rejected"; raw: unknown; problems: string[]; usage: LlmUsage | null }
  | { kind: "failed"; failure: Exclude<LlmFailureKind, "malformed">; usage: LlmUsage | null };

/** 판정자 (A5a). LLM을 부르고 출력의 모양을 검사한다. 엔진은 부르지 않는다. */
@Injectable()
export class Adjudicator {
  constructor(
    @Inject(LLM_CLIENT) private readonly llm: LlmClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async adjudicate(ctx: AdjudicatorContext, options: CallOptions): Promise<Adjudication> {
    const request = buildAdjudicatorRequest(ctx, this.config.history);
    const result = await this.llm.adjudicate(
      { ...request, outputSchema: ADJUDICATOR_OUTPUT_JSON_SCHEMA },
      options,
    );
    if (!result.ok) {
      if (result.failure === "malformed") {
        return {
          kind: "rejected",
          raw: null,
          problems: ["출력이 잘렸거나 JSON이 아니다. 판정 전체를 정해진 모양으로 다시 낸다."],
          usage: result.usage,
        };
      }
      return { kind: "failed", failure: result.failure, usage: result.usage };
    }
    const parsed = parseAdjudicatorOutput(result.value);
    if (!parsed.ok) {
      return {
        kind: "rejected",
        raw: result.value,
        problems: parsed.problems,
        usage: result.usage,
      };
    }
    return { kind: "output", output: parsed.output, usage: result.usage };
  }
}
