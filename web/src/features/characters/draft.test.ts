import { describe, expect, it } from "vitest";
import { options } from "@/test/fixtures";
import {
  applyFieldErrors,
  availableScores,
  canAddSpell,
  canEnter,
  emptyDraft,
  errorsOfStep,
  goTo,
  proficientSkills,
  selectBackground,
  selectClass,
  setAbility,
  setBonus,
  spellCandidates,
  stepComplete,
  stepOfField,
  toggleClassSkill,
  toggleExpertise,
  toInput,
  unmatchedErrors,
  type CharacterDraft,
} from "./draft";

const placed = (draft: CharacterDraft): CharacterDraft => ({
  ...draft,
  abilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
});

function wizard(): CharacterDraft {
  let draft = selectClass(emptyDraft(), "wizard");
  draft = selectBackground(draft, options, "sage");
  draft = placed(draft);
  draft = setBonus(setBonus(draft, "int", 2), "con", 1);
  draft = toggleClassSkill(draft, options, "insight");
  return { ...draft, spellIds: ["fire_bolt", "magic_missile", "shield"], name: " 아린 " };
}

describe("캐릭터 만들기의 초안", () => {
  it("W-CHR-2: 다음 단계는 지금 단계의 조건이 채워져야 열린다", () => {
    let draft = emptyDraft();
    expect(stepComplete(options, draft, "class")).toBe(false);
    expect(canEnter(options, draft, "background")).toBe(false);
    expect(goTo(options, draft, "background").step).toBe("class");
    draft = selectClass(draft, "fighter");
    expect(canEnter(options, draft, "background")).toBe(true);
    expect(goTo(options, draft, "background").step).toBe("background");
    expect(canEnter(options, draft, "abilities")).toBe(false);
  });

  it("W-CHR-5: 능력치는 표준 배열을 한 번씩 쓰고 상승이 +2와 +1 또는 +1 셋이어야 한다", () => {
    let draft = selectBackground(selectClass(emptyDraft(), "fighter"), options, "soldier");
    expect(stepComplete(options, draft, "abilities")).toBe(false);
    draft = setAbility(draft, "str", 15);
    expect(availableScores(options, draft, "dex")).toEqual([14, 13, 12, 10, 8]);
    expect(availableScores(options, draft, "str")).toEqual([15, 14, 13, 12, 10, 8]);
    draft = placed(draft);
    expect(stepComplete(options, draft, "abilities")).toBe(false);
    draft = setBonus(draft, "str", 2);
    expect(stepComplete(options, draft, "abilities")).toBe(false);
    draft = setBonus(draft, "dex", 1);
    expect(stepComplete(options, draft, "abilities")).toBe(true);
    draft = setBonus(setBonus(draft, "str", 1), "con", 1);
    expect(stepComplete(options, draft, "abilities")).toBe(true);
    draft = setBonus(draft, "con", 2);
    expect(stepComplete(options, draft, "abilities")).toBe(false);
    draft = setBonus(setBonus(draft, "con", 0), "dex", 2);
    expect(draft.backgroundBonus).toEqual({ str: 1, dex: 2 });
    // 배경이 허용하지 않은 능력치의 상승은 조건을 채우지 못한다
    const outside = { ...draft, backgroundBonus: { int: 2, str: 1 } as const };
    expect(stepComplete(options, outside, "abilities")).toBe(false);
    expect(
      stepComplete(options, { ...draft, abilities: { ...draft.abilities, cha: 15 } }, "abilities"),
    ).toBe(false);
  });

  it("W-CHR-5, W-CHR-9: 기술, 전문화, 주문은 정해진 수만큼만 고른다", () => {
    let draft = selectBackground(selectClass(emptyDraft(), "rogue"), options, "soldier");
    draft = toggleClassSkill(draft, options, "stealth");
    draft = toggleClassSkill(draft, options, "perception");
    draft = toggleClassSkill(draft, options, "insight");
    expect(draft.classSkills).toEqual(["stealth", "perception"]);
    expect(proficientSkills(options, draft)).toEqual(["athletics", "stealth", "perception"]);
    expect(stepComplete(options, draft, "skills_spells")).toBe(false);
    draft = toggleExpertise(draft, options, "insight");
    expect(draft.expertise).toEqual([]);
    draft = toggleExpertise(draft, options, "stealth");
    draft = toggleExpertise(draft, options, "athletics");
    expect(draft.expertise).toEqual(["stealth"]);
    expect(stepComplete(options, draft, "skills_spells")).toBe(true);
    // 숙련을 빼면 전문화도 빠진다
    draft = toggleClassSkill(draft, options, "stealth");
    expect(draft.expertise).toEqual([]);
    draft = toggleExpertise(toggleExpertise(draft, options, "athletics"), options, "athletics");
    expect(draft.expertise).toEqual([]);

    let caster = selectBackground(selectClass(emptyDraft(), "wizard"), options, "sage");
    expect(spellCandidates(options, caster).map((spell) => spell.id)).toEqual([
      "fire_bolt",
      "light",
      "magic_missile",
      "shield",
      "sleep",
    ]);
    caster = { ...caster, spellIds: ["fire_bolt", "magic_missile"] };
    expect(canAddSpell(options, caster, 0)).toBe(false);
    expect(canAddSpell(options, caster, 1)).toBe(true);
    caster = toggleClassSkill(caster, options, "insight");
    expect(stepComplete(options, caster, "skills_spells")).toBe(false);
    expect(
      stepComplete(
        options,
        { ...caster, spellIds: [...caster.spellIds, "sleep"] },
        "skills_spells",
      ),
    ).toBe(true);
    expect(
      stepComplete(
        options,
        { ...caster, spellIds: [...caster.spellIds, "sleep", "shield"] },
        "skills_spells",
      ),
    ).toBe(false);
    expect(canAddSpell(options, emptyDraft(), 0)).toBe(false);
    expect(spellCandidates(options, selectClass(emptyDraft(), "fighter"))).toEqual([]);
    expect(toggleClassSkill(emptyDraft(), options, "stealth").classSkills).toEqual([]);
    expect(toggleExpertise(emptyDraft(), options, "stealth").expertise).toEqual([]);
  });

  it("W-CHR-3: 앞 단계로 돌아가도 고른 것은 남는다", () => {
    const draft = { ...wizard(), step: "confirm" as const };
    const back = goTo(options, draft, "class");
    expect(back.step).toBe("class");
    expect(back.spellIds).toEqual(draft.spellIds);
    expect(selectClass(back, "wizard")).toBe(back);
    expect(selectBackground(back, options, "sage")).toBe(back);
  });

  it("W-CHR-4: 클래스가 바뀌면 클래스 기술, 전문화, 주문을 지우고 알린다", () => {
    const next = selectClass(wizard(), "fighter");
    expect(next.classSkills).toEqual([]);
    expect(next.spellIds).toEqual([]);
    expect(next.cleared).toEqual(["클래스 기술", "주문"]);
    expect(next.backgroundId).toBe("sage");
    expect(goTo(options, next, "background").cleared).toEqual([]);
    expect(selectClass(emptyDraft(), "rogue").cleared).toEqual([]);
  });

  it("W-CHR-4: 배경이 바뀌면 상승과, 배경과 겹치게 된 클래스 기술을 지운다", () => {
    let draft = selectBackground(selectClass(emptyDraft(), "rogue"), options, "sage");
    draft = toggleClassSkill(toggleClassSkill(draft, options, "stealth"), options, "acrobatics");
    draft = toggleExpertise(draft, options, "arcana");
    draft = setBonus(draft, "int", 2);
    const next = selectBackground(draft, options, "soldier");
    expect(next.backgroundBonus).toEqual({});
    expect(next.classSkills).toEqual(["stealth", "acrobatics"]);
    expect(next.expertise).toEqual([]);
    expect(next.cleared).toEqual(["배경의 능력치 상승", "숙련이 사라진 기술의 전문화"]);

    let fighter = selectBackground(selectClass(emptyDraft(), "fighter"), options, "sage");
    fighter = toggleClassSkill(
      toggleClassSkill(fighter, options, "athletics"),
      options,
      "perception",
    );
    const changed = selectBackground(fighter, options, "soldier");
    expect(changed.classSkills).toEqual(["perception"]);
    expect(changed.cleared).toEqual(["배경과 겹치는 클래스 기술"]);
  });

  it("W-CHR-5: 이름이 비어 있으면 만들 수 없고, 다 채우면 입력으로 바꾼다", () => {
    const draft = wizard();
    expect(stepComplete(options, { ...draft, name: "   " }, "confirm")).toBe(false);
    expect(stepComplete(options, draft, "confirm")).toBe(true);
    expect(canEnter(options, draft, "confirm")).toBe(true);
    expect(toInput(draft)).toEqual({
      name: "아린",
      classId: "wizard",
      backgroundId: "sage",
      abilities: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 },
      backgroundBonus: { int: 2, con: 1 },
      classSkills: ["insight"],
      expertise: [],
      spellIds: ["fire_bolt", "magic_missile", "shield"],
    });
    expect(toInput(emptyDraft())).toBeNull();
    expect(
      toInput(selectBackground(selectClass(emptyDraft(), "fighter"), options, "sage")),
    ).toBeNull();
  });

  it("W-CHR-6: 검증 오류는 그 입력이 있는 단계에 싣고 가장 앞 단계로 옮긴다", () => {
    expect(stepOfField("abilities.str")).toBe("abilities");
    expect(stepOfField("spellIds")).toBe("skills_spells");
    expect(stepOfField("")).toBeNull();
    const draft = applyFieldErrors({ ...wizard(), step: "confirm" }, [
      { field: "name", message: "이름이 너무 길다." },
      { field: "spellIds", message: "고를 수 없는 주문이 있다." },
      { field: "weird", message: "알 수 없는 오류." },
    ]);
    expect(draft.step).toBe("skills_spells");
    expect(errorsOfStep(draft, "skills_spells")).toEqual(["고를 수 없는 주문이 있다."]);
    expect(errorsOfStep(draft, "confirm")).toEqual([]);
    expect(unmatchedErrors(draft)).toEqual(["알 수 없는 오류."]);
    expect(applyFieldErrors(wizard(), [{ field: "weird", message: "x" }]).step).toBe("confirm");
  });
});
