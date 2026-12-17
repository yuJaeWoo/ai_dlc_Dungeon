import { describe, expect, it } from "vitest";

import { buildBundle, contentVersionId, SRD_ATTRIBUTION } from "../../src/content/bundle.js";
import { parseRulesFile } from "../../src/content/rules-file.js";
import { parseScenarioFile, type ScenarioFile } from "../../src/content/scenario-file.js";
import { loadBundle, loadSource, mutated } from "../helpers/content.js";

const source = loadSource();
const scenario = source.scenario as ScenarioFile;
type Rules = {
  classes: { id: string; description?: string; hitDie: number }[];
  skills: { ability: string }[];
};

function problemsOf(change: (draft: ScenarioFile) => void): string[] {
  const result = parseScenarioFile(mutated(scenario, change));
  return result.ok ? [] : result.problems;
}

describe("저장소의 콘텐츠", () => {
  it("A-CONTENT-1, A-CONTENT-2: 룰 문서, 룰 데이터, 시나리오가 검사를 통과한다", () => {
    const bundle = loadBundle();
    expect(bundle.rules.classes.map((cls) => cls.id)).toEqual([
      "fighter",
      "rogue",
      "wizard",
      "cleric",
    ]);
    expect(bundle.rules.backgrounds).toHaveLength(4);
    expect(bundle.rules.spells).toHaveLength(108);
    expect(bundle.scenario.npcs.map((npc) => npc.id)).toEqual(["wolf", "herbalist", "miller"]);
    expect(bundle.scenario.endings).toEqual(["rescued", "failed"]);
    expect(bundle.scenario.milestones).toEqual(["past_the_wolf", "found_herbalist"]);
  });

  it("A-CONTENT-2: 화면용 선택지에 설명과 특성이 붙는다", () => {
    const { options } = loadBundle();
    expect(options.abilities).toHaveLength(6);
    expect(options.skills).toHaveLength(18);
    for (const cls of options.classes) {
      expect(cls.description).not.toBe("");
      expect(cls.features.length).toBeGreaterThan(0);
    }
    for (const spell of options.spells) expect(spell.description).not.toBe("");
    for (const background of options.backgrounds) expect(background.abilityOptions).toHaveLength(3);
  });

  it("A-CONTENT-2: 마법사와 성직자는 시작할 때와 레벨이 오를 때 고를 주문이 충분하다", () => {
    const { rules } = loadBundle();
    for (const classId of ["wizard", "cleric"]) {
      const own = rules.spells.filter((spell) => spell.classIds.includes(classId));
      expect(own.filter((spell) => spell.level === 0).length).toBeGreaterThanOrEqual(3);
      expect(own.filter((spell) => spell.level === 1).length).toBeGreaterThanOrEqual(6);
      expect(own.filter((spell) => spell.level === 2).length).toBeGreaterThanOrEqual(1);
    }
  });

  it("A-CONTENT-8: 룰 문서의 맨 앞에 출처 표기가 있다", () => {
    expect(source.ruleText.slice(0, 1000)).toContain(SRD_ATTRIBUTION);
    const without = buildBundle({
      ...source,
      ruleText: source.ruleText.replace("System Reference", "X"),
    });
    expect(without.ok).toBe(false);
  });
});

describe("룰 데이터의 검사", () => {
  it("A-CONTENT-2: 엔진의 검사를 통과하지 못하면 거절한다", () => {
    const bad = mutated(source.rulesData as Rules, (draft) => {
      draft.classes[0]!.hitDie = 7;
    });
    expect(parseRulesFile(bad).ok).toBe(false);
  });

  it("A-CONTENT-2: 화면용 설명이 빠지면 거절한다", () => {
    const bad = mutated(source.rulesData as Rules, (draft) => {
      delete draft.classes[0]!.description;
    });
    expect(parseRulesFile(bad).ok).toBe(false);
  });

  it("A-CONTENT-2: 기술의 능력치가 엔진과 다르면 거절한다", () => {
    const bad = mutated(source.rulesData as Rules, (draft) => {
      draft.skills[0]!.ability = "cha";
    });
    expect(parseRulesFile(bad).ok).toBe(false);
  });
});

