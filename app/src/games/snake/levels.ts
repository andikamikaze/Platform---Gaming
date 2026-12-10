/*
 * Campaign data for snake. Levels 1-100 are the handcrafted arenas from
 * Gaming/snake.js (verbatim); 101+ is the legacy deterministic endless
 * generator, seeded by level number so every run of a level is identical.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type ArenaSize,
  type MapId,
  type Mod,
  MAP_IDS,
  START_LEN,
  type SnakeLevelDef,
  type SpeedKey,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyLevel {
  id: number;
  name: string;
  arena: { size: ArenaSize; layout: MapId; seed: number };
  target: { food: number; score: number };
  speed: SpeedKey;
  mods: Mod[];
}

/* Ported verbatim from Gaming/snake.js (100 handcrafted arenas). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "First Bite", arena: { size: "compact", layout: "open", seed: 101 }, target: { food: 6, score: 60 }, speed: "chill", mods: [] },
  { id: 2, name: "Corner Turn", arena: { size: "compact", layout: "open", seed: 102 }, target: { food: 6, score: 60 }, speed: "chill", mods: [] },
  { id: 3, name: "Pillar Path", arena: { size: "compact", layout: "pillars", seed: 103 }, target: { food: 7, score: 70 }, speed: "chill", mods: [] },
  { id: 4, name: "Twin Blocks", arena: { size: "compact", layout: "pillars", seed: 104 }, target: { food: 7, score: 70 }, speed: "chill", mods: [] },
  { id: 5, name: "Crossroads", arena: { size: "compact", layout: "cross", seed: 105 }, target: { food: 7, score: 70 }, speed: "chill", mods: [] },
  { id: 6, name: "Ring Walk", arena: { size: "compact", layout: "ring", seed: 106 }, target: { food: 8, score: 80 }, speed: "chill", mods: [] },
  { id: 7, name: "Narrow Lanes", arena: { size: "compact", layout: "lanes", seed: 107 }, target: { food: 8, score: 80 }, speed: "chill", mods: [] },
  { id: 8, name: "Rubble Run", arena: { size: "compact", layout: "scatter", seed: 108 }, target: { food: 8, score: 80 }, speed: "chill", mods: [] },
  { id: 9, name: "First Portal", arena: { size: "compact", layout: "wrap", seed: 109 }, target: { food: 8, score: 80 }, speed: "chill", mods: [] },
  { id: 10, name: "Maze Gate", arena: { size: "compact", layout: "maze", seed: 110 }, target: { food: 9, score: 90 }, speed: "chill", mods: [] },
  { id: 11, name: "Open Stretch", arena: { size: "compact", layout: "open", seed: 211 }, target: { food: 8, score: 80 }, speed: "chill", mods: [] },
  { id: 12, name: "Pillar Garden", arena: { size: "compact", layout: "pillars", seed: 212 }, target: { food: 9, score: 90 }, speed: "chill", mods: [] },
  { id: 13, name: "Cross Traffic", arena: { size: "compact", layout: "cross", seed: 213 }, target: { food: 9, score: 90 }, speed: "chill", mods: [] },
  { id: 14, name: "Ring Road", arena: { size: "compact", layout: "ring", seed: 214 }, target: { food: 9, score: 90 }, speed: "normal", mods: [] },
  { id: 15, name: "Lane Change", arena: { size: "compact", layout: "lanes", seed: 215 }, target: { food: 9, score: 90 }, speed: "normal", mods: [] },
  { id: 16, name: "Rubble Field", arena: { size: "compact", layout: "scatter", seed: 216 }, target: { food: 9, score: 90 }, speed: "normal", mods: [] },
  { id: 17, name: "Portal Hop", arena: { size: "compact", layout: "wrap", seed: 217 }, target: { food: 10, score: 100 }, speed: "normal", mods: [] },
  { id: 18, name: "Maze Dash", arena: { size: "compact", layout: "maze", seed: 218 }, target: { food: 10, score: 100 }, speed: "normal", mods: [] },
  { id: 19, name: "Mixed Bag", arena: { size: "compact", layout: "scatter", seed: 219 }, target: { food: 10, score: 100 }, speed: "normal", mods: [] },
  { id: 20, name: "Halfway Hut", arena: { size: "compact", layout: "pillars", seed: 220 }, target: { food: 10, score: 100 }, speed: "normal", mods: [] },
  { id: 21, name: "Wide Open", arena: { size: "classic", layout: "open", seed: 321 }, target: { food: 10, score: 100 }, speed: "normal", mods: ["wrap"] },
  { id: 22, name: "Stone Pillars", arena: { size: "classic", layout: "pillars", seed: 322 }, target: { food: 10, score: 100 }, speed: "normal", mods: [] },
  { id: 23, name: "Four Corners", arena: { size: "classic", layout: "cross", seed: 323 }, target: { food: 11, score: 110 }, speed: "normal", mods: [] },
  { id: 24, name: "Big Ring", arena: { size: "classic", layout: "ring", seed: 324 }, target: { food: 11, score: 110 }, speed: "normal", mods: [] },
  { id: 25, name: "Fast Lanes", arena: { size: "classic", layout: "lanes", seed: 325 }, target: { food: 11, score: 110 }, speed: "normal", mods: [] },
  { id: 26, name: "Debris Field", arena: { size: "classic", layout: "scatter", seed: 326 }, target: { food: 11, score: 110 }, speed: "normal", mods: [] },
  { id: 27, name: "Warp Gate", arena: { size: "classic", layout: "wrap", seed: 327 }, target: { food: 12, score: 120 }, speed: "normal", mods: [] },
  { id: 28, name: "Labyrinth", arena: { size: "classic", layout: "maze", seed: 328 }, target: { food: 12, score: 120 }, speed: "normal", mods: [] },
  { id: 29, name: "Tight Fit", arena: { size: "classic", layout: "pillars", seed: 329 }, target: { food: 12, score: 120 }, speed: "normal", mods: ["steady"] },
  { id: 30, name: "Midway Maze", arena: { size: "classic", layout: "maze", seed: 330 }, target: { food: 12, score: 120 }, speed: "normal", mods: ["rush"] },
  { id: 31, name: "Open Season", arena: { size: "classic", layout: "open", seed: 431 }, target: { food: 12, score: 120 }, speed: "normal", mods: [] },
  { id: 32, name: "Pillar Hall", arena: { size: "classic", layout: "pillars", seed: 432 }, target: { food: 12, score: 120 }, speed: "normal", mods: ["steady"] },
  { id: 33, name: "Cross Cut", arena: { size: "classic", layout: "cross", seed: 433 }, target: { food: 13, score: 130 }, speed: "normal", mods: [] },
  { id: 34, name: "Ring Chase", arena: { size: "classic", layout: "ring", seed: 434 }, target: { food: 13, score: 130 }, speed: "normal", mods: ["rush"] },
  { id: 35, name: "Lane Split", arena: { size: "classic", layout: "lanes", seed: 435 }, target: { food: 13, score: 130 }, speed: "normal", mods: [] },
  { id: 36, name: "Scatterbrain", arena: { size: "classic", layout: "scatter", seed: 436 }, target: { food: 13, score: 130 }, speed: "normal", mods: [] },
  { id: 37, name: "Portal Loop", arena: { size: "classic", layout: "wrap", seed: 437 }, target: { food: 13, score: 130 }, speed: "normal", mods: ["rush"] },
  { id: 38, name: "Maze Runner", arena: { size: "classic", layout: "maze", seed: 438 }, target: { food: 14, score: 140 }, speed: "normal", mods: [] },
  { id: 39, name: "Pillar Panic", arena: { size: "classic", layout: "pillars", seed: 439 }, target: { food: 14, score: 140 }, speed: "normal", mods: ["rush"] },
  { id: 40, name: "Forty Winks", arena: { size: "classic", layout: "open", seed: 440 }, target: { food: 14, score: 280 }, speed: "normal", mods: ["steady", "double"] },
  { id: 41, name: "Open Road", arena: { size: "classic", layout: "open", seed: 541 }, target: { food: 14, score: 140 }, speed: "normal", mods: [] },
  { id: 42, name: "Pillar Storm", arena: { size: "classic", layout: "pillars", seed: 542 }, target: { food: 14, score: 140 }, speed: "normal", mods: [] },
  { id: 43, name: "Crossfire", arena: { size: "classic", layout: "cross", seed: 543 }, target: { food: 15, score: 150 }, speed: "normal", mods: ["rush"] },
  { id: 44, name: "Ring of Fire", arena: { size: "classic", layout: "ring", seed: 544 }, target: { food: 15, score: 150 }, speed: "normal", mods: [] },
  { id: 45, name: "Lane Runner", arena: { size: "classic", layout: "lanes", seed: 545 }, target: { food: 15, score: 150 }, speed: "normal", mods: ["steady"] },
  { id: 46, name: "Rubble Trouble", arena: { size: "classic", layout: "scatter", seed: 546 }, target: { food: 15, score: 150 }, speed: "normal", mods: [] },
  { id: 47, name: "Portal Dash", arena: { size: "classic", layout: "wrap", seed: 547 }, target: { food: 15, score: 150 }, speed: "swift", mods: [] },
  { id: 48, name: "Labyrinth Run", arena: { size: "classic", layout: "maze", seed: 548 }, target: { food: 16, score: 160 }, speed: "normal", mods: [] },
  { id: 49, name: "Pillar Maze", arena: { size: "classic", layout: "pillars", seed: 549 }, target: { food: 16, score: 160 }, speed: "normal", mods: [] },
  { id: 50, name: "Half Century", arena: { size: "classic", layout: "maze", seed: 550 }, target: { food: 16, score: 320 }, speed: "normal", mods: ["rush", "double"] },
  { id: 51, name: "Open Plains", arena: { size: "classic", layout: "open", seed: 651 }, target: { food: 16, score: 160 }, speed: "normal", mods: [] },
  { id: 52, name: "Pillar City", arena: { size: "classic", layout: "pillars", seed: 652 }, target: { food: 16, score: 160 }, speed: "normal", mods: [] },
  { id: 53, name: "Cross Roads", arena: { size: "classic", layout: "cross", seed: 653 }, target: { food: 17, score: 170 }, speed: "normal", mods: [] },
  { id: 54, name: "Ring Leader", arena: { size: "classic", layout: "ring", seed: 654 }, target: { food: 17, score: 170 }, speed: "normal", mods: ["rush"] },
  { id: 55, name: "Lane Fever", arena: { size: "classic", layout: "lanes", seed: 655 }, target: { food: 17, score: 170 }, speed: "normal", mods: [] },
  { id: 56, name: "Scatter Shot", arena: { size: "classic", layout: "scatter", seed: 656 }, target: { food: 17, score: 170 }, speed: "normal", mods: ["steady"] },
  { id: 57, name: "Portal Storm", arena: { size: "classic", layout: "wrap", seed: 657 }, target: { food: 17, score: 170 }, speed: "swift", mods: [] },
  { id: 58, name: "Deep Maze", arena: { size: "classic", layout: "maze", seed: 658 }, target: { food: 18, score: 180 }, speed: "normal", mods: [] },
  { id: 59, name: "Pillar Fort", arena: { size: "classic", layout: "pillars", seed: 659 }, target: { food: 18, score: 180 }, speed: "normal", mods: ["rush"] },
  { id: 60, name: "Sixty Seconds", arena: { size: "classic", layout: "open", seed: 660 }, target: { food: 18, score: 360 }, speed: "normal", mods: ["steady", "double"] },
  { id: 61, name: "Grand Opening", arena: { size: "grand", layout: "open", seed: 761 }, target: { food: 18, score: 180 }, speed: "normal", mods: [] },
  { id: 62, name: "Grand Pillars", arena: { size: "grand", layout: "pillars", seed: 762 }, target: { food: 18, score: 180 }, speed: "normal", mods: [] },
  { id: 63, name: "Grand Cross", arena: { size: "grand", layout: "cross", seed: 763 }, target: { food: 19, score: 190 }, speed: "normal", mods: [] },
  { id: 64, name: "Grand Ring", arena: { size: "grand", layout: "ring", seed: 764 }, target: { food: 19, score: 190 }, speed: "normal", mods: ["rush"] },
  { id: 65, name: "Grand Lanes", arena: { size: "grand", layout: "lanes", seed: 765 }, target: { food: 19, score: 190 }, speed: "normal", mods: [] },
  { id: 66, name: "Grand Rubble", arena: { size: "grand", layout: "scatter", seed: 766 }, target: { food: 19, score: 190 }, speed: "normal", mods: [] },
  { id: 67, name: "Grand Portal", arena: { size: "grand", layout: "wrap", seed: 767 }, target: { food: 19, score: 190 }, speed: "swift", mods: [] },
  { id: 68, name: "Grand Maze", arena: { size: "grand", layout: "maze", seed: 768 }, target: { food: 20, score: 200 }, speed: "normal", mods: [] },
  { id: 69, name: "Grand Pillars II", arena: { size: "grand", layout: "pillars", seed: 769 }, target: { food: 20, score: 200 }, speed: "normal", mods: ["rush"] },
  { id: 70, name: "Seventy Stars", arena: { size: "grand", layout: "open", seed: 770 }, target: { food: 20, score: 400 }, speed: "normal", mods: ["steady", "double"] },
  { id: 71, name: "Open Horizon", arena: { size: "grand", layout: "open", seed: 871 }, target: { food: 20, score: 200 }, speed: "normal", mods: [] },
  { id: 72, name: "Pillar Forest", arena: { size: "grand", layout: "pillars", seed: 872 }, target: { food: 20, score: 200 }, speed: "normal", mods: [] },
  { id: 73, name: "Cross Country", arena: { size: "grand", layout: "cross", seed: 873 }, target: { food: 21, score: 210 }, speed: "normal", mods: [] },
  { id: 74, name: "Ring Master", arena: { size: "grand", layout: "ring", seed: 874 }, target: { food: 21, score: 210 }, speed: "swift", mods: [] },
  { id: 75, name: "Lane Highway", arena: { size: "grand", layout: "lanes", seed: 875 }, target: { food: 21, score: 210 }, speed: "normal", mods: [] },
  { id: 76, name: "Rubble World", arena: { size: "grand", layout: "scatter", seed: 876 }, target: { food: 21, score: 210 }, speed: "normal", mods: ["rush"] },
  { id: 77, name: "Portal King", arena: { size: "grand", layout: "wrap", seed: 877 }, target: { food: 22, score: 220 }, speed: "swift", mods: [] },
  { id: 78, name: "Maze Master", arena: { size: "grand", layout: "maze", seed: 878 }, target: { food: 22, score: 220 }, speed: "normal", mods: [] },
  { id: 79, name: "Pillar Peak", arena: { size: "grand", layout: "pillars", seed: 879 }, target: { food: 22, score: 220 }, speed: "normal", mods: ["rush"] },
  { id: 80, name: "Eighty Eight", arena: { size: "grand", layout: "open", seed: 880 }, target: { food: 22, score: 440 }, speed: "swift", mods: ["steady", "double"] },
  { id: 81, name: "Open Speedway", arena: { size: "grand", layout: "open", seed: 981 }, target: { food: 22, score: 220 }, speed: "swift", mods: [] },
  { id: 82, name: "Pillar Rush", arena: { size: "grand", layout: "pillars", seed: 982 }, target: { food: 22, score: 220 }, speed: "swift", mods: ["rush"] },
  { id: 83, name: "Cross Speed", arena: { size: "grand", layout: "cross", seed: 983 }, target: { food: 23, score: 230 }, speed: "swift", mods: [] },
  { id: 84, name: "Ring Speed", arena: { size: "grand", layout: "ring", seed: 984 }, target: { food: 23, score: 230 }, speed: "swift", mods: [] },
  { id: 85, name: "Lane Speed", arena: { size: "grand", layout: "lanes", seed: 985 }, target: { food: 23, score: 230 }, speed: "swift", mods: [] },
  { id: 86, name: "Rubble Speed", arena: { size: "grand", layout: "scatter", seed: 986 }, target: { food: 23, score: 230 }, speed: "swift", mods: ["rush"] },
  { id: 87, name: "Portal Speed", arena: { size: "grand", layout: "wrap", seed: 987 }, target: { food: 24, score: 240 }, speed: "swift", mods: [] },
  { id: 88, name: "Maze Speed", arena: { size: "grand", layout: "maze", seed: 988 }, target: { food: 24, score: 240 }, speed: "swift", mods: [] },
  { id: 89, name: "Pillar Finale", arena: { size: "grand", layout: "pillars", seed: 989 }, target: { food: 24, score: 240 }, speed: "swift", mods: ["rush"] },
  { id: 90, name: "Ninety Nine", arena: { size: "grand", layout: "open", seed: 990 }, target: { food: 24, score: 480 }, speed: "swift", mods: ["steady", "double"] },
  { id: 91, name: "Last Open", arena: { size: "grand", layout: "open", seed: 1091 }, target: { food: 24, score: 240 }, speed: "swift", mods: ["rush"] },
  { id: 92, name: "Last Pillars", arena: { size: "grand", layout: "pillars", seed: 1092 }, target: { food: 24, score: 240 }, speed: "swift", mods: [] },
  { id: 93, name: "Last Cross", arena: { size: "grand", layout: "cross", seed: 1093 }, target: { food: 25, score: 250 }, speed: "swift", mods: ["rush"] },
  { id: 94, name: "Last Ring", arena: { size: "grand", layout: "ring", seed: 1094 }, target: { food: 25, score: 250 }, speed: "swift", mods: [] },
  { id: 95, name: "Last Lanes", arena: { size: "grand", layout: "lanes", seed: 1095 }, target: { food: 25, score: 250 }, speed: "swift", mods: ["steady"] },
  { id: 96, name: "Last Rubble", arena: { size: "grand", layout: "scatter", seed: 1096 }, target: { food: 25, score: 250 }, speed: "swift", mods: ["rush"] },
  { id: 97, name: "Last Portal", arena: { size: "grand", layout: "wrap", seed: 1097 }, target: { food: 26, score: 260 }, speed: "swift", mods: [] },
  { id: 98, name: "Last Maze", arena: { size: "grand", layout: "maze", seed: 1098 }, target: { food: 26, score: 260 }, speed: "swift", mods: [] },
  { id: 99, name: "Snake Master", arena: { size: "grand", layout: "pillars", seed: 1099 }, target: { food: 26, score: 260 }, speed: "swift", mods: ["rush"] },
  { id: 100, name: "Century Snake", arena: { size: "grand", layout: "maze", seed: 1100 }, target: { food: 28, score: 560 }, speed: "swift", mods: ["rush", "double"] },
];

function toLevel(entry: LegacyLevel): SnakeLevelDef {
  return {
    name: entry.name,
    arena: { ...entry.arena },
    target: { ...entry.target },
    speed: entry.speed,
    mods: [...entry.mods],
    objective: { type: "target-score", target: entry.target.food },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/* Endless 101+: difficulty never drops below the level-100 finale. */
