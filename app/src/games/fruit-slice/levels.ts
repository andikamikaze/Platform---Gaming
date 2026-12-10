/*
 * Campaign data for fruit-slice. Levels 1-100 are the handcrafted levels
 * ported verbatim from Gaming/fruit-slice.js (LEVEL_DATA); 101+ is the legacy
 * deterministic endless generator.
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type FruitKind,
  type FruitSliceRules,
  clamp,
  levelSeed,
  makeRng,
} from "./logic";

export interface FruitSliceLevel extends PuzzleLevelData, FruitSliceRules {
  name: string;
  endless?: boolean;
}

/**
 * Legacy tuple:
 * [name, target, interval, jitter, burstMin, burstMax, bombChance, bombDelay, speed, pool, lives]
 * Pool codes: a=apple, o=orange, m=melon.
 */
type LegacyLevelTuple = readonly [
  name: string,
  target: number,
  interval: number,
  jitter: number,
  burstMin: number,
  burstMax: number,
  bombChance: number,
  bombDelay: number,
  speed: number,
  pool: string,
  lives: number,
];

/* Ported verbatim from Gaming/fruit-slice.js (100 handcrafted levels). */
const LEVEL_DATA: readonly LegacyLevelTuple[] = [
  ["First Slice", 60, 1.50, 0.40, 1, 1, 0.00, 999, 0.92, "aaaa", 3],
  ["Apple Basket", 80, 1.45, 0.40, 1, 1, 0.00, 999, 0.93, "aaaao", 3],
  ["Citrus Hello", 100, 1.40, 0.38, 1, 1, 0.00, 999, 0.94, "aaao", 3],
  ["Mixed Bowl", 120, 1.38, 0.38, 1, 1, 0.00, 999, 0.95, "aaaoo", 3],
  ["Melon Intro", 130, 1.35, 0.36, 1, 1, 0.00, 999, 0.95, "aaom", 3],
  ["Steady Hands", 150, 1.32, 0.36, 1, 1, 0.00, 999, 0.96, "aaoom", 3],
  ["Bigger Bites", 160, 1.30, 0.35, 1, 1, 0.00, 999, 0.97, "aaomm", 3],
  ["Fruit Salad", 170, 1.28, 0.35, 1, 1, 0.00, 999, 0.98, "aaoom", 3],
  ["Quick Toss", 180, 1.24, 0.34, 1, 1, 0.00, 999, 1.00, "aooom", 3],
  ["Warm Up Done", 200, 1.20, 0.34, 1, 1, 0.00, 999, 1.00, "aaoom", 3],
  ["First Bomb", 200, 1.25, 0.36, 1, 1, 0.05, 10, 1.00, "aaoom", 3],
  ["Watch Out", 220, 1.22, 0.36, 1, 1, 0.06, 8, 1.00, "aaoom", 3],
  ["Safe Slice", 230, 1.20, 0.35, 1, 1, 0.07, 8, 1.01, "aooom", 3],
  ["Melon Patch", 240, 1.20, 0.35, 1, 1, 0.07, 7, 1.01, "aommm", 3],
  ["Double Chance", 250, 1.18, 0.35, 1, 2, 0.08, 7, 1.02, "aaoom", 3],
  ["Orange Grove", 260, 1.16, 0.34, 1, 2, 0.08, 7, 1.02, "aoooo", 3],
  ["Apple Rush", 270, 1.15, 0.34, 1, 2, 0.09, 6, 1.02, "aaaaom", 3],
  ["Bomb Lesson", 280, 1.14, 0.34, 1, 2, 0.10, 6, 1.03, "aaoom", 3],
  ["Combo Time", 290, 1.12, 0.33, 1, 2, 0.10, 6, 1.03, "aaoomm", 3],
  ["Market Day", 300, 1.10, 0.33, 1, 2, 0.10, 5, 1.04, "aaoom", 3],
  ["Busy Stand", 320, 1.10, 0.34, 1, 2, 0.11, 6, 1.04, "aaomm", 3],
  ["Spicy Bombs", 330, 1.08, 0.34, 1, 2, 0.13, 5, 1.04, "aaoom", 3],
  ["Melon Madness", 340, 1.08, 0.33, 1, 2, 0.11, 6, 1.05, "aommmm", 3],
  ["Quick Hands", 350, 1.06, 0.33, 1, 2, 0.12, 5, 1.06, "aaoom", 3],
  ["Two at Once", 360, 1.10, 0.35, 2, 2, 0.10, 6, 1.04, "aaom", 3],
  ["Citrus Storm", 370, 1.05, 0.32, 1, 2, 0.12, 5, 1.06, "aoooom", 3],
  ["Risky Slice", 380, 1.04, 0.32, 1, 2, 0.14, 4, 1.06, "aaoom", 3],
  ["Fruit Frenzy", 390, 1.02, 0.32, 1, 2, 0.12, 5, 1.07, "aaoomm", 3],
  ["Bomb Dodger", 400, 1.05, 0.34, 1, 2, 0.16, 4, 1.05, "aaaoom", 3],
  ["Halfway Warm", 420, 1.00, 0.32, 1, 2, 0.13, 4, 1.07, "aaoom", 3],
  ["Triple Treat", 430, 1.05, 0.34, 1, 3, 0.12, 5, 1.06, "aaoomm", 3],
  ["Apple Avalanche", 440, 1.00, 0.32, 1, 2, 0.13, 4, 1.08, "aaaaaom", 3],
  ["Orange Burst", 450, 1.00, 0.32, 1, 2, 0.13, 4, 1.08, "aooooom", 3],
  ["Melon Mayhem", 460, 1.00, 0.32, 1, 2, 0.13, 4, 1.08, "aommmmm", 3],
  ["Steady Storm", 470, 0.98, 0.32, 1, 2, 0.14, 4, 1.09, "aaoom", 3],
  ["Bomb Garden", 480, 1.02, 0.34, 1, 2, 0.18, 3, 1.07, "aaoomm", 3],
  ["Fast Toss", 490, 0.96, 0.30, 1, 2, 0.13, 4, 1.10, "aaoom", 3],
  ["Combo Builder", 500, 0.98, 0.32, 2, 2, 0.12, 5, 1.08, "aaoomm", 3],
  ["Mixed Pressure", 510, 0.96, 0.30, 1, 2, 0.14, 4, 1.10, "aoaomm", 3],
  ["Kitchen Heat", 530, 0.95, 0.30, 1, 3, 0.14, 4, 1.10, "aaoom", 3],
  ["Slicing Spree", 540, 0.94, 0.30, 1, 2, 0.15, 4, 1.11, "aaoomm", 3],
  ["Danger Close", 550, 0.96, 0.32, 1, 2, 0.18, 3, 1.10, "aaoom", 3],
  ["Melon Flight", 560, 0.94, 0.30, 1, 2, 0.14, 4, 1.12, "aommmm", 3],
  ["Narrow Miss", 570, 0.93, 0.30, 1, 2, 0.16, 3, 1.12, "aaoom", 3],
  ["Burst Mode", 580, 1.00, 0.34, 2, 3, 0.14, 4, 1.10, "aaomm", 3],
  ["Citrus Rush", 590, 0.92, 0.30, 1, 2, 0.15, 4, 1.12, "aoooom", 3],
  ["Apple Storm", 600, 0.92, 0.30, 1, 2, 0.15, 4, 1.12, "aaaaom", 3],
  ["Bomb Squad", 610, 0.95, 0.32, 1, 2, 0.20, 3, 1.10, "aaooomm", 3],
  ["Sharp Focus", 620, 0.90, 0.28, 1, 2, 0.15, 3, 1.13, "aaoom", 3],
  ["Midpoint Peak", 650, 0.90, 0.30, 1, 3, 0.16, 3, 1.13, "aaoomm", 3],
  ["Hot Kitchen", 660, 0.90, 0.30, 1, 2, 0.16, 3, 1.14, "aaoom", 3],
  ["Melon Rain", 670, 0.92, 0.30, 1, 3, 0.15, 4, 1.13, "aommmm", 3],
  ["Bomb Rain", 680, 0.95, 0.32, 1, 2, 0.22, 2, 1.12, "aaooom", 3],
  ["Speed Slice", 690, 0.86, 0.28, 1, 2, 0.15, 3, 1.16, "aaoom", 3],
  ["Double Trouble", 700, 0.94, 0.32, 2, 3, 0.16, 3, 1.12, "aaomm", 3],
  ["Citrus Blaze", 710, 0.88, 0.28, 1, 2, 0.16, 3, 1.15, "aoooomm", 3],
  ["Apple Blaze", 720, 0.88, 0.28, 1, 2, 0.16, 3, 1.15, "aaaaoom", 3],
  ["Tight Window", 730, 0.86, 0.28, 1, 2, 0.17, 3, 1.16, "aaoom", 3],
  ["Heavy Burst", 740, 0.92, 0.30, 2, 3, 0.16, 3, 1.14, "aaoomm", 3],
  ["Fiery Feast", 760, 0.86, 0.28, 1, 3, 0.17, 3, 1.16, "aaoom", 3],
  ["No Mercy", 770, 0.85, 0.28, 1, 2, 0.18, 3, 1.17, "aaoom", 3],
  ["Melon Storm", 780, 0.88, 0.28, 1, 3, 0.16, 3, 1.16, "aommmm", 3],
  ["Bomb Field", 790, 0.90, 0.30, 1, 2, 0.23, 2, 1.14, "aaooomm", 3],
  ["Rapid Fire", 800, 0.84, 0.26, 1, 2, 0.17, 3, 1.18, "aaoom", 3],
  ["Combo Chase", 810, 0.86, 0.28, 2, 3, 0.16, 3, 1.16, "aaomm", 3],
  ["Citrus Fury", 820, 0.84, 0.26, 1, 2, 0.17, 3, 1.18, "aooooom", 3],
  ["Apple Fury", 830, 0.84, 0.26, 1, 2, 0.17, 3, 1.18, "aaaaaom", 3],
  ["Bomb Surge", 840, 0.88, 0.28, 1, 2, 0.22, 2, 1.16, "aaoom", 3],
  ["Full Speed", 850, 0.82, 0.26, 1, 3, 0.17, 3, 1.19, "aaoomm", 3],
  ["Blade Master", 870, 0.82, 0.26, 1, 3, 0.18, 2, 1.19, "aaoom", 3],
  ["Iron Nerves", 880, 0.82, 0.26, 1, 2, 0.19, 2, 1.20, "aaoom", 3],
  ["Melon Torrent", 890, 0.84, 0.26, 1, 3, 0.17, 3, 1.18, "aommmmm", 3],
  ["Bomb Torrent", 900, 0.88, 0.28, 1, 2, 0.24, 2, 1.16, "aaooom", 3],
  ["Lightning Toss", 910, 0.80, 0.25, 1, 2, 0.18, 2, 1.21, "aaoom", 3],
  ["Burst Frenzy", 920, 0.86, 0.28, 2, 3, 0.18, 2, 1.18, "aaomm", 3],
  ["Citrus Cyclone", 930, 0.80, 0.25, 1, 3, 0.18, 2, 1.20, "aoooomm", 3],
  ["Apple Cyclone", 940, 0.80, 0.25, 1, 3, 0.18, 2, 1.20, "aaaaoom", 3],
  ["Hazard Pay", 950, 0.84, 0.26, 1, 2, 0.23, 2, 1.18, "aaoomm", 3],
  ["Relentless", 960, 0.78, 0.25, 1, 3, 0.19, 2, 1.21, "aaoom", 3],
  ["Fruit Gauntlet", 980, 0.78, 0.25, 2, 3, 0.19, 2, 1.20, "aaoomm", 3],
  ["Expert Entry", 990, 0.78, 0.24, 1, 3, 0.20, 2, 1.22, "aaoom", 3],
  ["Melon Inferno", 1000, 0.80, 0.26, 1, 3, 0.18, 2, 1.20, "aommmmm", 3],
  ["Bomb Inferno", 1010, 0.84, 0.26, 1, 2, 0.25, 2, 1.18, "aaooomm", 3],
  ["Swift Hands", 1020, 0.76, 0.24, 1, 3, 0.20, 2, 1.23, "aaoom", 3],
  ["Chaos Mix", 1030, 0.78, 0.25, 2, 3, 0.20, 2, 1.21, "aoaomm", 3],
  ["Citrus Inferno", 1040, 0.76, 0.24, 1, 3, 0.20, 2, 1.22, "aooooom", 3],
  ["Apple Inferno", 1050, 0.76, 0.24, 1, 3, 0.20, 2, 1.22, "aaaaaom", 3],
  ["Minefield", 1060, 0.82, 0.26, 1, 2, 0.26, 2, 1.20, "aaooom", 3],
  ["No Pause", 1080, 0.75, 0.24, 2, 3, 0.20, 2, 1.23, "aaoomm", 3],
  ["Grand Trial", 1100, 0.74, 0.24, 1, 3, 0.21, 2, 1.24, "aaoom", 3],
  ["Master Prep", 1120, 0.76, 0.24, 2, 3, 0.21, 2, 1.23, "aaoomm", 3],
  ["Melon Mastery", 1140, 0.78, 0.24, 1, 3, 0.20, 2, 1.22, "aommmmm", 3],
  ["Bomb Mastery", 1150, 0.82, 0.26, 1, 3, 0.27, 1, 1.20, "aaooomm", 3],
  ["Velocity", 1160, 0.74, 0.23, 1, 3, 0.21, 2, 1.25, "aaoom", 3],
  ["Storm Surge", 1180, 0.74, 0.24, 2, 3, 0.22, 2, 1.24, "aoaomm", 3],
  ["Citrus Crown", 1200, 0.74, 0.23, 2, 3, 0.21, 2, 1.24, "aooooom", 3],
  ["Apple Crown", 1220, 0.74, 0.23, 2, 3, 0.21, 2, 1.24, "aaaaaom", 3],
  ["Final Hazard", 1240, 0.76, 0.24, 1, 3, 0.26, 1, 1.22, "aaoomm", 3],
  ["Almost Legend", 1280, 0.72, 0.23, 2, 3, 0.22, 2, 1.26, "aaoomm", 3],
  ["Fruit Legend", 1350, 0.70, 0.22, 2, 3, 0.23, 1, 1.28, "aaoomm", 3],
];

