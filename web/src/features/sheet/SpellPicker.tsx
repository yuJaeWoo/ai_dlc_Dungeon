// 주문 고르기 (W4의 4단계와 SpellChoiceDialog가 함께 쓴다). 이름으로 거르고 레벨별로 묶는다.
"use client";

import { useState } from "react";
import { TextField } from "@/ui/Field";
import { spellLevelName } from "./labels";

export interface SpellCandidate {
  id: string;
  name: string;
  level: number;
  description: string;
}

interface SpellPickerProps {
  candidates: SpellCandidate[];
  selected: string[];
  onChange: (selected: string[]) => void;
  /** 이 주문을 더 고를 수 있는가. 수의 규칙은 부르는 쪽이 정한다 */
  canAdd: (candidate: SpellCandidate) => boolean;
  /** 레벨의 제목 옆에 적는 글. 예: "2개 가운데 1개" */
  countLabel?: (level: number) => string;
  disabled?: boolean;
}

export function SpellPicker({
  candidates,
  selected,
  onChange,
  canAdd,
  countLabel,
  disabled = false,
}: SpellPickerProps) {
  const [query, setQuery] = useState("");
  const needle = query.trim();
  const visible = candidates.filter(
    (candidate) => needle === "" || candidate.name.includes(needle),
  );
  const levels = [...new Set(visible.map((candidate) => candidate.level))].sort((a, b) => a - b);

  const toggle = (candidate: SpellCandidate): void => {
    if (selected.includes(candidate.id)) onChange(selected.filter((id) => id !== candidate.id));
    else if (canAdd(candidate)) onChange([...selected, candidate.id]);
  };

  return (
    <div className="flex flex-col gap-3">
      <TextField
        label="주문 이름으로 찾기"
        type="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      {visible.length === 0 ? <p className="text-muted">찾는 주문이 없습니다.</p> : null}
      {levels.map((level) => (
        <fieldset key={level} className="m-0 border-0 p-0">
          <legend className="mb-1 text-sm font-semibold text-muted">
            {spellLevelName(level)}
            {countLabel === undefined ? "" : ` · ${countLabel(level)}`}
          </legend>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {visible
              .filter((candidate) => candidate.level === level)
              .map((candidate) => {
                const checked = selected.includes(candidate.id);
                return (
                  <li key={candidate.id}>
                    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-line px-3 py-2 has-checked:border-accent has-disabled:cursor-not-allowed has-disabled:opacity-60">
                      <input
                        type="checkbox"
                        aria-label={candidate.name}
                        aria-describedby={`spell-${candidate.id}`}
                        className="mt-1 size-5 accent-(--color-accent)"
                        checked={checked}
                        disabled={disabled || (!checked && !canAdd(candidate))}
                        onChange={() => {
                          toggle(candidate);
                        }}
                      />
                      <span>
                        <span className="font-semibold">{candidate.name}</span>
                        <span id={`spell-${candidate.id}`} className="block text-sm text-muted">
                          {candidate.description}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
          </ul>
        </fieldset>
      ))}
    </div>
  );
}
