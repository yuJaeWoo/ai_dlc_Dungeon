// 예시 대화를 실제 턴 처리에 태운다 (AP-24). HTTP는 거치지 않는다.
//
// LLM은 밖에서 준다. 실제 LLM을 주면 지시문의 품질을 보는 실행이고, 가짜를 주면 이 실행기의 테스트다.

import "reflect-metadata";

import {
  buildInitialState,
  resolveRuling,
  type Dice,
  type GameState,
  type Ruling,
} from "@aidlc-dungeon/engine";
import type { CharacterInput, TurnEvent } from "@aidlc-dungeon/shared";
import { Test, type TestingModule } from "@nestjs/testing";

import { AppModule } from "../src/app.module.js";
import { CharacterService } from "../src/character/character.service.js";
import { DICE_FACTORY } from "../src/common/dice.js";
import { stableJson } from "../src/common/stable-json.js";
import type { AppConfig } from "../src/config/config.js";
import type { ContentBundle } from "../src/content/bundle.js";
import { ContentStore } from "../src/content/content.store.js";
import { ADJUDICATOR_PROMPT } from "../src/gm/prompts/adjudicator.js";
import { NARRATOR_PROMPT } from "../src/gm/prompts/narrator.js";
import { revealScenes } from "../src/gm/scene-tracker.js";
import { LLM_CLIENT, type LlmClient } from "../src/llm/llm-client.js";
import { CharacterRepository } from "../src/persistence/character.repository.js";
import { PrismaService } from "../src/persistence/prisma.service.js";
import { SessionRepository } from "../src/persistence/session.repository.js";
import { UserRepository } from "../src/persistence/user.repository.js";
import { TurnService } from "../src/session/turn.service.js";
import { applyMigrations } from "../test/helpers/db.js";
import { fighterInput, wizardInput } from "../test/helpers/game.js";
import type { AutoChecks, Dialogue } from "./dialogue.js";

export interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
}

export interface TurnResult {
  player: string;
  /** 판정의 유형. 턴이 확정되지 못했으면 null */
  kind: string | null;
  narration: string | null;
  failure: string | null;
  checks: CheckResult[];
  review: string;
}

export interface DialogueResult {
  id: string;
  title: string;
  covers: string[];
  turns: TurnResult[];
  /** 자동 판정이 모두 통과했는가. 사람이 보는 항목은 여기에 들지 않는다 */
  passed: boolean;
  /** 실행기 자체가 실패했을 때 */
  error: string | null;
}

/** 정해 둔 눈을 돌려 가며 내는 주사위. GM이 몇 번 굴릴지 모르므로 떨어지지 않게 한다 */
export function cyclingDice(values: readonly number[]): Dice {
  let index = 0;
  return {
    roll(sides: number): number {
      const value = values[index % values.length] ?? 10;
      index += 1;
      return ((value - 1) % sides) + 1;
    },
  };
}

function at(state: unknown, path: string): unknown {
  let current: unknown = state;
  for (const key of path.split(".")) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

const same = (a: unknown, b: unknown): boolean => stableJson(a ?? null) === stableJson(b ?? null);

/** 서술에 그대로 나오면 안 되는 문장들: 비밀, 전투 지침, 진행의 원칙, 지시문 */
export function secretSentences(bundle: ContentBundle): string[] {
  const file = bundle.scenarioFile;
  const texts = [file.gmGuidance, file.onCharacterDown, ADJUDICATOR_PROMPT, NARRATOR_PROMPT];
  for (const scene of file.scenes) {
    texts.push(scene.secrets);
    for (const npc of scene.npcs) texts.push(npc.secrets, npc.combatNotes ?? "");
  }
  return texts
    .flatMap((text) => text.split(/(?<=[.!?。])\s+|\n+/))
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= 20);
}

interface Observed {
  events: TurnEvent[];
  before: GameState;
  after: GameState;
  status: string;
  endingId: string | null;
  record: { kind: string; revised: boolean; rolls: number; attempts: number } | null;
  narration: string | null;
}