const POOL_CODES: Record<string, FruitKind> = { a: "apple", o: "orange", m: "melon" };

function parsePool(code: string): FruitKind[] {
  const pool: FruitKind[] = [];
  for (const char of code) {
    const kind = POOL_CODES[char];
    if (kind) pool.push(kind);
  }
  return pool.length > 0 ? pool : ["apple"];
}

function toLevel(tuple: LegacyLevelTuple): FruitSliceLevel {
  const [name, target, interval, jitter, burstMin, burstMax, bombChance, bombDelay, speed, pool, lives] =
    tuple;
  return {
    name,
    target,
    interval,
    jitter,
    burstMin,
    burstMax,
    bombChance,
    bombDelay,
    speed,
    pool: parsePool(pool),
    lives,
    objective: { type: "target-score", target },
  };
}

export const LEGACY_LEVELS: readonly FruitSliceLevel[] = LEVEL_DATA.map(toLevel);

/** Exactly 100 static levels before the endless generator takes over. */
export const CAMPAIGN_LEVELS = LEGACY_LEVELS.length;

const ENDLESS_POOLS = ["aaoomm", "aoaomm", "aaommm", "aommmm", "aoooomm", "aaaaoom", "aaooomm"] as const;
const ENDLESS_NAMES = ["Endless Orchard", "Endless Storm", "Endless Frenzy", "Endless Blitz", "Endless Feast"] as const;

