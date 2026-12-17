// 상태 패널 (W6c). 플레이 화면과 캐릭터 시트가 함께 쓴다 (W-STATE-1 ~ 4).
// 값을 바꾸는 길은 없다. 서버가 준 값을 그리기만 하고 계산하지 않는다 (W-BOUND-1).
import {
  ABILITY_IDS,
  type CharacterSheet,
  type PlayerVisibleState,
  type PublicRoll,
} from "@aidlc-dungeon/shared";
import { useId, type ReactNode } from "react";
import { signed } from "@/lib/korean";
import { Collapsible } from "@/ui/Collapsible";
import { cx } from "@/ui/cx";
import {
  ABILITY_NAME,
  ATTITUDE_NAME,
  ITEM_KIND_NAME,
  RECOVERY_NAME,
  SKILL_NAME,
  spellLevelName,
} from "./labels";
import { RollCard } from "./RollCard";

/** 강조할 자리의 이름. "hp", "level", "resource:{id}", "item:{id}", "location", "npc:{id}", "progress:{key}" */
export type HighlightKey = string;

export interface PanelItem {
  id: string;
  name: string;
  kind: keyof typeof ITEM_KIND_NAME;
  quantity: number;
}

interface StatusPanelProps {
  mode: "play" | "sheet";
  character: CharacterSheet;
  derived: PlayerVisibleState["derived"];
  inventory: PanelItem[];
  location?: PlayerVisibleState["location"];
  npcs?: PlayerVisibleState["npcs"];
  progress?: PlayerVisibleState["progress"];
  latestRolls?: PublicRoll[];
  highlights?: ReadonlySet<HighlightKey>;
}

const NONE: ReadonlySet<HighlightKey> = new Set();

const any = (set: ReadonlySet<HighlightKey>, prefix: string): boolean =>
  [...set].some((key) => key === prefix || key.startsWith(`${prefix}:`));

/** 맨 위: 이름, 클래스와 레벨, HP, 방어도. 좁은 화면의 탭 줄도 이 값을 쓴다. */
export function Vitals({
  character,
  armorClass,
  highlights = NONE,
}: {
  character: CharacterSheet;
  armorClass: number;
  highlights?: ReadonlySet<HighlightKey>;
}) {
  const ratio = character.maxHp <= 0 ? 0 : Math.max(0, Math.min(1, character.hp / character.maxHp));
  return (
    <div className="flex flex-col gap-2 px-4 py-3">
      <div>
        <p className="text-lg font-semibold">{character.name}</p>
        <p className={cx("text-sm text-muted", highlights.has("level") && "highlighted")}>
          {character.className}
          {character.subclassName === null ? "" : ` (${character.subclassName})`} ·{" "}
          {character.level}
          레벨 · {character.backgroundName}
        </p>
      </div>
      <div className="flex items-end gap-4">
        <div className={cx("flex-1 rounded-sm", highlights.has("hp") && "highlighted")}>
          <p className="tabular">
            <span className="text-sm text-muted">HP </span>
            <strong className="text-lg">{character.hp}</strong>
            <span className="text-muted"> / {character.maxHp}</span>
          </p>
          <div
            role="progressbar"
            aria-label="HP"
            aria-valuemin={0}
            aria-valuemax={character.maxHp}
            aria-valuenow={character.hp}
            className="mt-1 h-2 overflow-hidden rounded-full bg-raised"
          >
            <svg
              viewBox="0 0 100 1"
              preserveAspectRatio="none"
              className="block h-full w-full"
              aria-hidden="true"
            >
              <rect
                width={ratio * 100}
                height="1"
                className={ratio <= 0.25 ? "fill-failure" : "fill-success"}
              />
            </svg>
          </div>
        </div>
        <p className="tabular">
          <span className="text-sm text-muted">방어도 </span>
          <strong className="text-lg">{armorClass}</strong>
        </p>
      </div>
    </div>
  );
}

function Row({ highlighted, children }: { highlighted: boolean; children: ReactNode }) {
  return (
    <li
      className={cx(
        "flex items-baseline justify-between gap-3 rounded-sm py-1",
        highlighted && "highlighted",
      )}
    >
      {children}
    </li>
  );
}

const LIST = "m-0 list-none p-0";