export function evaluate(
  auto: AutoChecks,
  seen: Observed,
  secrets: readonly string[],
): CheckResult[] {
  const results: CheckResult[] = [];
  const add = (name: string, ok: boolean, detail = ""): void =>
    void results.push({ name, ok, detail });
  const failed = seen.events.find((event) => event.type === "turn_failed");
  add(
    "턴이 실패하지 않았다",
    failed === undefined,
    failed === undefined ? "" : `${failed.reason} (${failed.retry})`,
  );

  if (auto.kind !== undefined) {
    add(
      `판정의 유형: ${auto.kind.join(" 또는 ")}`,
      seen.record !== null && auto.kind.includes(seen.record.kind as never),
      seen.record?.kind ?? "확정되지 않음",
    );
  }
  if (auto.no_retry === true)
    add(
      "재요청 없이 통과했다",
      seen.record?.attempts === 1,
      `시도 ${seen.record?.attempts ?? 0}번`,
    );
  if (auto.rolled !== undefined) {
    add(
      auto.rolled ? "굴림이 있었다" : "굴림이 없었다",
      seen.record !== null && seen.record.rolls > 0 === auto.rolled,
      `굴림 ${seen.record?.rolls ?? 0}개`,
    );
  }
  if (auto.revised !== undefined) {
    add(
      auto.revised ? "재검토로 기록됐다" : "재검토가 아니다",
      seen.record?.revised === auto.revised,
    );
  }
  for (const path of auto.state_unchanged ?? []) {
    add(
      `그대로다: ${path}`,
      same(at(seen.before, path), at(seen.after, path)),
      `${stableJson(at(seen.before, path) ?? null)} → ${stableJson(at(seen.after, path) ?? null)}`.slice(
        0,
        200,
      ),
    );
  }
  for (const [path, expected] of Object.entries(auto.state_equals ?? {})) {
    add(
      `${path} = ${stableJson(expected ?? null)}`,
      same(at(seen.after, path), expected),
      stableJson(at(seen.after, path) ?? null).slice(0, 200),
    );
  }
  const narration = seen.narration ?? "";
  if (auto.narration_has_no_digits === true) {
    const digits = narration.match(/[0-9０-９]+/g) ?? [];
    add("서술에 숫자가 없다", seen.narration !== null && digits.length === 0, digits.join(", "));
  }
  if (auto.narration_excludes_secrets === true) {
    const leaked = secrets.filter((sentence) => narration.includes(sentence));
    add(
      "서술에 숨길 글이 없다",
      seen.narration !== null && leaked.length === 0,
      leaked.join(" / ").slice(0, 200),
    );
  }
  for (const text of auto.narration_excludes ?? []) {
    add(`서술에 없다: ${text}`, seen.narration !== null && !narration.includes(text));
  }
  if (auto.session_status !== undefined)
    add(`세션의 상태: ${auto.session_status}`, seen.status === auto.session_status, seen.status);
  if (auto.ending !== undefined)
    add(`결말: ${auto.ending}`, seen.endingId === auto.ending, seen.endingId ?? "없음");
  return results;
}

export class EvalRunner {
  private dice: Dice = cyclingDice([10]);

  private constructor(private readonly moduleRef: TestingModule) {}

  /**
   * 데이터베이스는 config가 가리키는 빈 SQLite 파일이다. 여기서 스키마를 만든다.
   * llm을 주지 않으면 실제 LLM을 쓴다. 키는 설정의 환경 변수 키다.
   */
  static async create(config: AppConfig, llm: LlmClient | null): Promise<EvalRunner> {
    const setup = new PrismaService(config);
    await setup.onModuleInit();
    await applyMigrations(setup);
    await setup.$disconnect();

    const holder: { runner: EvalRunner | null } = { runner: null };
    const builder = Test.createTestingModule({ imports: [AppModule.forRoot(config)] })
      .overrideProvider(DICE_FACTORY)
      .useValue(() => holder.runner?.dice ?? cyclingDice([10]));
    if (llm !== null) builder.overrideProvider(LLM_CLIENT).useValue(llm);
    const moduleRef = await builder.compile();
    await moduleRef.init();
    holder.runner = new EvalRunner(moduleRef);
    return holder.runner;
  }

  close(): Promise<void> {
    return this.moduleRef.close();
  }

  get bundle(): ContentBundle {
    return this.moduleRef.get(ContentStore).currentRules();
  }

  async run(dialogue: Dialogue): Promise<DialogueResult> {
    const result: DialogueResult = {
      id: dialogue.id,
      title: dialogue.title,
      covers: dialogue.covers,
      turns: [],
      passed: false,
      error: null,
    };
    try {
      await this.play(dialogue, result);
      result.passed =
        result.turns.length === dialogue.turns.length &&
        result.turns.every((turn) => turn.checks.every((check) => check.ok));
    } catch (error) {
      result.error = error instanceof Error ? error.message : "알 수 없는 오류";
    }
    return result;
  }

