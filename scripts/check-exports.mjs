// 빌드된 패키지를 이름으로 가져와, 공개하기로 한 것만 나오는지 확인한다 (CORE-NFR-19, 21).
// engine 폴더 기준으로 해석하므로 api가 쓰게 될 경로와 같다.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const EXPECTED = [
  "ADJUSTABLE_LIMITS",
  "DEFAULT_LIMITS",
  "HARD_LIMITS",
  "RULES",
  "RULE_IDS",
  "buildInitialState",
  "characterSheetSchema",
  "chooseSpells",
  "createCryptoDice",
  "createFixedDice",
  "deriveCharacter",
  "derivedStats",
  "itemSpecSchema",
  "parseCharacterRules",
  "parseGameState",
  "parseScenarioDeclaration",
  "resolveRuling",
  "rulingSchema",
  "spellChoiceOffer",
  "toCarriedCharacter",
  "toPlayerVisible",
  "toPublicRolls",
  "validateCharacterInput",
  "validateRuling",
];

const require = createRequire(new URL("../engine/package.json", import.meta.url));
const engine = await import(new URL("../engine/dist/index.js", import.meta.url).href);
const shared = await import(pathToFileURL(require.resolve("@aidlc-dungeon/shared")).href);

const actual = Object.keys(engine).sort();
const extra = actual.filter((name) => !EXPECTED.includes(name));
const missing = EXPECTED.filter((name) => !actual.includes(name));
if (extra.length > 0 || missing.length > 0) {
  if (extra.length > 0)
    console.error(`check:exports 실패: 공개 목록에 없는 것이 나온다: ${extra.join(", ")}`);
  if (missing.length > 0)
    console.error(`check:exports 실패: 공개돼야 하는데 없다: ${missing.join(", ")}`);
  process.exit(1);
}
if (!Array.isArray(shared.ABILITY_IDS) || shared.ABILITY_IDS.length !== 6) {
  console.error("check:exports 실패: 빌드된 shared에서 ABILITY_IDS를 읽을 수 없다.");
  process.exit(1);
}

// 빌드 결과물이 실제로 돌아가는지 한 번 굴려 본다
const roll = engine.createCryptoDice().roll(20);
if (!Number.isInteger(roll) || roll < 1 || roll > 20) {
  console.error(`check:exports 실패: 주사위가 범위 밖의 값을 냈다: ${roll}`);
  process.exit(1);
}
console.log(`check:exports 통과: engine이 ${actual.length}개를 공개하고 빌드 결과물이 동작한다.`);
