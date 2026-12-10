/*
 * Reference puzzle campaign used by the level-system tests: a 3x3 sliding
 * puzzle with a parity solver. It doubles as the pattern for real games.
 */
import { staticLevels } from "../campaign";
import { type GridBoard, type PuzzleLevelData, validatePuzzleLevel } from "../categories/puzzle";
import type { LevelCampaign, LevelValidator } from "../types";

const SIZE = 3;
const TILE_COUNT = SIZE * SIZE;

export interface SlidingPuzzleData extends PuzzleLevelData {
  board: GridBoard;
  objective: { type: "solve" };
}

function mulberry32(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function neighbors(index: number): number[] {
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  const result: number[] = [];
  if (row > 0) result.push(index - SIZE);
  if (row < SIZE - 1) result.push(index + SIZE);
  if (col > 0) result.push(index - 1);
  if (col < SIZE - 1) result.push(index + 1);
  return result;
}

/** Deterministic shuffle from the solved board, so every board is solvable. */
function shuffledBoard(seed: number, moves: number): GridBoard {
  const cells = ["1", "2", "3", "4", "5", "6", "7", "8", ""];
  const random = mulberry32(seed);
  let blank = cells.length - 1;

  for (let step = 0; step < moves; step += 1) {
    const options = neighbors(blank);
    const next = options[Math.floor(random() * options.length)];
    if (next === undefined) continue;
    const tile = cells[next];
    const empty = cells[blank];
    if (tile === undefined || empty === undefined) continue;
    cells[next] = empty;
    cells[blank] = tile;
    blank = next;
  }

  return { rows: SIZE, cols: SIZE, cells };
}

/** Standard sliding-puzzle parity rule. */
export function isSolvable(cells: readonly string[]): boolean {
  const tiles = cells.filter((cell) => cell !== "").map((cell) => Number(cell));
  if (tiles.some((tile) => !Number.isInteger(tile))) return false;

  let inversions = 0;
  for (let i = 0; i < tiles.length; i += 1) {
    for (let j = i + 1; j < tiles.length; j += 1) {
      if ((tiles[i] ?? 0) > (tiles[j] ?? 0)) inversions += 1;
    }
  }

  const blank = cells.indexOf("");
  const blankRowFromBottom = SIZE - Math.floor(blank / SIZE);
  return SIZE % 2 === 1
    ? inversions % 2 === 0
    : (inversions + blankRowFromBottom) % 2 === 1;
}

const LEVEL_DATA: SlidingPuzzleData[] = Array.from({ length: 100 }, (_, position) => {
  const index = position + 1;
  return {
    board: shuffledBoard(index * 7919, 8 + index * 2),
    objective: { type: "solve" },
    limits: { moves: 40 + index * 2 },
  };
});

export const slidingPuzzleCampaign: LevelCampaign<SlidingPuzzleData> = {
  gameId: "sliding-puzzle",
  levels: staticLevels("sliding-puzzle", LEVEL_DATA, {
    difficulty: (index) => Math.min(10, 1 + Math.floor(index / 10)),
  }),
  generate(index) {
    return {
      id: `sliding-puzzle-${index}`,
      index,
      difficulty: 10,
      data: {
        board: shuffledBoard(index * 104729, 60 + (index % 40)),
        objective: { type: "solve" },
        limits: { moves: 120 },
      },
    };
  },
};

export const slidingPuzzleValidator: LevelValidator<SlidingPuzzleData> = {
  validate(level) {
    const problems = validatePuzzleLevel(level);
    const expected = ["", ...Array.from({ length: TILE_COUNT - 1 }, (_, i) => String(i + 1))].sort();
    const actual = [...level.data.board.cells].sort();
    if (actual.join("|") !== expected.join("|")) {
      problems.push({
        severity: "error",
        code: "sliding/permutation",
        message: "Board must contain 1-8 and exactly one empty cell.",
      });
    }
    return problems;
  },
  isSolvable: (level) => isSolvable(level.data.board.cells),
};
