/*
 * Campaign data for tetris. Levels 1-100 are the handcrafted challenges from
 * Gaming/tetris.js (verbatim); 101+ is the legacy deterministic endless
 * generator, seeded by level number so every run of a level is identical.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { COLS, type TetrisLevelDef, mulberry32 } from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyLevel {
  id: number;
  name: string;
  seed: number;
  bag?: string;
  garbage?: string[];
  goal: number;
  tick: number;
  mods?: { garbageEvery?: number };
}

/* Ported verbatim from Gaming/tetris.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
    /* 1-10 · First Drops (tutorial: kenali balok & sumur) */
    { id: 1, name: "First Drops", seed: 1101, bag: "I", goal: 3, tick: 820 },
    { id: 2, name: "Twin Shapes", seed: 1103, bag: "IO", goal: 3, tick: 800 },
    { id: 3, name: "Corner Turn", seed: 1107, bag: "IOT", goal: 4, tick: 780 },
    { id: 4, name: "Left Lean", seed: 1109, bag: "IOL", goal: 4, tick: 760 },
    { id: 5, name: "Zig Zag", seed: 1113, bag: "IOZS", goal: 5, tick: 740 },
    { id: 6, name: "Mirror Pair", seed: 1127, bag: "IOZJ", goal: 5, tick: 725 },
    { id: 7, name: "Seven Bag", seed: 1131, bag: "IOTSZJL", goal: 6, tick: 710 },
    { id: 8, name: "Single Well", seed: 1137, garbage: ["#########."], goal: 6, tick: 695 },
    { id: 9, name: "Wide Well", seed: 1139, garbage: ["########.."], goal: 7, tick: 680 },
    { id: 10, name: "First Clear", seed: 1149, garbage: ["#########.", "#########."], goal: 8, tick: 665, mods: { garbageEvery: 12 } },
    /* 11-20 · Well Builder */
    { id: 11, name: "Steady Hand", seed: 1151, garbage: ["#########."], goal: 7, tick: 650 },
    { id: 12, name: "Deep Well", seed: 1157, garbage: ["#########.", "#########."], goal: 8, tick: 640 },
    { id: 13, name: "Left Well", seed: 1163, garbage: [".#########", ".#########"], goal: 8, tick: 630 },
    { id: 14, name: "Twin Wells", seed: 1167, garbage: ["##.####.##"], goal: 8, tick: 620 },
    { id: 15, name: "Chute", seed: 1173, garbage: ["########..", "########.."], goal: 9, tick: 610 },
    { id: 16, name: "Stair Step", seed: 1179, garbage: ["#########.", "########.."], goal: 9, tick: 600 },
    { id: 17, name: "Center Well", seed: 1181, garbage: ["####.#####", "####.#####"], goal: 9, tick: 590 },
    { id: 18, name: "Split Wells", seed: 1191, garbage: ["##.####.##", "##.####.##"], goal: 10, tick: 580 },
    { id: 19, name: "Three Deep", seed: 1193, garbage: ["#########.", "#########.", "#########."], goal: 10, tick: 570 },
    { id: 20, name: "Boss · Ten Lines", seed: 1197, garbage: ["#########.", "#########.", "#########."], goal: 10, tick: 560, mods: { garbageEvery: 10 } },
    /* 21-30 · Fast Hands */
    { id: 21, name: "Quick Drop", seed: 1211, garbage: ["#########."], goal: 10, tick: 550 },
    { id: 22, name: "Wide Load", seed: 1223, garbage: ["########..", "########.."], goal: 11, tick: 540 },
    { id: 23, name: "Left Edge", seed: 1227, garbage: [".#########", ".#########", ".#########"], goal: 11, tick: 530 },
    { id: 24, name: "Mid Well", seed: 1229, garbage: ["####.#####", "####.#####", "####.#####"], goal: 11, tick: 520 },
    { id: 25, name: "Twin Split", seed: 1233, garbage: ["##.####.##", "##.####.##", "##.####.##"], goal: 12, tick: 510 },
    { id: 26, name: "Stair Two", seed: 1239, garbage: ["#########.", "########..", "#########."], goal: 12, tick: 500 },
    { id: 27, name: "Deep Nine", seed: 1241, garbage: ["#########.", "#########.", "#########."], goal: 12, tick: 492 },
    { id: 28, name: "Four High", seed: 1251, garbage: ["#########.", "#########.", "#########.", "#########."], goal: 13, tick: 484 },
    { id: 29, name: "Wide Four", seed: 1257, garbage: ["########..", "########..", "########.."], goal: 13, tick: 476 },
    { id: 30, name: "Boss · Pressure", seed: 1263, garbage: ["#########.", "#########.", "#########.", "#########."], goal: 14, tick: 468, mods: { garbageEvery: 9 } },
    /* 31-40 · Garbage Yard */
    { id: 31, name: "Junk Stack", seed: 1269, garbage: ["#########.", "#########.", "#########.", "#########."], goal: 13, tick: 460 },
    { id: 32, name: "Wide Junk", seed: 1271, garbage: ["########..", "########..", "########..", "########.."], goal: 14, tick: 452 },
    { id: 33, name: "Split Junk", seed: 1277, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 14, tick: 444 },
    { id: 34, name: "Center Junk", seed: 1281, garbage: ["####.#####", "####.#####", "####.#####", "####.#####"], goal: 14, tick: 436 },
    { id: 35, name: "Five High", seed: 1283, bag: "SSZ", garbage: ["#########.", "#########.", "#########.", "#########.", "#########."], goal: 15, tick: 428 },
    { id: 36, name: "Wide Five", seed: 1293, garbage: ["..########", "..########", "..########", "..########", "..########"], goal: 15, tick: 420 },
    { id: 37, name: "Mixed Five", seed: 1307, garbage: ["#########.", "########..", "#########.", "########.."], goal: 15, tick: 414 },
    { id: 38, name: "Split Five", seed: 1311, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 16, tick: 408 },
    { id: 39, name: "Deep Five", seed: 1313, garbage: ["#########.", "#########.", "#########.", "#########.", "#########."], goal: 16, tick: 402 },
    { id: 40, name: "Boss · Yard Master", seed: 1317, garbage: ["#########.", "#########.", "#########.", "#########.", "#########."], goal: 17, tick: 396, mods: { garbageEvery: 8 } },
    /* 41-50 · Narrow Wells */
    { id: 41, name: "Needle Left", seed: 1331, garbage: [".#########", ".#########", ".#########", ".#########", ".#########"], goal: 16, tick: 390 },
    { id: 42, name: "Needle Right", seed: 1337, garbage: ["#########.", "#########.", "#########.", "#########.", "#########."], goal: 16, tick: 384 },
    { id: 43, name: "Needle Mid", seed: 1347, garbage: ["####.#####", "####.#####", "####.#####", "####.#####", "####.#####"], goal: 17, tick: 378 },
    { id: 44, name: "Needle Six", seed: 1349, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 17, tick: 372 },
    { id: 45, name: "Double Needle", seed: 1353, bag: "SSZZ", garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 17, tick: 366 },
    { id: 46, name: "Needle Off", seed: 1359, garbage: ["##.#######", "##.#######", "##.#######", "##.#######", "##.#######", "##.#######"], goal: 18, tick: 360 },
    { id: 47, name: "Needle Seven", seed: 1367, garbage: ["#######.##", "#######.##", "#######.##", "#######.##", "#######.##", "#######.##"], goal: 18, tick: 355 },
    { id: 48, name: "Wide Six", seed: 1373, garbage: ["####..####", "####..####", "####..####", "####..####", "####..####", "####..####"], goal: 18, tick: 350 },
    { id: 49, name: "Needle Deep", seed: 1379, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 19, tick: 345 },
    { id: 50, name: "Boss · Needle Wall", seed: 1383, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 20, tick: 340, mods: { garbageEvery: 8 } },
    /* 51-60 · Double Well */
    { id: 51, name: "Two Ways", seed: 1389, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 19, tick: 336 },
    { id: 52, name: "Two Ways Six", seed: 1397, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 19, tick: 332 },
    { id: 53, name: "Split High", seed: 1401, garbage: ["#.######.#", "#.######.#", "#.######.#", "#.######.#", "#.######.#", "#.######.#"], goal: 20, tick: 328 },
    { id: 54, name: "Split Mix", seed: 1409, garbage: ["##..####.#", "##..####.#", "##..####.#", "##..####.#", "##..####.#", "##..####.#"], goal: 20, tick: 324 },
    { id: 55, name: "Seven Split", seed: 1419, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 20, tick: 320 },
    { id: 56, name: "Balanced", seed: 1421, garbage: ["#.######.#", "#.######.#", "#.######.#", "#.######.#", "#.######.#", "#.######.#"], goal: 21, tick: 316 },
    { id: 57, name: "Seven Deep", seed: 1431, garbage: ["##..##..##", "##..##..##", "##..##..##", "##..##..##", "##..##..##", "##..##..##", "##..##..##"], goal: 21, tick: 312 },
    { id: 58, name: "Seven Wide", seed: 1433, garbage: ["###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#"], goal: 21, tick: 308 },
    { id: 59, name: "Split Nine", seed: 1439, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 22, tick: 304 },
    { id: 60, name: "Boss · Twin Towers", seed: 1443, bag: "SZO", garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 22, tick: 300, mods: { garbageEvery: 7 } },
    /* 61-70 · Pressure Cooker */
    { id: 61, name: "Heat Up", seed: 1449, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 22, tick: 296 },
    { id: 62, name: "Steam", seed: 1457, garbage: ["########..", "########..", "########..", "########..", "########..", "########.."], goal: 22, tick: 292 },
    { id: 63, name: "Boil", seed: 1461, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 23, tick: 288 },
    { id: 64, name: "Valve", seed: 1463, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 23, tick: 284 },
    { id: 65, name: "Pressure", seed: 1467, garbage: ["####.#####", "####.#####", "####.#####", "####.#####", "####.#####", "####.#####", "####.#####"], goal: 23, tick: 280 },
    { id: 66, name: "Gauge", seed: 1479, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 24, tick: 276 },
    { id: 67, name: "Release", seed: 1487, garbage: ["########..", "########..", "########..", "########..", "########..", "########..", "########.."], goal: 24, tick: 272 },
    { id: 68, name: "Eight High", seed: 1491, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 24, tick: 268 },
    { id: 69, name: "Critical", seed: 1499, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 25, tick: 264 },
    { id: 70, name: "Boss · Meltdown", seed: 1503, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 25, tick: 260, mods: { garbageEvery: 7 } },
    /* 71-80 · Speed Demon */
    { id: 71, name: "Rush", seed: 1509, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 25, tick: 256 },
    { id: 72, name: "Blur", seed: 1521, garbage: ["########..", "########..", "########..", "########..", "########..", "########.."], goal: 25, tick: 252 },
    { id: 73, name: "Dash", seed: 1523, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 26, tick: 248 },
    { id: 74, name: "Sprint", seed: 1541, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 26, tick: 244 },
    { id: 75, name: "Overdrive", seed: 1547, bag: "ZZSS", garbage: ["####.#####", "####.#####", "####.#####", "####.#####", "####.#####", "####.#####", "####.#####"], goal: 26, tick: 240 },
    { id: 76, name: "Redline", seed: 1557, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 27, tick: 236 },
    { id: 77, name: "Nitro", seed: 1563, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 27, tick: 232 },
    { id: 78, name: "Turbo", seed: 1569, garbage: ["########..", "########..", "########..", "########..", "########..", "########..", "########..", "########.."], goal: 27, tick: 228 },
    { id: 79, name: "Terminal", seed: 1571, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 28, tick: 224 },
    { id: 80, name: "Boss · Speed Demon", seed: 1577, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 28, tick: 220, mods: { garbageEvery: 6 } },
    /* 81-90 · Skyscraper */
    { id: 81, name: "Tall Order", seed: 1587, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 27, tick: 216 },
    { id: 82, name: "High Rise", seed: 1593, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 27, tick: 212 },
    { id: 83, name: "Skyline", seed: 1599, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 28, tick: 208 },
    { id: 84, name: "Penthouse", seed: 1601, garbage: ["########..", "########..", "########..", "########..", "########..", "########..", "########..", "########.."], goal: 28, tick: 204 },
    { id: 85, name: "Spire", seed: 1607, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 28, tick: 200 },
    { id: 86, name: "Summit", seed: 1613, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 29, tick: 196 },
    { id: 87, name: "Apex", seed: 1617, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 29, tick: 192 },
    { id: 88, name: "Zenith", seed: 1619, garbage: ["###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#"], goal: 29, tick: 190 },
    { id: 89, name: "Stratos", seed: 1631, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 30, tick: 187 },
    { id: 90, name: "Boss · Skyscraper", seed: 1641, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 30, tick: 184, mods: { garbageEvery: 6 } },
    /* 91-100 · Grandmaster */
    { id: 91, name: "Grandmaster", seed: 1643, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 29, tick: 180 },
    { id: 92, name: "Iron Stack", seed: 1647, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 29, tick: 176 },
    { id: 93, name: "Steel Well", seed: 1653, garbage: ["########..", "########..", "########..", "########..", "########..", "########..", "########..", "########.."], goal: 30, tick: 172 },
    { id: 94, name: "Cold Precision", seed: 1659, garbage: ["####..####", "####..####", "####..####", "####..####", "####..####", "####..####", "####..####", "####..####"], goal: 30, tick: 168 },
    { id: 95, name: "No Margin", seed: 1661, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 30, tick: 164 },
    { id: 96, name: "Last Stretch", seed: 1673, garbage: ["##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##", "##.####.##"], goal: 30, tick: 160 },
    { id: 97, name: "Final Form", seed: 1677, garbage: ["########..", "########..", "########..", "########..", "########..", "########..", "########..", "########..", "########.."], goal: 31, tick: 156 },
    { id: 98, name: "Overclock", seed: 1683, garbage: ["###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#", "###.####.#"], goal: 31, tick: 150 },
    { id: 99, name: "The Edge", seed: 1691, garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 32, tick: 145 },
    { id: 100, name: "Boss · Tetris Master", seed: 1701, bag: "SSZZ", garbage: ["#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########.", "#########."], goal: 34, tick: 135, mods: { garbageEvery: 5 } },
];