export function StatusPanel({
  mode,
  character,
  derived,
  inventory,
  location,
  npcs = [],
  progress = [],
  latestRolls = [],
  highlights = NONE,
}: StatusPanelProps) {
  const play = mode === "play";
  const headingId = useId();
  const spellLevels = [...new Set(character.spells.map((spell) => spell.level))].sort(
    (a, b) => a - b,
  );
  return (
    <section aria-labelledby={headingId} className="bg-surface">
      <h2 id={headingId} className="sr-only-live">
        캐릭터 상태
      </h2>
      <Vitals character={character} armorClass={derived.armorClass} highlights={highlights} />

      {play && latestRolls.length > 0 ? (
        <div className="border-t border-line px-4 py-3">
          <h3 className="mb-2 text-sm font-semibold text-muted">최근 굴림</h3>
          <ul className={cx(LIST, "flex flex-col gap-1")}>
            {latestRolls.map((roll, index) => (
              <li key={index}>
                <RollCard roll={roll} size="panel" />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Collapsible title="능력치와 기술">
        <ul className={cx(LIST, "grid grid-cols-3 gap-2")}>
          {ABILITY_IDS.map((id) => (
            <li key={id} className="rounded-md border border-line px-2 py-1 text-center">
              <span className="block text-sm text-muted">{ABILITY_NAME[id]}</span>
              <strong className="tabular">{character.abilities[id]}</strong>
              <span className="tabular text-sm text-muted">
                {" "}
                ({signed(derived.abilityModifiers[id])})
              </span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-muted">숙련 보너스</dt>
          <dd className="tabular m-0">{signed(character.proficiencyBonus)}</dd>
          <dt className="text-muted">내성 숙련</dt>
          <dd className="m-0">
            {character.saveProficiencies.map((id) => ABILITY_NAME[id]).join(", ") || "없음"}
          </dd>
          <dt className="text-muted">숙련된 기술</dt>
          <dd className="m-0">
            {character.skillProficiencies.length === 0
              ? "없음"
              : character.skillProficiencies
                  .map(
                    (id) =>
                      `${SKILL_NAME[id]}${character.expertise.includes(id) ? " (전문화)" : ""}`,
                  )
                  .join(", ")}
          </dd>
        </dl>
      </Collapsible>

      {character.resources.length === 0 && character.spells.length === 0 ? null : (
        <Collapsible title="자원과 주문" highlighted={any(highlights, "resource")}>
          {character.resources.length === 0 ? null : (
            <ul className={LIST}>
              {character.resources.map((resource) => (
                <Row key={resource.id} highlighted={highlights.has(`resource:${resource.id}`)}>
                  <span>
                    {resource.name}
                    <span className="block text-sm text-muted">
                      {RECOVERY_NAME[resource.recoversOn]}
                    </span>
                  </span>
                  <span className="tabular">
                    <strong>{resource.current}</strong>
                    <span className="text-muted"> / {resource.max}</span>
                  </span>
                </Row>
              ))}
            </ul>
          )}
          {character.spells.length === 0 ? null : (
            <div className="mt-2 text-sm">
              {derived.spellSaveDc === null ? null : (
                <p className="tabular text-muted">주문 내성 난이도 {derived.spellSaveDc}</p>
              )}
              {spellLevels.map((level) => (
                <p key={level} className="mt-1">
                  <span className="text-muted">{spellLevelName(level)}: </span>
                  {character.spells
                    .filter((spell) => spell.level === level)
                    .map((spell) => spell.name)
                    .join(", ")}
                </p>
              ))}
            </div>
          )}
        </Collapsible>
      )}

      {inventory.length === 0 ? null : (
        <Collapsible title="소지품" highlighted={any(highlights, "item")}>
          <ul className={LIST}>
            {inventory.map((item) => (
              <Row key={item.id} highlighted={highlights.has(`item:${item.id}`)}>
                <span>
                  {item.name}
                  <span className="text-sm text-muted"> · {ITEM_KIND_NAME[item.kind]}</span>
                </span>
                <span className="tabular text-muted">×{item.quantity}</span>
              </Row>
            ))}
          </ul>
        </Collapsible>
      )}

      {play && location !== undefined ? (
        <Collapsible
          title="장소와 NPC"
          highlighted={any(highlights, "location") || any(highlights, "npc")}
        >
          <p className={cx("rounded-sm py-1", highlights.has("location") && "highlighted")}>
            <span className="text-sm text-muted">지금 있는 곳 </span>
            {location.name}
          </p>
          {npcs.length === 0 ? null : (
            <ul className={LIST}>
              {npcs.map((npc) => (
                <Row key={npc.id} highlighted={highlights.has(`npc:${npc.id}`)}>
                  <span>{npc.name}</span>
                  <span className="text-sm text-muted">{ATTITUDE_NAME[npc.attitude]}</span>
                </Row>
              ))}
            </ul>
          )}
        </Collapsible>
      ) : null}

      {play && progress.length > 0 ? (
        <Collapsible title="진행" highlighted={any(highlights, "progress")}>
          <ul className={LIST}>
            {progress.map((entry) => (
              <Row key={entry.key} highlighted={highlights.has(`progress:${entry.key}`)}>
                <span>{entry.label}</span>
                {typeof entry.value === "boolean" ? null : (
                  <span className="tabular text-muted">{entry.value}</span>
                )}
              </Row>
            ))}
          </ul>
        </Collapsible>
      ) : null}
    </section>
  );
}
