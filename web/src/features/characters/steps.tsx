// 캐릭터 만들기의 다섯 단계 (W4). 자기 상태를 가지지 않고 초안과 선택지를 받아 그린다.
// 선택지는 모두 API가 준 것이다 (W-CHR-1).
"use client";

import { ABILITY_IDS, type AbilityId, type CharacterOptions } from "@aidlc-dungeon/shared";
import { ABILITY_NAME, SKILL_NAME, spellLevelName } from "@/features/sheet/labels";
import { SpellPicker } from "@/features/sheet/SpellPicker";
import { SelectField, TextField } from "@/ui/Field";
import {
  availableScores,
  backgroundOf,
  canAddSpell,
  classOf,
  proficientSkills,
  selectBackground,
  selectClass,
  setAbility,
  setBonus,
  spellCandidates,
  spellCounts,
  toggleClassSkill,
  toggleExpertise,
  type CharacterDraft,
} from "./draft";

export interface StepProps {
  options: CharacterOptions;
  draft: CharacterDraft;
  change: (next: CharacterDraft) => void;
}

const CARD =
  "flex min-h-11 cursor-pointer flex-col gap-1 rounded-lg border border-line bg-surface p-4 has-checked:border-accent has-checked:bg-raised";
const CHECK =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-line px-3 py-2 has-checked:border-accent has-disabled:cursor-not-allowed has-disabled:opacity-60";
const BOX = "size-5 accent-(--color-accent)";

const skillName = (options: CharacterOptions, id: string): string =>
  options.skills.find((skill) => skill.id === id)?.name ??
  SKILL_NAME[id as keyof typeof SKILL_NAME];
const abilityName = (options: CharacterOptions, id: AbilityId): string =>
  options.abilities.find((ability) => ability.id === id)?.name ?? ABILITY_NAME[id];