function toLevel(entry: LegacyLevel): TetrisLevelDef {
  return {
    name: entry.name,
    seed: entry.seed,
    opening: entry.bag,
    garbage: [...(entry.garbage ?? [])],
    goal: entry.goal,
    tick: entry.tick,
    mods: entry.mods ? { ...entry.mods } : undefined,
    objective: { type: "clear" },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/** Deterministic garbage for endless levels: straight wells that never close. */
function endlessGarbage(random: () => number, rows: number, wellCount: number): string[] {
  if (rows <= 0) return [];
  const wells: Array<{ x: number; w: number }> = [];
  let x = 1 + Math.floor(random() * 2);
  for (let i = 0; i < wellCount && x <= COLS - 3; i += 1) {
    const w = random() < 0.55 ? 1 : 2;
    wells.push({ x, w });
    x += w + 2 + Math.floor(random() * 3);
  }
  if (wells.length === 0) wells.push({ x: 4, w: 1 });
  const out: string[] = [];
  for (let y = 0; y < rows; y += 1) {
    const chars = new Array<string>(COLS).fill("#");
    for (const well of wells) {
      for (let k = 0; k < well.w && well.x + k < COLS; k += 1) chars[well.x + k] = ".";
    }
    out.push(chars.join(""));
  }
  return out;
}

/** Endless generator 101+, ported from the legacy generateEndlessLevel(). */
export function generateEndlessLevel(levelNum: number): TetrisLevelDef {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNum));
  const tier = n - CAMPAIGN_LEVELS;
  const seed = Math.floor(n * 2654435761) >>> 0;
  const random = mulberry32(seed);
  const rows = Math.min(10, 5 + Math.floor(tier / 10));
  const wellCount = tier >= 25 ? 2 : 1;
  const garbageEvery = tier >= 20 ? Math.max(5, 12 - Math.floor(tier / 15)) : undefined;
  return {
    name: `Endless ${tier}`,
    seed,
    garbage: endlessGarbage(random, rows, wellCount),
    goal: Math.min(40, 26 + Math.floor(tier / 4)),
    tick: Math.max(80, 150 - tier * 2),
    mods: garbageEvery === undefined ? undefined : { garbageEvery },
    endless: true,
    objective: { type: "clear" },
  };
}

export const tetrisCampaign: LevelCampaign<TetrisLevelDef> = {
  gameId: "tetris",
  levels: staticLevels("tetris", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `tetris-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): TetrisLevelDef {
  return getLevel(tetrisCampaign, index).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `Level ${index}/${CAMPAIGN_LEVELS}`;
}

export { LEGACY_LEVELS };