function pick<T>(rng: () => number, items: readonly T[]): T {
  const value = items[(rng() * items.length) | 0];
  if (value === undefined) throw new Error("Cannot pick from an empty list");
  return value;
}

/** Legacy generateEndlessLevel: deterministic, seeded by the level number. */
export function generateEndlessLevel(levelNumber: number): FruitSliceLevel {
  const n = Math.max(1, levelNumber - 100);
  const rng = makeRng(levelSeed(levelNumber));
  const tier = Math.min(n, 60);
  const target = 1350 + n * 35 + ((rng() * 60) | 0);
  const interval = clamp(0.7 - tier * 0.002, 0.52, 0.7);
  const jitter = clamp(0.22 - tier * 0.001, 0.14, 0.22);
  const burstMax = n < 10 ? 3 : 4;
  const burstMin = 2;
  const bombChance = clamp(0.2 + tier * 0.0015, 0.2, 0.3);
  const bombDelay = n < 15 ? 2 : 1;
  const speed = clamp(1.2 + tier * 0.003, 1.2, 1.4);
  const pool = parsePool(pick(rng, ENDLESS_POOLS));

  return {
    name: `${pick(rng, ENDLESS_NAMES)} ${levelNumber}`,
    target,
    interval,
    jitter,
    burstMin,
    burstMax,
    bombChance,
    bombDelay,
    speed,
    pool,
    lives: 3,
    endless: true,
    objective: { type: "target-score", target },
  };
}

function difficultyAt(index: number): number {
  return Math.min(10, Math.ceil(index / 10));
}

export const fruitSliceCampaign: LevelCampaign<FruitSliceLevel> = defineCampaign({
  gameId: "fruit-slice",
  levels: staticLevels("fruit-slice", LEGACY_LEVELS, { difficulty: difficultyAt }),
  generate(index) {
    const data = generateEndlessLevel(index);
    return {
      id: `fruit-slice-${String(index).padStart(3, "0")}`,
      index,
      difficulty: 10,
      data,
    };
  },
});

export function clampLevelIndex(index: number): number {
  if (!Number.isFinite(index)) return 1;
  return Math.max(1, Math.min(999999, Math.trunc(index)));
}

/** Static level 1-100 or the deterministic endless level for 101+. */
export function levelConfig(index: number): FruitSliceLevel {
  return getLevel(fruitSliceCampaign, clampLevelIndex(index)).data;
}
