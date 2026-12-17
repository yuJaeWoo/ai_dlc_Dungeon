// 플레이어에게 보이는 상태로 변환한다.
//
// 보여 줄 필드만 골라 새 값을 만든다 (HIDE-9). 원본을 펼쳐 넣거나 필드를 지우는 방식을 쓰지 않는다.
// 내부 타입에 필드가 늘어도 이 파일을 고치지 않는 한 밖으로 나가지 않는다.
import type { CharacterSheet, InventoryItem, PlayerVisibleState } from "@aidlc-dungeon/shared";
import { derivedStats } from "../character/derive.js";
import type { DeepReadonly, GameState, ParsedScenario } from "../types.js";

type Sheet = DeepReadonly<CharacterSheet>;
type Item = DeepReadonly<InventoryItem>;

function copySheet(sheet: Sheet): CharacterSheet {
  return {
    name: sheet.name,
    classId: sheet.classId,
    className: sheet.className,
    backgroundId: sheet.backgroundId,
    backgroundName: sheet.backgroundName,
    level: sheet.level,
    subclassName: sheet.subclassName,
    abilities: {
      str: sheet.abilities.str,
      dex: sheet.abilities.dex,
      con: sheet.abilities.con,
      int: sheet.abilities.int,
      wis: sheet.abilities.wis,
      cha: sheet.abilities.cha,
    },
    proficiencyBonus: sheet.proficiencyBonus,
    skillProficiencies: [...sheet.skillProficiencies],
    expertise: [...sheet.expertise],
    saveProficiencies: [...sheet.saveProficiencies],
    armorProficiencies: [...sheet.armorProficiencies],
    castingAbility: sheet.castingAbility,
    hitDie: sheet.hitDie,
    maxHp: sheet.maxHp,
    hp: sheet.hp,
    resources: sheet.resources.map((resource) => ({
      id: resource.id,
      name: resource.name,
      current: resource.current,
      max: resource.max,
      recoversOn: resource.recoversOn,
    })),
    spells: sheet.spells.map((spell) => ({ id: spell.id, name: spell.name, level: spell.level })),
    pendingSpellPicks: sheet.pendingSpellPicks,
  };
}

function copyItem(source: Item): InventoryItem {
  const item: InventoryItem = {
    id: source.id,
    quantity: source.quantity,
    name: source.name,
    description: source.description,
    kind: source.kind,
  };
  if (source.weapon !== undefined) {
    item.weapon = { damage: source.weapon.damage, ability: source.weapon.ability };
  }
  if (source.armor !== undefined) {
    item.armor = {
      category: source.armor.category,
      baseAc: source.armor.baseAc,
      dexCap: source.armor.dexCap,
    };
  }
  if (source.shield !== undefined) item.shield = { bonus: source.shield.bonus };
  return item;
}

export function toPlayerVisible(
  state: DeepReadonly<GameState>,
  scenario: DeepReadonly<ParsedScenario>,
): PlayerVisibleState {
  const location = scenario.locations.find((candidate) => candidate.id === state.world.locationId);
  if (location === undefined) {
    throw new Error(`상태와 선언이 서로 맞지 않는다: 장소 ${state.world.locationId}`);
  }

  // HIDE-4, HIDE-5: 만난 NPC만, 이름과 태도만
  const npcs: PlayerVisibleState["npcs"] = [];
  for (const declared of scenario.npcs) {
    const npc = state.world.npcs[declared.id];
    if (npc?.met === true) {
      npcs.push({ id: declared.id, name: declared.name, attitude: npc.attitude });
    }
  }

  // HIDE-6: 보이는 표지만
  const progress: PlayerVisibleState["progress"] = [];
  for (const declared of scenario.flags) {
    const value = state.world.flags[declared.key];
    if (declared.visible && value !== undefined) {
      progress.push({ key: declared.key, label: declared.label, value });
    }
  }

  const stats = derivedStats(state.character, state.inventory);
  return {
    // 캐릭터 시트와 소지품은 플레이어 자신의 것이다. 그래도 아는 필드만 옮긴다
    character: copySheet(state.character),
    derived: {
      abilityModifiers: stats.abilityModifiers,
      armorClass: stats.armorClass,
      spellSaveDc: stats.spellSaveDc,
    },
    inventory: state.inventory.map(copyItem),
    location: { id: location.id, name: location.name },
    npcs,
    progress,
    // HIDE-7: 결말은 끝났는지만
    ended: state.world.ending !== null,
  };
}
