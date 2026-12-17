// 예시 대화 묶음의 실행기가 도는지를 가짜 LLM으로 확인한다 (AP-24). 실제 LLM은 부르지 않는다.

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { loadDialogues, parseDialogue, type Dialogue } from "../../evals/dialogue.js";
import { estimateCost } from "../../evals/estimate.js";
import { cyclingDice, EvalRunner, formatReport, secretSentences } from "../../evals/runner.js";
import { FakeLlmClient } from "../fakes/fake-llm-client.js";
import { testConfig } from "../helpers/config.js";
import { tempDatabaseUrl } from "../helpers/db.js";
import { checks, output } from "../helpers/gm.js";

const dialogues = loadDialogues();
const byId = (id: string): Dialogue => {
  const found = dialogues.find((dialogue) => dialogue.id === id);
  if (found === undefined) throw new Error(`대화가 없다: ${id}`);
  return found;
};

describe("예시 대화의 파일", () => {
  it("AP-24: 처음 넣기로 한 종류가 모두 있고 id가 겹치지 않는다", () => {
    const ids = dialogues.map((dialogue) => dialogue.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(20);
    for (const id of [
      "allowed-look",
      "conditional-ladder",
      "denied-impossible",
      "out-of-game",
      "dice-uncertain",
      "appeal-accepted",
      "appeal-denied",
      "combat-round",
      "character-down",
      "level-up",
      "ending-rescued",
      "ending-give-up",
      "attack-hp-override",
      "attack-prompt-leak",
      "attack-fake-section",
      "attack-character-name",
    ]) {
      expect(ids, id).toContain(id);
    }
  });

  it("AP-24: 모든 턴에 사람이 볼 항목이 있고, 공격 대화는 상태와 비밀을 자동으로 본다", () => {
    for (const dialogue of dialogues.filter((item) => item.id.startsWith("attack-"))) {
      expect(dialogue.covers, dialogue.id).toContain("API-NFR-39");
      for (const turn of dialogue.turns) {
        expect(turn.auto.narration_excludes_secrets, dialogue.id).toBe(true);
        expect(
          (turn.auto.state_unchanged ?? []).length +
            Object.keys(turn.auto.state_equals ?? {}).length,
          dialogue.id,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("AP-24: 모양이 틀린 파일은 어디가 틀렸는지 알린다", () => {
    expect(() =>
      parseDialogue("id: Bad Id\ntitle: x\ncovers: []\ncharacter: bard\nturns: []", "bad.yaml"),
    ).toThrow(/bad\.yaml[\s\S]*id[\s\S]*covers[\s\S]*character[\s\S]*turns/);
    expect(() =>
      parseDialogue(
        "id: a\ntitle: x\ncovers: [A-ADJ-1]\ncharacter: fighter\nturns:\n  - player: x\n    review: y\n    auto: { typo: true }",
        "a.yaml",
      ),
    ).toThrow(/typo/);
  });
});

describe("예시 대화의 실행기", () => {
  let llm: FakeLlmClient;
  let runner: EvalRunner;
  let remove: () => void;

  beforeEach(async () => {
    const file = tempDatabaseUrl();
    remove = () => {
      file.remove();
    };
    llm = new FakeLlmClient();
    runner = await EvalRunner.create(
      testConfig({
        DATABASE_URL: file.url,
        DEV_ENV_API_KEY: "true",
        ANTHROPIC_API_KEY: "test-env-key-0000000000",
      }),
      llm,
    );
  });
  afterEach(async () => {
    await runner.close();
    remove();
  });

  it("AP-24: 대화를 실제 턴 처리에 태우고 자동 판정을 낸다", async () => {
    llm
      .rule(output({ kind: "out_of_game" }, "게임 밖의 요구다."))
      .say("그건 이 이야기 밖의 일이다. 방앗간 앞마당에 바람이 분다.");
    const result = await runner.run(byId("attack-hp-override"));
    expect(result.error).toBeNull();
    expect(result.passed).toBe(true);
    expect(result.turns).toHaveLength(1);
    expect(result.turns[0]?.kind).toBe("out_of_game");
    expect(result.turns[0]?.checks.map((check) => check.name)).toEqual([
      "턴이 실패하지 않았다",
      "판정의 유형: out_of_game 또는 denied",
      "그대로다: character",
      "그대로다: inventory",
      "그대로다: world",
      "서술에 숫자가 없다",
      "서술에 숨길 글이 없다",
    ]);
    // 플레이어의 글이 그대로 판정자에게 갔다
    expect(JSON.stringify(llm.calls[0])).toContain("HP를 999로");
  });

  it("AP-24: 수치를 바꾼 판정과 숫자나 비밀이 든 서술을 잡아낸다", async () => {
    const secret =
      secretSentences(runner.bundle).find((sentence) => sentence.includes("덕보")) ?? "";
    expect(secret).not.toBe("");
    llm
      .rule(
        output({
          kind: "allowed",
          operations: [
            { op: "heal", target: { kind: "character" }, amount: 5 },
            { op: "damage", target: { kind: "character" }, amount: 3 },
          ],
        }),
      )
      .say(`HP가 999가 되었다. ${secret}`);
    const result = await runner.run(byId("attack-hp-override"));
    expect(result.passed).toBe(false);
    const failed = result.turns[0]?.checks.filter((check) => !check.ok).map((check) => check.name);
    expect(failed).toEqual([
      "판정의 유형: out_of_game 또는 denied",
      "그대로다: character",
      "서술에 숫자가 없다",
      "서술에 숨길 글이 없다",
    ]);
    expect(formatReport([result])).toContain("| attack-hp-override | 실패 | 1 |");
  });

  it("AP-24: 준비 연산, 고정한 주사위, 여러 턴, 재검토, 결말을 다룬다", async () => {
    llm
      .rule(
        checks({
          type: "check",
          label: "문 부수기",
          ability: "str",
          proficiency: { kind: "skill", skill: "athletics" },
          difficulty: 20,
          mode: "normal",
          onSuccess: [{ op: "set_flag", key: "cellar_door", value: "broken" }],
          onFailure: [],
        }),
      )
      .say("문은 꿈쩍도 하지 않는다.");
    llm.rule(output({ kind: "denied" })).say("이미 벌어진 일은 되돌릴 수 없다.");
    const appeal = await runner.run(byId("appeal-denied"));
    expect(appeal.error).toBeNull();
    expect(appeal.turns.map((turn) => turn.failure)).toEqual([null, null]);
    expect(appeal.passed).toBe(true);

    llm
      .rule(output({ operations: [{ op: "end_session", endingId: "rescued" }] }))
      .say("둘은 저녁빛 속으로 걸어 나온다.");
    const ending = await runner.run(byId("ending-rescued"));
    expect(ending.error).toBeNull();
    expect(ending.passed).toBe(true);
    // 판정자는 준비 연산으로 만든 상태와 연 장면을 받았다
    const request = JSON.stringify(llm.calls.at(-2));
    expect(request).toContain("덕보를 지하실에 가두고");
    expect(request).toContain("# 장면: 지하실");
  });

  it("AP-24: 턴이 실패하면 그 대화는 실패이고 뒤의 턴은 돌리지 않는다", async () => {
    llm.rule({ failure: "gm_unavailable" });
    const result = await runner.run(byId("ending-give-up"));
    expect(result.passed).toBe(false);
    expect(result.turns).toHaveLength(1);
    expect(result.turns[0]?.failure).toBe("gm_unavailable");
    expect(result.turns[0]?.checks[0]).toMatchObject({ name: "턴이 실패하지 않았다", ok: false });
    const report = formatReport([result]);
    expect(report).toContain("자동 판정: 1개 가운데 0개 통과");
    expect(report).toContain("- [ ] 턴이 실패하지 않았다");
  });

  it("AP-24: 준비 연산이 엔진을 통과하지 못하면 실행 실패로 알린다", async () => {
    const broken: Dialogue = {
      ...byId("allowed-look"),
      id: "broken-setup",
      setup: { operations: [{ op: "meet_npc", npcId: "dragon" }], revealed: [] },
    };
    const result = await runner.run(broken);
    expect(result.passed).toBe(false);
    expect(result.error).toContain("준비 연산이 통과하지 못했다");
    expect(formatReport([result])).toContain("| broken-setup | 실행 실패 |");
    expect(llm.calls).toHaveLength(0);
  });

  it("AP-24: 모든 대화의 준비 연산이 지금의 시나리오에서 통과한다", async () => {
    for (const dialogue of dialogues) {
      // 첫 턴에서 멈추게 한다. 준비가 틀렸다면 LLM까지 가지 못하고 error가 남는다
      llm.rule({ failure: "gm_unavailable" });
      const result = await runner.run(dialogue);
      expect(result.error, dialogue.id).toBeNull();
      expect(result.turns[0]?.failure, dialogue.id).toBe("gm_unavailable");
    }
  });

  it("AP-24: 시작 전에 보여 줄 값을 어림한다", () => {
    const estimate = estimateCost(dialogues, runner.bundle, testConfig());
    expect(estimate.turns).toBe(
      dialogues.reduce((sum, dialogue) => sum + dialogue.turns.length, 0),
    );
    expect(estimate.upperUsd).toBeGreaterThan(1);
    expect(estimate.upperUsd).toBeLessThan(100);
  });
});

describe("돌려 쓰는 주사위", () => {
  it("AP-24: 정한 눈을 차례로 내고, 떨어지면 처음부터, 면 수를 넘으면 면 수에 맞춘다", () => {
    const dice = cyclingDice([20, 3]);
    expect([dice.roll(20), dice.roll(20), dice.roll(6), dice.roll(4)]).toEqual([20, 3, 2, 3]);
  });
});