export function StepClass({ options, draft, change }: StepProps) {
  return (
    <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
      <legend className="sr-only-live">클래스 고르기</legend>
      {options.classes.map((cls) => (
        <label key={cls.id} className={CARD}>
          <span className="flex items-center gap-3">
            <input
              type="radio"
              name="class"
              className={BOX}
              checked={draft.classId === cls.id}
              onChange={() => {
                change(selectClass(draft, cls.id));
              }}
            />
            <span className="text-lg font-semibold">{cls.name}</span>
            <span className="text-sm text-muted">
              생명 주사위 d{cls.hitDie} · {cls.spellChoices === null ? "주문 없음" : "주문 사용"}
            </span>
          </span>
          <span className="text-muted">{cls.description}</span>
          <span className="text-sm">
            {cls.features
              .filter((feature) => feature.level === 1)
              .map((feature) => (
                <span key={feature.name} className="block">
                  <strong>{feature.name}</strong>
                  <span className="text-muted"> — {feature.summary}</span>
                </span>
              ))}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function StepBackground({ options, draft, change }: StepProps) {
  return (
    <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
      <legend className="sr-only-live">배경 고르기</legend>
      {options.backgrounds.map((background) => (
        <label key={background.id} className={CARD}>
          <span className="flex items-center gap-3">
            <input
              type="radio"
              name="background"
              className={BOX}
              checked={draft.backgroundId === background.id}
              onChange={() => {
                change(selectBackground(draft, options, background.id));
              }}
            />
            <span className="text-lg font-semibold">{background.name}</span>
          </span>
          <span className="text-muted">{background.description}</span>
          <span className="text-sm">
            기술 숙련:{" "}
            {background.skillProficiencies.map((id) => skillName(options, id)).join(", ")}
          </span>
          <span className="text-sm">
            능력치 상승:{" "}
            {background.abilityOptions.map((id) => abilityName(options, id)).join(", ")} 가운데
          </span>
        </label>
      ))}
    </fieldset>
  );
}

export function StepAbilities({ options, draft, change }: StepProps) {
  const background = backgroundOf(options, draft);
  const bonusTotal = Object.values(draft.backgroundBonus).reduce<number>(
    (sum, value) => sum + value,
    0,
  );
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h3 className="text-lg font-semibold">표준 배열 배치</h3>
        <p className="text-muted">
          {options.standardArray.join(", ")}을(를) 능력치에 하나씩 놓습니다.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {ABILITY_IDS.map((id) => {
            const info = options.abilities.find((ability) => ability.id === id);
            const bonus = draft.backgroundBonus[id] ?? 0;
            const placed = draft.abilities[id];
            return (
              <SelectField
                key={id}
                label={abilityName(options, id)}
                hint={`${info?.description ?? ""}${placed !== null && bonus > 0 ? ` (상승을 더하면 ${placed + bonus})` : ""}`}
                value={placed === null ? "" : String(placed)}
                onChange={(event) => {
                  change(
                    setAbility(
                      draft,
                      id,
                      event.target.value === "" ? null : Number(event.target.value),
                    ),
                  );
                }}
              >
                <option value="">고르기</option>
                {availableScores(options, draft, id).map((score) => (
                  <option key={score} value={score}>
                    {score}
                  </option>
                ))}
              </SelectField>
            );
          })}
        </div>
      </section>
      {background === null ? null : (
        <section className="flex flex-col gap-3">
          <h3 className="text-lg font-semibold">배경의 능력치 상승</h3>
          <p className="text-muted">
            +2 하나와 +1 하나, 또는 +1 셋을 줍니다. 지금 합은{" "}
            <strong className="tabular">{bonusTotal}</strong>
            이고 3이어야 합니다.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {background.abilityOptions.map((id) => (
              <SelectField
                key={id}
                label={`${abilityName(options, id)} 상승`}
                value={String(draft.backgroundBonus[id] ?? 0)}
                onChange={(event) => {
                  change(setBonus(draft, id, Number(event.target.value) as 0 | 1 | 2));
                }}
              >
                <option value="0">없음</option>
                <option value="1">+1</option>
                <option value="2">+2</option>
              </SelectField>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function StepSkillsSpells({ options, draft, change }: StepProps) {
  const cls = classOf(options, draft);
  const background = backgroundOf(options, draft);
  if (cls === null || background === null) return null;
  const granted = background.skillProficiencies;
  const proficient = proficientSkills(options, draft);
  const skillsFull = draft.classSkills.length >= cls.skillChoices.count;
  const expertiseFull = draft.expertise.length >= cls.expertiseCount;
  const choices = cls.spellChoices;
  const counts = spellCounts(options, draft);
  return (
    <div className="flex flex-col gap-6">
      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-lg font-semibold">
          기술 · {cls.skillChoices.count}개 가운데 {draft.classSkills.length}개
        </legend>
        <p className="text-sm text-muted">
          배경이 준 기술: {granted.map((id) => skillName(options, id)).join(", ")} (바꿀 수
          없습니다)
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {cls.skillChoices.from.map((id) => {
            const fromBackground = granted.includes(id);
            const checked = fromBackground || draft.classSkills.includes(id);
            return (
              <label key={id} className={CHECK}>
                <input
                  type="checkbox"
                  className={BOX}
                  checked={checked}
                  disabled={fromBackground || (!checked && skillsFull)}
                  onChange={() => {
                    change(toggleClassSkill(draft, options, id));
                  }}
                />
                <span>
                  {skillName(options, id)}
                  {fromBackground ? <span className="text-sm text-muted"> (배경)</span> : null}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {cls.expertiseCount === 0 ? null : (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 text-lg font-semibold">
            전문화 · {cls.expertiseCount}개 가운데 {draft.expertise.length}개
          </legend>
          <p className="text-sm text-muted">
            숙련된 기술 가운데 고릅니다. 숙련 보너스를 두 배로 받습니다.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {proficient.map((id) => {
              const checked = draft.expertise.includes(id);
              return (
                <label key={id} className={CHECK}>
                  <input
                    type="checkbox"
                    className={BOX}
                    checked={checked}
                    disabled={!checked && expertiseFull}
                    onChange={() => {
                      change(toggleExpertise(draft, options, id));
                    }}
                  />
                  <span>{skillName(options, id)}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      {choices === null ? null : (
        <section className="flex flex-col gap-2">
          <h3 className="text-lg font-semibold">주문</h3>
          <SpellPicker
            candidates={spellCandidates(options, draft)}
            selected={draft.spellIds}
            onChange={(spellIds) => {
              change({ ...draft, spellIds });
            }}
            canAdd={(candidate) => canAddSpell(options, draft, candidate.level)}
            countLabel={(level) =>
              level === 0
                ? `${choices.cantrips}개 가운데 ${counts.cantrips}개`
                : `${choices.level1}개 가운데 ${counts.level1}개`
            }
          />
        </section>
      )}
    </div>
  );
}

export function StepConfirm({ options, draft, change }: StepProps) {
  const cls = classOf(options, draft);
  const background = backgroundOf(options, draft);
  const spellName = new Map(options.spells.map((spell) => [spell.id, spell]));
  const nameError = draft.fieldErrors.find(
    (error) => error.field.split(".")[0] === "name",
  )?.message;
  return (
    <div className="flex flex-col gap-6">
      <TextField
        label="이름"
        value={draft.name}
        error={nameError}
        autoComplete="off"
        onChange={(event) => {
          change({ ...draft, name: event.target.value });
        }}
      />
      <section
        aria-labelledby="summary-heading"
        className="rounded-lg border border-line bg-surface p-4"
      >
        <h3 id="summary-heading" className="mb-2 text-lg font-semibold">
          고른 것
        </h3>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="text-muted">클래스</dt>
          <dd className="m-0">{cls?.name}</dd>
          <dt className="text-muted">배경</dt>
          <dd className="m-0">{background?.name}</dd>
          <dt className="text-muted">능력치</dt>
          <dd className="tabular m-0">
            {ABILITY_IDS.map((id) => {
              const bonus = draft.backgroundBonus[id] ?? 0;
              return `${abilityName(options, id)} ${(draft.abilities[id] ?? 0) + bonus}`;
            }).join(" · ")}
          </dd>
          <dt className="text-muted">기술</dt>
          <dd className="m-0">
            {proficientSkills(options, draft)
              .map(
                (id) =>
                  `${skillName(options, id)}${draft.expertise.includes(id) ? " (전문화)" : ""}`,
              )
              .join(", ")}
          </dd>
          {draft.spellIds.length === 0 ? null : (
            <>
              <dt className="text-muted">주문</dt>
              <dd className="m-0">
                {draft.spellIds
                  .map((id) => {
                    const spell = spellName.get(id);
                    return spell === undefined
                      ? id
                      : `${spell.name} (${spellLevelName(spell.level)})`;
                  })
                  .join(", ")}
              </dd>
            </>
          )}
        </dl>
        <p className="mt-3 text-sm text-muted">
          HP, 방어도 같은 수치는 만든 뒤의 캐릭터 시트에서 볼 수 있습니다.
        </p>
      </section>
    </div>
  );
}