describe("시나리오의 형식 검사", () => {
  it("A-CONTENT-3: 시작 장면은 정확히 하나여야 한다", () => {
    expect(problemsOf((d) => (d.scenes[1]!.revealWhen = { kind: "start" })).join()).toContain(
      "정확히 하나",
    );
    expect(
      problemsOf(
        (d) => (d.scenes[0]!.revealWhen = { kind: "location", locationId: "mill_loft" }),
      ).join(),
    ).toContain("정확히 하나");
  });

  it("A-CONTENT-3: 시작 장소는 시작 장면에 있어야 한다", () => {
    expect(problemsOf((d) => (d.startLocationId = "mill_loft")).join()).toContain("시작 장소");
  });

  it("A-CONTENT-3: 조건과 이어진 장소는 선언된 것을 가리켜야 한다", () => {
    expect(
      problemsOf(
        (d) => (d.scenes[1]!.revealWhen = { kind: "location", locationId: "nowhere" }),
      ).join(),
    ).toContain("선언되지 않은 장소");
    expect(
      problemsOf(
        (d) => (d.scenes[3]!.revealWhen = { kind: "flag", key: "nothing", equals: true }),
      ).join(),
    ).toContain("선언되지 않은 표지");
    expect(
      problemsOf(
        (d) => (d.scenes[3]!.revealWhen = { kind: "flag", key: "herbalist_found", equals: "yes" }),
      ).join(),
    ).toContain("가질 수 없는 값");
    expect(problemsOf((d) => d.scenes[0]!.connectedLocationIds.push("nowhere")).join()).toContain(
      "선언되지 않은 장소",
    );
  });

  it("A-CONTENT-3: 닿을 수 없는 장면이 있으면 거절한다", () => {
    // 다락으로 이어진 길을 끊으면 다락 장면에 닿을 수 없다
    const problems = problemsOf((d) => {
      d.scenes[0]!.connectedLocationIds = ["mill_cellar"];
    });
    expect(problems.join()).toContain("scenes.loft: 닿을 수 없는 장면");
  });

  it("A-CONTENT-3: 쓰러졌을 때의 처리와 결말이 있어야 한다", () => {
    expect(problemsOf((d) => (d.onCharacterDown = "  ")).join()).toContain("onCharacterDown");
    expect(problemsOf((d) => (d.endings = [])).join()).toContain("endings");
  });

  it("A-CONTENT-3: 전투 수치가 있는 NPC는 전투 지침이 있어야 한다", () => {
    expect(problemsOf((d) => (d.scenes[0]!.npcs[0]!.combatNotes = null)).join()).toContain(
      "전투 지침",
    );
  });

  it("A-CONTENT-3: 만들어 낸 선언이 엔진의 검사를 통과해야 한다", () => {
    expect(problemsOf((d) => (d.scenes[0]!.flags[0]!.initial = "ajar"))).not.toHaveLength(0);
    expect(
      problemsOf((d) => d.scenes[1]!.locations.push({ id: "mill_yard", name: "또 마당" })),
    ).not.toHaveLength(0);
  });

  it("A-CONTENT-3: 모르는 필드가 있으면 거절한다", () => {
    const result = parseScenarioFile({ ...scenario, extra: 1 });
    expect(result.ok).toBe(false);
  });
});

describe("콘텐츠 묶음의 식별자", () => {
  it("A-CONTENT-4: 같은 내용이면 키의 순서가 달라도 식별자가 같다", () => {
    const reordered = Object.fromEntries(Object.entries(scenario).reverse());
    expect(contentVersionId({ ...source, scenario: reordered })).toBe(contentVersionId(source));
  });

  it("A-CONTENT-4: 내용이 한 글자라도 다르면 식별자가 다르다", () => {
    const base = contentVersionId(source);
    expect(contentVersionId({ ...source, ruleText: `${source.ruleText} ` })).not.toBe(base);
    expect(
      contentVersionId({ ...source, scenario: mutated(scenario, (d) => (d.title += "!")) }),
    ).not.toBe(base);
    expect(
      contentVersionId({
        ...source,
        rulesData: mutated(source.rulesData as Rules, (d) => (d.classes[0]!.hitDie = 12)),
      }),
    ).not.toBe(base);
  });
});
