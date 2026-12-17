// 캐릭터 (A2, A-CHR, A-SPELL). 검증과 계산은 엔진이 한다.

import {
  buildInitialState,
  chooseSpells,
  derivedStats,
  deriveCharacter,
  validateCharacterInput,
} from "@aidlc-dungeon/engine";
import type { CharacterDetail, CharacterOptions, CharacterSummary } from "@aidlc-dungeon/shared";
import { Inject, Injectable } from "@nestjs/common";

import { ApiException } from "../common/api-exception.js";
import { CLOCK, type Clock } from "../common/clock.js";
import { ID_GENERATOR, type IdGenerator } from "../common/ids.js";
import { singleLine } from "../common/text.js";
import { ContentStore } from "../content/content.store.js";
import { CharacterRepository } from "../persistence/character.repository.js";
import type { CharacterRecord } from "../persistence/records.js";
import { SessionRepository } from "../persistence/session.repository.js";
import { spellOffer } from "../session/session.service.js";

/** 사용자 한 명의 캐릭터 수 (A-CHR-4) */
export const MAX_CHARACTERS = 10;

@Injectable()
export class CharacterService {
  constructor(
    @Inject(CharacterRepository) private readonly characters: CharacterRepository,
    @Inject(SessionRepository) private readonly sessions: SessionRepository,
    @Inject(ContentStore) private readonly content: ContentStore,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
  ) {}

  options(): CharacterOptions {
    return this.content.currentRules().options;
  }

  async list(userId: string): Promise<CharacterSummary[]> {
    const [rows, active] = await Promise.all([
      this.characters.listByOwner(userId),
      this.sessions.activeByCharacter(userId),
    ]);
    return rows.map((row) => ({ ...row, activeSessionId: active.get(row.id) ?? null }));
  }

  async detail(userId: string, characterId: string): Promise<CharacterDetail> {
    const character = await this.characters.findOwned(userId, characterId);
    if (character === null) throw new ApiException("not_found");
    const active = await this.sessions.activeByCharacter(userId);
    return this.toDetail(character, active.get(character.id) ?? null);
  }

  private toDetail(character: CharacterRecord, activeSessionId: string | null): CharacterDetail {
    const bundle = this.content.currentRules();
    // 방어도는 착용한 것으로 정해진다. 모험을 시작할 때와 같은 방법으로 소지품을 펼쳐 계산한다
    const state = buildInitialState(character.sheet, character.items, bundle.scenario);
    const derived = derivedStats(state.character, state.inventory);
    return {
      id: character.id,
      sheet: character.sheet,
      derived: {
        abilityModifiers: derived.abilityModifiers,
        armorClass: derived.armorClass,
        spellSaveDc: derived.spellSaveDc,
      },
      items: character.items,
      activeSessionId,
      adventuresCompleted: character.adventuresCompleted,
      // 모험 중이면 고르기는 그 세션에서만 받는다 (A-SPELL-6)
      spellChoice: activeSessionId === null ? spellOffer(state, bundle) : null,
    };
  }

  /** 캐릭터를 만든다. LLM을 부르지 않는다 (A-CHR-7). */
  async create(userId: string, body: unknown): Promise<CharacterDetail> {
    const rules = this.content.currentRules().rules;
    const input =
      body !== null &&
      typeof body === "object" &&
      typeof (body as { name?: unknown }).name === "string"
        ? { ...body, name: singleLine((body as { name: string }).name) }
        : body;
    const validated = validateCharacterInput(rules, input);
    if (!validated.ok) throw new ApiException("invalid_input", undefined, validated.errors);
    if ((await this.characters.countByOwner(userId)) >= MAX_CHARACTERS) {
      throw new ApiException("limit_reached", `캐릭터는 ${MAX_CHARACTERS}개까지 만들 수 있습니다.`);
    }
    const derived = deriveCharacter(rules, validated.value);
    const id = this.ids.id();
    await this.characters.create({
      id,
      ownerId: userId,
      sheet: derived.sheet,
      items: derived.startingItems,
      now: this.clock.now(),
    });
    return this.detail(userId, id);
  }

  /** 모험 밖에서 주문을 고른다 (A-SPELL-5, 6). */
  async chooseSpells(userId: string, characterId: string, body: unknown): Promise<CharacterDetail> {
    const character = await this.characters.findOwned(userId, characterId);
    if (character === null) throw new ApiException("not_found");
    if ((await this.sessions.activeByCharacter(userId)).has(character.id)) {
      throw new ApiException("character_busy", "모험 중에는 모험 화면에서 주문을 골라 주세요.");
    }
    if (character.sheet.pendingSpellPicks <= 0) throw new ApiException("no_spell_choice");
    const chosen = chooseSpells(character.sheet, body, {
      rules: this.content.currentRules().rules,
    });
    if (!chosen.ok) throw new ApiException("invalid_input", undefined, chosen.errors);
    await this.characters.updateSheet(character.id, chosen.value, this.clock.now());
    return this.detail(userId, characterId);
  }
}