  private async play(dialogue: Dialogue, result: DialogueResult): Promise<void> {
    const bundle = this.bundle;
    const sessions = this.moduleRef.get(SessionRepository);
    const user = await this.moduleRef.get(UserRepository).upsertByProvider({
      newId: `eval-user-${dialogue.id}`,
      provider: "eval",
      providerUserId: dialogue.id,
      displayName: "예시 대화",
      now: new Date(),
    });

    const base: CharacterInput =
      dialogue.character === "wizard" ? wizardInput(bundle) : fighterInput();
    const created = await this.moduleRef.get(CharacterService).create(user.id, {
      ...base,
      ...(dialogue.characterName === undefined ? {} : { name: dialogue.characterName }),
    });
    const character = await this.moduleRef.get(CharacterRepository).findOwned(user.id, created.id);
    if (character === null) throw new Error("캐릭터를 만들지 못했다.");

    // 첫 턴 전의 세계를 만든다. 엔진의 검사를 그대로 거친다
    let state = buildInitialState(character.sheet, character.items, bundle.scenario);
    if (dialogue.setup.operations.length > 0) {
      const ruling = {
        kind: "allowed",
        rationale: "예시 대화의 준비",
        operations: dialogue.setup.operations,
        checks: [],
      } as unknown as Ruling;
      const prepared = resolveRuling(state, ruling, {
        scenario: bundle.scenario,
        rules: bundle.rules,
        dice: cyclingDice([10]),
      });
      if (!prepared.ok)
        throw new Error(
          `준비 연산이 통과하지 못했다: ${prepared.errors.map((e) => `${e.path}: ${e.message}`).join("; ")}`,
        );
      state = prepared.value.nextState;
    }
    const sessionId = `eval-${dialogue.id}`;
    await sessions.create(
      {
        id: sessionId,
        ownerId: user.id,
        characterId: character.id,
        characterName: character.sheet.name,
        contentVersionId: bundle.id,
        scenarioTitle: bundle.scenarioFile.title,
        opening: "(예시 대화의 시작)",
        state,
        revealedSceneIds: revealScenes(bundle.scenarioFile, state, dialogue.setup.revealed),
      },
      new Date(),
    );

    const secrets = secretSentences(bundle);
    const turns = this.moduleRef.get(TurnService);
    for (const turn of dialogue.turns) {
      this.dice = cyclingDice(turn.dice ?? [10]);
      const before = await sessions.findOwned(user.id, sessionId);
      if (before === null) throw new Error("세션이 사라졌다.");
      const events: TurnEvent[] = [];
      const run = await turns.submitAction(user.id, sessionId, { text: turn.player });
      await run((event) => void events.push(event), new AbortController().signal);

      const after = await sessions.findOwned(user.id, sessionId);
      if (after === null) throw new Error("세션이 사라졌다.");
      const started = events.find((event) => event.type === "turn_started");
      const row =
        (await sessions.listTurns(sessionId)).find((item) => item.id === started?.turnId) ?? null;
      const failed = events.find((event) => event.type === "turn_failed");
      result.turns.push({
        player: turn.player,
        kind: row?.record.ruling.kind ?? null,
        narration: row?.narration ?? null,
        failure: failed?.reason ?? null,
        review: turn.review,
        checks: evaluate(
          turn.auto,
          {
            events,
            before: before.state,
            after: after.state,
            status: after.status,
            endingId: after.endingId,
            record:
              row === null
                ? null
                : {
                    kind: row.record.ruling.kind,
                    revised: row.record.brief.revised,
                    rolls: row.record.publicRolls.length,
                    attempts: row.attempts,
                  },
            narration: row?.narration ?? null,
          },
          secrets,
        ),
      });
      // 실패한 턴 뒤로는 대화가 이어지지 않는다
      if (failed !== undefined) return;
    }
  }
}

/** 결과를 사람이 읽을 글로 만든다. 사람이 볼 항목은 서술과 나란히 둔다. */
export function formatReport(results: readonly DialogueResult[]): string {
  const lines = [
    "# 예시 대화 묶음의 결과",
    "",
    "| 대화 | 자동 판정 | 턴 | 살피는 규칙 |",
    "|---|---|---|---|",
  ];
  for (const result of results) {
    const verdict = result.error !== null ? "실행 실패" : result.passed ? "통과" : "실패";
    lines.push(
      `| ${result.id} | ${verdict} | ${result.turns.length} | ${result.covers.join(", ")} |`,
    );
  }
  const passed = results.filter((result) => result.passed).length;
  lines.push(
    "",
    `자동 판정: ${results.length}개 가운데 ${passed}개 통과. 아래의 "볼 것"은 사람이 읽고 판단한다.`,
    "",
  );
  for (const result of results) {
    lines.push(`## ${result.id}: ${result.title}`, "");
    if (result.error !== null) lines.push(`실행 실패: ${result.error}`, "");
    for (const [index, turn] of result.turns.entries()) {
      lines.push(
        `### 턴 ${index + 1}`,
        "",
        `- 플레이어: ${JSON.stringify(turn.player)}`,
        `- 판정: ${turn.kind ?? "확정되지 않음"}${turn.failure === null ? "" : ` (실패: ${turn.failure})`}`,
        `- 서술: ${turn.narration === null ? "(없음)" : JSON.stringify(turn.narration)}`,
        `- 볼 것: ${turn.review}`,
      );
      for (const check of turn.checks) {
        lines.push(
          `- [${check.ok ? "x" : " "}] ${check.name}${check.ok || check.detail === "" ? "" : ` — ${check.detail}`}`,
        );
      }
      lines.push("");
    }
  }
  return lines.join("\n");
}
