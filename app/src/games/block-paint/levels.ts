/*
 * Campaign data for Block Paint. Levels 1-100 are the handcrafted boards
 * ported verbatim from Gaming/block-paint.js; 101+ reuses the legacy
 * deterministic endless generator (seeded RNG, solvability checked by BFS).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { type BlockPaintBoard, boardFromSpec, generateEndlessLevel } from "./logic";

export interface BlockPaintLevel extends PuzzleLevelData, BlockPaintBoard {}

interface LegacyLevel {
  id: number;
  w: number;
  h: number;
  start: [number, number];
  walls: [number, number][];
}

/* Ported verbatim from Gaming/block-paint.js (id is the array position + 1). */
const LEGACY_LEVELS: LegacyLevel[] = [
  { id: 1, w: 4, h: 4, start: [1, 1], walls: [[3, 0]] },
  { id: 2, w: 4, h: 4, start: [1, 1], walls: [[3, 3]] },
  { id: 3, w: 4, h: 4, start: [1, 0], walls: [[3, 0]] },
  { id: 4, w: 4, h: 4, start: [2, 2], walls: [[0, 0]] },
  { id: 5, w: 4, h: 4, start: [1, 2], walls: [[0, 0], [2, 1]] },
  { id: 6, w: 4, h: 4, start: [1, 3], walls: [[1, 0], [3, 2]] },
  { id: 7, w: 4, h: 4, start: [2, 1], walls: [[2, 2], [1, 2]] },
  { id: 8, w: 4, h: 4, start: [3, 1], walls: [[0, 0], [0, 3]] },
  { id: 9, w: 4, h: 4, start: [2, 2], walls: [[2, 1], [0, 0], [2, 3]] },
  { id: 10, w: 4, h: 4, start: [2, 2], walls: [[3, 1], [0, 3], [1, 1]] },
  { id: 11, w: 4, h: 4, start: [3, 2], walls: [[3, 0], [2, 3]] },
  { id: 12, w: 4, h: 4, start: [0, 2], walls: [[3, 0], [1, 1]] },
  { id: 13, w: 4, h: 4, start: [2, 3], walls: [[3, 0], [1, 2]] },
  { id: 14, w: 4, h: 4, start: [0, 0], walls: [[2, 0], [0, 1], [3, 0]] },
  { id: 15, w: 4, h: 4, start: [3, 3], walls: [[1, 3], [3, 1], [1, 1]] },
  { id: 16, w: 4, h: 5, start: [0, 4], walls: [[0, 3], [3, 1], [3, 2]] },
  { id: 17, w: 4, h: 5, start: [2, 3], walls: [[1, 0], [0, 0], [3, 0], [0, 1]] },
  { id: 18, w: 4, h: 5, start: [1, 4], walls: [[3, 4], [0, 0], [3, 0], [1, 2]] },
  { id: 19, w: 4, h: 5, start: [2, 1], walls: [[2, 4], [3, 0], [2, 3], [2, 0]] },
  { id: 20, w: 4, h: 5, start: [0, 2], walls: [[2, 3], [2, 2], [0, 0], [2, 1], [1, 3]] },
  { id: 21, w: 4, h: 5, start: [2, 3], walls: [[3, 2], [0, 0]] },
  { id: 22, w: 5, h: 4, start: [0, 1], walls: [[0, 0], [4, 3]] },
  { id: 23, w: 4, h: 5, start: [1, 1], walls: [[3, 3], [3, 4]] },
  { id: 24, w: 5, h: 4, start: [2, 2], walls: [[3, 0], [0, 0], [3, 2]] },
  { id: 25, w: 4, h: 5, start: [1, 2], walls: [[3, 0], [0, 3], [3, 3]] },
  { id: 26, w: 5, h: 4, start: [1, 2], walls: [[4, 2], [0, 2], [3, 0]] },
  { id: 27, w: 4, h: 5, start: [2, 3], walls: [[1, 2], [1, 3], [0, 2], [1, 1]] },
  { id: 28, w: 5, h: 4, start: [4, 2], walls: [[0, 2], [1, 2], [0, 3], [4, 3]] },
  { id: 29, w: 4, h: 5, start: [2, 2], walls: [[3, 1], [1, 4], [2, 0], [3, 0]] },
  { id: 30, w: 5, h: 4, start: [0, 2], walls: [[1, 2], [1, 3], [1, 0], [0, 0], [3, 2]] },
  { id: 31, w: 5, h: 5, start: [1, 3], walls: [[3, 1], [0, 2], [4, 3]] },
  { id: 32, w: 5, h: 5, start: [3, 1], walls: [[2, 3], [1, 1], [2, 4]] },
  { id: 33, w: 5, h: 5, start: [4, 3], walls: [[0, 0], [2, 4], [1, 3]] },
  { id: 34, w: 5, h: 5, start: [3, 0], walls: [[0, 2], [2, 4], [4, 3]] },
  { id: 35, w: 5, h: 5, start: [2, 1], walls: [[2, 0], [1, 2], [3, 0], [2, 4]] },
  { id: 36, w: 5, h: 5, start: [3, 4], walls: [[2, 1], [3, 3], [3, 1], [0, 2]] },
  { id: 37, w: 5, h: 5, start: [1, 4], walls: [[4, 1], [4, 4], [0, 2], [1, 0]] },
  { id: 38, w: 5, h: 5, start: [2, 1], walls: [[4, 0], [3, 4], [2, 3], [0, 1]] },
  { id: 39, w: 5, h: 5, start: [3, 3], walls: [[4, 1], [0, 4], [1, 0], [0, 3], [3, 4]] },
  { id: 40, w: 5, h: 5, start: [2, 4], walls: [[4, 4], [0, 0], [2, 2], [2, 1], [1, 3]] },
  { id: 41, w: 5, h: 5, start: [4, 2], walls: [[0, 4], [1, 0], [2, 2], [4, 4], [4, 1]] },
  { id: 42, w: 5, h: 5, start: [2, 0], walls: [[0, 0], [2, 4], [4, 0], [4, 3], [1, 4]] },
  { id: 43, w: 5, h: 5, start: [2, 0], walls: [[2, 3], [4, 0], [3, 4], [4, 1], [1, 3], [0, 0]] },
  { id: 44, w: 5, h: 5, start: [1, 3], walls: [[1, 0], [4, 3], [1, 1], [0, 0], [0, 3], [3, 1]] },
  { id: 45, w: 5, h: 5, start: [4, 1], walls: [[2, 2], [2, 3], [1, 2], [2, 0], [1, 4], [1, 3]] },
  { id: 46, w: 5, h: 5, start: [3, 3], walls: [[2, 1], [1, 3], [2, 0], [0, 3]] },
  { id: 47, w: 5, h: 5, start: [4, 0], walls: [[3, 0], [2, 4], [1, 1], [3, 1]] },
  { id: 48, w: 5, h: 5, start: [1, 4], walls: [[2, 2], [2, 3], [1, 2], [2, 0]] },
  { id: 49, w: 5, h: 5, start: [2, 0], walls: [[3, 4], [4, 0], [3, 3], [2, 4]] },
  { id: 50, w: 5, h: 5, start: [3, 2], walls: [[1, 2], [4, 4], [2, 0], [4, 3], [1, 3]] },
  { id: 51, w: 5, h: 5, start: [0, 2], walls: [[2, 0], [4, 3], [3, 1], [1, 4], [4, 4]] },
  { id: 52, w: 5, h: 5, start: [4, 0], walls: [[0, 2], [2, 3], [3, 2], [4, 2], [3, 1]] },
  { id: 53, w: 5, h: 5, start: [0, 2], walls: [[4, 1], [2, 1], [0, 4], [4, 3], [1, 1]] },
  { id: 54, w: 5, h: 5, start: [4, 2], walls: [[1, 4], [1, 1], [3, 0], [0, 4], [0, 0], [4, 3]] },
  { id: 55, w: 5, h: 5, start: [0, 3], walls: [[4, 0], [0, 4], [2, 2], [1, 1], [3, 2], [0, 2]] },
  { id: 56, w: 5, h: 5, start: [2, 3], walls: [[2, 2], [4, 1], [1, 1], [1, 2], [1, 0], [3, 4]] },
  { id: 57, w: 5, h: 5, start: [4, 4], walls: [[1, 0], [2, 3], [3, 2], [0, 2], [4, 3], [3, 3]] },
  { id: 58, w: 5, h: 5, start: [3, 1], walls: [[2, 2], [0, 3], [1, 2], [4, 4], [2, 3], [0, 4], [4, 0]] },
  { id: 59, w: 5, h: 5, start: [1, 2], walls: [[3, 4], [2, 0], [1, 1], [0, 3], [3, 1], [3, 3], [0, 4]] },
  { id: 60, w: 5, h: 5, start: [0, 3], walls: [[4, 0], [4, 1], [0, 2], [4, 4], [1, 2], [1, 3], [3, 2]] },
  { id: 61, w: 5, h: 6, start: [1, 3], walls: [[2, 0], [1, 2], [2, 2], [1, 4], [3, 5], [4, 2]] },
  { id: 62, w: 5, h: 5, start: [0, 3], walls: [[2, 3], [3, 1], [3, 3], [3, 0], [4, 0]] },
  { id: 63, w: 5, h: 5, start: [4, 0], walls: [[4, 3], [1, 2], [1, 1], [0, 1], [0, 4]] },
  { id: 64, w: 5, h: 6, start: [4, 4], walls: [[3, 5], [2, 0], [2, 1], [3, 3], [0, 2], [2, 4]] },
  { id: 65, w: 5, h: 5, start: [2, 4], walls: [[1, 2], [4, 1], [2, 2], [0, 0], [1, 3], [3, 2]] },
  { id: 66, w: 5, h: 5, start: [3, 1], walls: [[3, 0], [0, 0], [2, 1], [0, 1], [0, 4], [4, 3]] },
  { id: 67, w: 5, h: 6, start: [3, 1], walls: [[3, 3], [4, 5], [4, 1], [4, 0], [1, 3], [1, 4]] },
  { id: 68, w: 5, h: 5, start: [4, 3], walls: [[0, 1], [1, 2], [0, 0], [4, 4], [4, 1], [3, 1]] },
  { id: 69, w: 5, h: 5, start: [1, 2], walls: [[4, 0], [3, 3], [3, 4], [0, 4], [0, 3], [2, 3], [0, 2]] },
  { id: 70, w: 5, h: 6, start: [4, 3], walls: [[1, 5], [2, 1], [2, 0], [2, 2], [4, 0], [1, 0], [0, 0]] },
  { id: 71, w: 5, h: 5, start: [4, 2], walls: [[1, 3], [1, 1], [4, 4], [3, 0], [0, 4], [4, 0], [3, 3]] },
  { id: 72, w: 5, h: 5, start: [2, 1], walls: [[4, 4], [0, 3], [3, 4], [4, 3], [1, 1], [2, 4], [1, 2]] },
  { id: 73, w: 5, h: 6, start: [2, 5], walls: [[4, 2], [2, 1], [2, 2], [2, 0], [4, 0], [4, 5], [0, 0], [3, 0]] },
  { id: 74, w: 5, h: 5, start: [1, 2], walls: [[2, 2], [3, 2], [1, 4], [0, 4], [4, 2], [0, 0], [2, 0], [1, 0]] },
  { id: 75, w: 5, h: 5, start: [2, 3], walls: [[3, 3], [0, 4], [4, 4], [4, 0], [2, 2], [3, 4], [2, 1], [0, 1]] },
  { id: 76, w: 5, h: 6, start: [4, 5], walls: [[2, 0], [0, 4], [0, 3], [3, 2], [3, 4], [1, 4]] },
  { id: 77, w: 6, h: 5, start: [3, 3], walls: [[5, 4], [4, 2], [0, 2], [2, 3], [2, 2], [3, 2]] },
  { id: 78, w: 5, h: 6, start: [0, 1], walls: [[3, 2], [2, 4], [3, 1], [0, 5], [2, 5], [4, 5]] },
  { id: 79, w: 6, h: 5, start: [3, 2], walls: [[5, 2], [2, 4], [0, 2], [0, 1], [2, 1], [4, 2]] },
  { id: 80, w: 5, h: 6, start: [0, 4], walls: [[0, 0], [3, 2], [4, 1], [4, 5], [1, 4], [1, 5], [1, 3]] },
  { id: 81, w: 6, h: 5, start: [1, 1], walls: [[1, 4], [2, 1], [5, 2], [0, 3], [0, 4], [1, 3], [1, 2]] },
  { id: 82, w: 5, h: 6, start: [3, 2], walls: [[0, 0], [2, 4], [2, 5], [3, 1], [2, 2], [0, 4], [4, 4]] },
  { id: 83, w: 6, h: 5, start: [0, 4], walls: [[5, 4], [1, 1], [2, 3], [3, 3], [0, 2], [5, 0], [4, 4]] },
  { id: 84, w: 5, h: 6, start: [1, 4], walls: [[0, 1], [0, 5], [1, 5], [4, 5], [4, 3], [3, 2], [0, 0], [4, 0]] },
  { id: 85, w: 6, h: 5, start: [5, 0], walls: [[4, 3], [2, 3], [0, 4], [2, 1], [3, 0], [5, 1], [2, 2], [0, 3]] },
  { id: 86, w: 5, h: 6, start: [2, 4], walls: [[3, 5], [0, 1], [0, 0], [2, 3], [4, 0], [4, 3], [3, 0], [3, 3]] },
  { id: 87, w: 6, h: 5, start: [3, 2], walls: [[2, 3], [3, 0], [4, 0], [0, 0], [2, 4], [5, 0], [4, 3], [5, 3]] },
  { id: 88, w: 5, h: 6, start: [3, 2], walls: [[1, 0], [4, 0], [0, 5], [3, 3], [0, 4], [3, 5], [0, 0], [3, 4], [4, 5]] },
  { id: 89, w: 6, h: 5, start: [0, 2], walls: [[4, 3], [3, 4], [0, 4], [4, 4], [1, 4], [2, 2], [3, 3], [2, 0], [1, 2]] },
  { id: 90, w: 5, h: 6, start: [4, 1], walls: [[4, 4], [3, 3], [2, 2], [2, 3], [0, 2], [4, 0], [0, 1], [3, 2], [0, 3]] },
  { id: 91, w: 6, h: 5, start: [2, 0], walls: [[4, 0], [4, 1], [5, 4], [0, 0], [0, 4], [5, 0], [3, 2]] },
  { id: 92, w: 5, h: 6, start: [3, 2], walls: [[0, 3], [4, 1], [3, 3], [4, 3], [0, 0], [3, 4], [3, 1]] },
  { id: 93, w: 6, h: 5, start: [1, 3], walls: [[4, 0], [0, 4], [5, 4], [0, 1], [2, 1], [3, 0], [0, 0]] },
  { id: 94, w: 5, h: 6, start: [0, 1], walls: [[0, 5], [1, 5], [2, 5], [4, 0], [4, 4], [3, 3], [2, 3], [0, 2]] },
  { id: 95, w: 6, h: 5, start: [1, 3], walls: [[5, 4], [1, 1], [5, 2], [5, 3], [0, 1], [1, 2], [2, 2], [4, 4]] },
  { id: 96, w: 5, h: 6, start: [3, 1], walls: [[4, 0], [3, 3], [1, 3], [4, 5], [2, 2], [4, 1], [1, 2], [1, 4]] },
  { id: 97, w: 6, h: 5, start: [2, 3], walls: [[5, 2], [3, 0], [0, 0], [5, 3], [4, 0], [5, 4], [4, 3], [4, 4], [4, 2]] },
  { id: 98, w: 5, h: 6, start: [1, 1], walls: [[4, 2], [4, 4], [0, 0], [0, 3], [1, 4], [4, 3], [1, 0], [4, 5], [3, 5]] },
  { id: 99, w: 6, h: 5, start: [2, 3], walls: [[4, 4], [5, 0], [0, 2], [1, 2], [5, 4], [0, 4], [5, 3], [3, 3], [0, 3]] },
  { id: 100, w: 5, h: 6, start: [0, 5], walls: [[2, 1], [1, 4], [1, 2], [0, 3], [0, 4], [2, 2], [3, 1], [0, 2], [4, 3], [1, 1]] },
];

export const CAMPAIGN_LEVELS = LEGACY_LEVELS.length;

function toLevel(entry: LegacyLevel): BlockPaintLevel {
  const board = boardFromSpec({
    width: entry.w,
    height: entry.h,
    start: { x: entry.start[0] ?? 0, y: entry.start[1] ?? 0 },
    walls: entry.walls.map(([x, y]) => ({ x: x ?? 0, y: y ?? 0 })),
  });
  return { ...board, objective: { type: "clear" } };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/* Legacy caches endless levels; generation is deterministic either way. */
const endlessCache = new Map<number, BlockPaintLevel>();

export const blockPaintCampaign: LevelCampaign<BlockPaintLevel> = {
  gameId: "block-paint",
  levels: staticLevels("block-paint", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    let data = endlessCache.get(index);
    if (!data) {
      data = { ...generateEndlessLevel(index), objective: { type: "clear" } };
      endlessCache.set(index, data);
    }
    return { id: `block-paint-${index}`, index, difficulty: 10, data };
  },
};

export function levelConfig(index: number): BlockPaintLevel {
  return getLevel(blockPaintCampaign, index).data;
}
