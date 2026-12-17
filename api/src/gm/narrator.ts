import type { PlayerVisibleState } from "@aidlc-dungeon/shared";
import { Inject, Injectable } from "@nestjs/common";

import { APP_CONFIG } from "../config/config.module.js";
import type { AppConfig } from "../config/config.js";
import type { ContentBundle } from "../content/bundle.js";
import {
  LLM_CLIENT,
  type CallOptions,
  type LlmClient,
  type NarrationChunk,
} from "../llm/llm-client.js";
import {
  buildNarratorRequest,
  buildOpeningRequest,
  type NarratorContext,
} from "./context/narrator-request.js";

/** 서술자 (A5b). 플레이어에게 가는 글은 여기서만 나온다 (A-NAR-1). */
@Injectable()
export class Narrator {
  constructor(
    @Inject(LLM_CLIENT) private readonly llm: LlmClient,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  narrateTurn(ctx: NarratorContext, options: CallOptions): AsyncIterable<NarrationChunk> {
    return this.llm.narrate(buildNarratorRequest(ctx, this.config.history), options);
  }

  narrateOpening(
    bundle: ContentBundle,
    revealedSceneIds: readonly string[],
    visible: PlayerVisibleState,
    options: CallOptions,
  ): AsyncIterable<NarrationChunk> {
    return this.llm.narrate(buildOpeningRequest(bundle, revealedSceneIds, visible), options);
  }
}