export function generateEndlessLevel(levelNum: number): SnakeLevelDef {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNum));
  const tier = n - CAMPAIGN_LEVELS;
  const map = MAP_IDS[(tier - 1) % MAP_IDS.length] ?? "open";
  const mods: Mod[] = [];
  if (tier % 3 === 0) mods.push("rush");
  else if (tier % 7 === 0) mods.push("steady");
  if (tier % 5 === 0) mods.push("double");
  if (tier % 9 === 0 && (map === "open" || map === "wrap")) mods.push("wrap");
  const food = Math.min(45, 28 + Math.floor(tier / 2));
  return {
    name: `Endless ${tier}`,
    arena: {
      size: tier % 4 === 0 ? "classic" : "grand",
      layout: map,
      seed: (Math.imul(n, 2654435761) ^ 0x9e3779b9) >>> 0,
    },
    target: { food, score: food * (mods.includes("double") ? 20 : 10) },
    speed: "swift",
    mods,
    objective: { type: "target-score", target: food },
  };
}

export const snakeCampaign: LevelCampaign<SnakeLevelDef> = {
  gameId: "snake",
  levels: staticLevels("snake", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `snake-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): SnakeLevelDef {
  return getLevel(snakeCampaign, index).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS
    ? `Endless ${index - CAMPAIGN_LEVELS}`
    : `Level ${index}/${CAMPAIGN_LEVELS}`;
}

/** Longest snake length needed to clear a level. */
export function targetLength(level: SnakeLevelDef): number {
  return START_LEN + level.target.food;
}
