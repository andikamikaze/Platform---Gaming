/*
 * Campaign data for pairs-memory. Levels 1-100 are the handcrafted tables
 * ported from Gaming/pairs-memory.js; 101+ is the legacy endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";

export interface PairsMemoryLevel extends PuzzleLevelData {
  cols: number;
  rows: number;
  seed: number;
  /** Seconds on the clock (legacy field name). */
  time: number;
  /** Flip-pair budget (legacy field name). */
  moves: number;
}

interface LegacyLevel {
  cols: number;
  rows: number;
  time: number;
  moves: number;
  seed: number;
}

/* Ported verbatim from Gaming/pairs-memory.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { cols: 2, rows: 2, time: 45, moves: 8, seed: 101 },
  { cols: 2, rows: 3, time: 50, moves: 10, seed: 203 },
  { cols: 2, rows: 3, time: 45, moves: 9, seed: 307 },
  { cols: 4, rows: 3, time: 70, moves: 18, seed: 409 },
  { cols: 4, rows: 3, time: 65, moves: 16, seed: 503 },
  { cols: 4, rows: 4, time: 95, moves: 32, seed: 601 },
  { cols: 4, rows: 4, time: 90, moves: 30, seed: 701 },
  { cols: 4, rows: 4, time: 85, moves: 28, seed: 809 },
  { cols: 4, rows: 4, time: 80, moves: 26, seed: 907 },
  { cols: 4, rows: 4, time: 75, moves: 24, seed: 1009 },
  { cols: 4, rows: 4, time: 75, moves: 23, seed: 1103 },
  { cols: 4, rows: 4, time: 72, moves: 22, seed: 1201 },
  { cols: 4, rows: 4, time: 70, moves: 22, seed: 1301 },
  { cols: 4, rows: 4, time: 68, moves: 21, seed: 1409 },
  { cols: 4, rows: 4, time: 66, moves: 20, seed: 1511 },
  { cols: 4, rows: 4, time: 65, moves: 20, seed: 1601 },
  { cols: 4, rows: 4, time: 64, moves: 19, seed: 1709 },
  { cols: 4, rows: 4, time: 62, moves: 19, seed: 1801 },
  { cols: 4, rows: 4, time: 60, moves: 18, seed: 1901 },
  { cols: 4, rows: 4, time: 60, moves: 18, seed: 2003 },
  { cols: 4, rows: 4, time: 58, moves: 17, seed: 2111 },
  { cols: 4, rows: 4, time: 56, moves: 17, seed: 2203 },
  { cols: 4, rows: 4, time: 55, moves: 16, seed: 2309 },
  { cols: 4, rows: 4, time: 54, moves: 16, seed: 2411 },
  { cols: 4, rows: 4, time: 52, moves: 15, seed: 2503 },
  { cols: 5, rows: 4, time: 110, moves: 34, seed: 2609 },
  { cols: 4, rows: 5, time: 105, moves: 32, seed: 2707 },
  { cols: 5, rows: 4, time: 100, moves: 31, seed: 2801 },
  { cols: 4, rows: 5, time: 98, moves: 30, seed: 2903 },
  { cols: 5, rows: 4, time: 95, moves: 29, seed: 3001 },
  { cols: 4, rows: 5, time: 92, moves: 28, seed: 3109 },
  { cols: 5, rows: 4, time: 90, moves: 27, seed: 3203 },
  { cols: 4, rows: 5, time: 88, moves: 27, seed: 3301 },
  { cols: 5, rows: 4, time: 86, moves: 26, seed: 3407 },
  { cols: 4, rows: 5, time: 84, moves: 25, seed: 3511 },
  { cols: 5, rows: 4, time: 82, moves: 25, seed: 3607 },
  { cols: 4, rows: 5, time: 80, moves: 24, seed: 3701 },
  { cols: 5, rows: 4, time: 78, moves: 24, seed: 3803 },
  { cols: 4, rows: 5, time: 76, moves: 23, seed: 3907 },
  { cols: 5, rows: 4, time: 75, moves: 23, seed: 4001 },
  { cols: 6, rows: 4, time: 130, moves: 40, seed: 4111 },
  { cols: 4, rows: 6, time: 125, moves: 38, seed: 4201 },
  { cols: 6, rows: 4, time: 120, moves: 37, seed: 4301 },
  { cols: 4, rows: 6, time: 118, moves: 36, seed: 4409 },
  { cols: 6, rows: 4, time: 115, moves: 35, seed: 4507 },
  { cols: 4, rows: 6, time: 112, moves: 34, seed: 4603 },
  { cols: 6, rows: 4, time: 110, moves: 33, seed: 4703 },
  { cols: 4, rows: 6, time: 108, moves: 33, seed: 4801 },
  { cols: 6, rows: 4, time: 105, moves: 32, seed: 4903 },
  { cols: 4, rows: 6, time: 103, moves: 31, seed: 5003 },
  { cols: 6, rows: 4, time: 100, moves: 31, seed: 5101 },
  { cols: 4, rows: 6, time: 98, moves: 30, seed: 5209 },
  { cols: 6, rows: 4, time: 96, moves: 30, seed: 5303 },
  { cols: 4, rows: 6, time: 94, moves: 29, seed: 5407 },
  { cols: 6, rows: 4, time: 92, moves: 29, seed: 5501 },
  { cols: 6, rows: 5, time: 165, moves: 50, seed: 5623 },
  { cols: 5, rows: 6, time: 160, moves: 48, seed: 5701 },
  { cols: 6, rows: 5, time: 155, moves: 47, seed: 5801 },
  { cols: 5, rows: 6, time: 152, moves: 46, seed: 5903 },
  { cols: 6, rows: 5, time: 148, moves: 45, seed: 6007 },
  { cols: 5, rows: 6, time: 145, moves: 44, seed: 6101 },
  { cols: 6, rows: 5, time: 142, moves: 43, seed: 6203 },
  { cols: 5, rows: 6, time: 140, moves: 42, seed: 6301 },
  { cols: 6, rows: 5, time: 138, moves: 42, seed: 6421 },
  { cols: 5, rows: 6, time: 135, moves: 41, seed: 6521 },
  { cols: 6, rows: 5, time: 132, moves: 40, seed: 6607 },
  { cols: 5, rows: 6, time: 130, moves: 40, seed: 6701 },
  { cols: 6, rows: 5, time: 128, moves: 39, seed: 6803 },
  { cols: 5, rows: 6, time: 126, moves: 39, seed: 6907 },
  { cols: 6, rows: 5, time: 124, moves: 38, seed: 7001 },
  { cols: 6, rows: 6, time: 210, moves: 62, seed: 7103 },
  { cols: 6, rows: 6, time: 205, moves: 60, seed: 7207 },
  { cols: 6, rows: 6, time: 200, moves: 58, seed: 7307 },
  { cols: 6, rows: 6, time: 195, moves: 57, seed: 7411 },
  { cols: 6, rows: 6, time: 190, moves: 56, seed: 7507 },
  { cols: 6, rows: 6, time: 186, moves: 55, seed: 7603 },
  { cols: 6, rows: 6, time: 182, moves: 54, seed: 7703 },
  { cols: 6, rows: 6, time: 178, moves: 53, seed: 7817 },
  { cols: 6, rows: 6, time: 175, moves: 52, seed: 7901 },
  { cols: 6, rows: 6, time: 172, moves: 51, seed: 8009 },
  { cols: 6, rows: 6, time: 170, moves: 50, seed: 8101 },
  { cols: 6, rows: 6, time: 168, moves: 50, seed: 8209 },
  { cols: 6, rows: 6, time: 165, moves: 49, seed: 8311 },
  { cols: 6, rows: 6, time: 162, moves: 48, seed: 8419 },
  { cols: 6, rows: 6, time: 160, moves: 48, seed: 8513 },
  { cols: 6, rows: 6, time: 158, moves: 47, seed: 8609 },
  { cols: 6, rows: 6, time: 156, moves: 47, seed: 8707 },
  { cols: 6, rows: 6, time: 154, moves: 46, seed: 8803 },
  { cols: 6, rows: 6, time: 152, moves: 46, seed: 8923 },
  { cols: 6, rows: 6, time: 150, moves: 45, seed: 9001 },
  { cols: 6, rows: 6, time: 148, moves: 45, seed: 9103 },
  { cols: 6, rows: 6, time: 146, moves: 44, seed: 9203 },
  { cols: 6, rows: 6, time: 144, moves: 44, seed: 9311 },
  { cols: 6, rows: 6, time: 142, moves: 43, seed: 9413 },
  { cols: 6, rows: 6, time: 140, moves: 43, seed: 9511 },
  { cols: 6, rows: 6, time: 138, moves: 42, seed: 9613 },
  { cols: 6, rows: 6, time: 136, moves: 42, seed: 9719 },
  { cols: 6, rows: 6, time: 134, moves: 41, seed: 9811 },
  { cols: 6, rows: 6, time: 132, moves: 41, seed: 9901 },
  { cols: 6, rows: 6, time: 130, moves: 40, seed: 10007 },
];

export const CAMPAIGN_LEVELS = 100;

function toLevel(entry: LegacyLevel): PairsMemoryLevel {
  return {
    cols: entry.cols,
    rows: entry.rows,
    seed: entry.seed,
    time: entry.time,
    moves: entry.moves,
    objective: { type: "clear" },
    limits: { moves: entry.moves, timeSeconds: entry.time },
  };
}

function difficultyFor(index: number): number {
  const entry = LEGACY_LEVELS[index - 1];
  const cells = (entry?.cols ?? 2) * (entry?.rows ?? 2);
  return Math.max(1, Math.min(10, Math.round((cells - 4) / 3.2) + 1));
}

const GENERATOR_SIZES: ReadonlyArray<readonly [number, number]> = [
  [4, 4],
  [5, 4],
  [4, 5],
  [6, 4],
  [4, 6],
  [6, 5],
  [5, 6],
  [6, 6],
];

/** Legacy endless generator (101+): escalating boards with fair budgets. */
export function generateLevel(levelNumber: number): PairsMemoryLevel {
  const n = Math.max(101, Math.floor(levelNumber));
  const tier = n - 100;
  const size = GENERATOR_SIZES[tier % GENERATOR_SIZES.length] ?? GENERATOR_SIZES[0] ?? [4, 4];
  const [cols, rows] = size;
  const pairs = Math.floor((cols * rows) / 2);
  const extra = Math.floor(tier / GENERATOR_SIZES.length);
  const moves = Math.max(pairs + 8, Math.round(pairs * 2.4) - Math.min(extra, pairs));
  const time = Math.max(35, Math.round(pairs * 7.5) - extra * 2);
  const seed = (n * 1103515245 + 12345) >>> 0;
  return {
    cols,
    rows,
    seed,
    time,
    moves,
    objective: { type: "clear" },
    limits: { moves, timeSeconds: time },
  };
}

export const pairsMemoryCampaign: LevelCampaign<PairsMemoryLevel> = {
  gameId: "pairs-memory",
  levels: staticLevels("pairs-memory", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `pairs-memory-${index}`,
      index,
      difficulty: 10,
      data: generateLevel(index),
    };
  },
};

export function levelConfig(index: number): PairsMemoryLevel {
  return getLevel(pairsMemoryCampaign, index).data;
}
