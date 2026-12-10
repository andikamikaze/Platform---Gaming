/*
 * Pure word-search rules, line matching and the deterministic grid generator,
 * ported from Gaming/word-search.js. No Phaser, no DOM: reused by the scene,
 * the campaign validator and the unit tests.
 */

export const SIZE = 10;
export const WORD_COUNT = 6;
export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** A cell is a [row, col] pair; both are 0-based. */
export type Cell = readonly [row: number, col: number];
/** The board as SIZE row strings of SIZE uppercase letters. */
export type Grid = readonly string[];

export interface WordEntry {
  word: string;
  clue: string;
}

export interface Placement {
  word: string;
  cells: Cell[];
}

export interface GeneratedPuzzle {
  grid: string[][];
  placed: Placement[];
}

/** The eight straight directions a word may run in. */
export const DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

/** Legacy endless word pool (levels 101+). */
export const POOL: readonly string[] = [
  "MONKEY",
  "PENCIL",
  "SAILOR",
  "WIZARD",
  "TREASURE",
  "VOLCANO",
  "BUTTER",
  "PILLOW",
  "CACTUS",
  "DINNER",
  "GOLDEN",
  "MARBLE",
];

/** Curated endless pool, ported verbatim from the legacy ENDLESS_POOL. */
export const ENDLESS_POOL: readonly string[] = [
  "MONKEY", "PENCIL", "SAILOR", "WIZARD", "TREASURE", "VOLCANO", "BUTTER", "PILLOW", "CACTUS", "DINNER", "GOLDEN", "MARBLE",
  "PLANET", "ROCKET", "CASTLE", "FOREST", "SILVER", "BRIDGE", "GARDEN", "MARKET", "JUNGLE", "DESERT", "ISLAND", "RIVER",
  "THUNDER", "BREEZE", "SUNSET", "AUTUMN", "WINTER", "SPRING", "SUMMER", "BLOSSOM", "HARVEST", "MEADOW", "CANYON", "VALLEY",
  "LANTERN", "ANCHOR", "COMPASS", "VOYAGE", "PIRATE", "DRAGON", "KNIGHT", "SHIELD", "HELMET", "ARMOR", "ARROW", "BATTLE",
  "COOKIE", "COFFEE", "HONEY", "ORANGE", "BANANA", "CHERRY", "TOMATO", "PEPPER", "CARROT", "POTATO", "GINGER", "NUTMEG",
  "GUITAR", "VIOLIN", "TRUMPET", "PIANO", "DRUMS", "MELODY", "RHYTHM", "DANCER", "ARTIST", "POETRY", "CANVAS", "MUSEUM",
  "RABBIT", "TURTLE", "DOLPHIN", "PENGUIN", "GIRAFFE", "LEOPARD", "PANTHER", "EAGLE", "PARROT", "SPIDER", "BEETLE", "OCTOPUS",
  "SOCCER", "TENNIS", "HOCKEY", "BOXING", "RACING", "SKIING", "DIVING", "ARCHER", "RUNNER", "JUMPER", "CYCLING", "ROWING",
  "WINDOW", "MIRROR", "CARPET", "PILLOW", "CANDLE", "BASKET", "BOTTLE", "CAMERA", "LAPTOP", "PHONE", "TABLET", "REMOTE",
].map((word) => word.toUpperCase()).filter((word) => /^[A-Z]{3,10}$/.test(word));

/** Seeded RNG (mulberry32), identical to the legacy word-search generator. */
export function rng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = result[i];
    const b = result[j];
    if (a === undefined || b === undefined) continue;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

/** One generation attempt: place words in random directions, fill the rest. */
export function genPuzzle(
  seed: number,
  attempts = 90,
  words: readonly string[] = POOL,
  count = WORD_COUNT,
): GeneratedPuzzle {
  const random = rng(seed);
  const grid: string[][] = Array.from({ length: SIZE }, () => new Array<string>(SIZE).fill(""));
  const placed: Placement[] = [];

  for (const word of shuffle(words, random)) {
    if (placed.length >= count) break;
    let done: Cell[] | null = null;
    for (let attempt = 0; attempt < attempts && !done; attempt += 1) {
      const dir = DIRS[Math.floor(random() * DIRS.length)] ?? [0, 1];
      const [dr, dc] = dir;
      const r0 = Math.floor(random() * SIZE);
      const c0 = Math.floor(random() * SIZE);
      const r1 = r0 + dr * (word.length - 1);
      const c1 = c0 + dc * (word.length - 1);
      if (r1 < 0 || r1 >= SIZE || c1 < 0 || c1 >= SIZE) continue;
      let ok = true;
      const cells: Cell[] = [];
      for (let i = 0; i < word.length; i += 1) {
        const r = r0 + dr * i;
        const c = c0 + dc * i;
        const current = grid[r]?.[c] ?? "";
        if (current && current !== word[i]) {
          ok = false;
          break;
        }
        cells.push([r, c]);
      }
      if (ok) done = cells;
    }
    if (done) {
      done.forEach(([r, c], i) => {
        const row = grid[r];
        if (row) row[c] = word[i] ?? "";
      });
      placed.push({ word, cells: done });
    }
  }

  for (let r = 0; r < SIZE; r += 1) {
    const row = grid[r];
    if (!row) continue;
    for (let c = 0; c < SIZE; c += 1) {
      if (!row[c]) row[c] = ALPHABET[Math.floor(random() * ALPHABET.length)] ?? "A";
    }
  }
  return { grid, placed };
}

/** Validates that every placed word really reads straight in the grid. */
export function verifyPuzzle(puzzle: GeneratedPuzzle, count = WORD_COUNT): boolean {
  if (puzzle.placed.length !== count) return false;
  for (const { word, cells } of puzzle.placed) {
    if (cells.length !== word.length) return false;
    const first = cells[0];
    const last = cells[cells.length - 1];
    if (!first || !last) return false;
    const line = lineCells(first[0], first[1], last[0], last[1]);
    if (!line || line.length !== cells.length) return false;
    for (let i = 0; i < cells.length; i += 1) {
      const expected = line[i];
      const actual = cells[i];
      if (!expected || !actual || expected[0] !== actual[0] || expected[1] !== actual[1]) return false;
      if ((puzzle.grid[actual[0]]?.[actual[1]] ?? "") !== word[i]) return false;
    }
  }
  return true;
}

/**
 * Deterministic, guaranteed-solvable generator: retries with shifted seeds
 * until verifyPuzzle accepts the board (legacy behavior).
 */
export function genSolvable(seed: number, words: readonly string[] = POOL, count = WORD_COUNT): GeneratedPuzzle {
  let s = seed >>> 0;
  for (let i = 0; i < 256; i += 1) {
    const puzzle = genPuzzle(s, 90, words, count);
    if (verifyPuzzle(puzzle, count)) return puzzle;
    s = (s + 0x9e3779b9) >>> 0;
  }
  for (let i = 0; i < 64; i += 1) {
    const puzzle = genPuzzle(s, 500, words, count);
    if (verifyPuzzle(puzzle, count)) return puzzle;
    s = (s + 0x9e3779b9) >>> 0;
  }
  throw new Error("word-search: could not generate a solvable puzzle");
}

/** Cells of the straight line between two points, or null when not straight. */
export function lineCells(r1: number, c1: number, r2: number, c2: number): Cell[] | null {
  const rowSpan = Math.abs(r2 - r1);
  const colSpan = Math.abs(c2 - c1);
  if (rowSpan === 0 && colSpan === 0) return null;
  if (rowSpan !== 0 && colSpan !== 0 && rowSpan !== colSpan) return null;
  const dr = Math.sign(r2 - r1);
  const dc = Math.sign(c2 - c1);
  const length = Math.max(rowSpan, colSpan) + 1;
  const cells: Cell[] = [];
  for (let i = 0; i < length; i += 1) cells.push([r1 + dr * i, c1 + dc * i]);
  return cells;
}

export interface MatchTarget {
  word: string;
  found?: boolean;
}

/** Matches a selected line against unfound words, in either reading order. */
export function matchLine(
  grid: Grid,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  placed: readonly MatchTarget[],
): { word: string; cells: Cell[] } | null {
  const cells = lineCells(r1, c1, r2, c2);
  if (!cells) return null;
  const text = cells.map(([r, c]) => grid[r]?.[c] ?? "").join("");
  const reversed = [...text].reverse().join("");
  for (const entry of placed) {
    if (entry.found) continue;
    if (entry.word === text || entry.word === reversed) return { word: entry.word, cells };
  }
  return null;
}

/** Every straight occurrence of `word`, both directions. */
export function findWord(grid: Grid, word: string): Cell[][] {
  const found: Cell[][] = [];
  if (!word) return found;
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      for (const [dr, dc] of DIRS) {
        const endR = r + dr * (word.length - 1);
        const endC = c + dc * (word.length - 1);
        if (endR < 0 || endR >= SIZE || endC < 0 || endC >= SIZE) continue;
        let ok = true;
        const cells: Cell[] = [];
        for (let i = 0; i < word.length; i += 1) {
          const rr = r + dr * i;
          const cc = c + dc * i;
          if ((grid[rr]?.[cc] ?? "") !== word[i]) {
            ok = false;
            break;
          }
          cells.push([rr, cc]);
        }
        if (ok) found.push(cells);
      }
    }
  }
  return found;
}

export function isWordInGrid(grid: Grid, word: string): boolean {
  return findWord(grid, word).length > 0;
}

export interface WordSearchProblem {
  severity: "error" | "warning";
  code: string;
  message: string;
}

export interface WordSearchPuzzleShape {
  grid: Grid;
  words: readonly { word: string }[];
  placements: readonly Placement[];
}

/**
 * Structural checks for one level: a 10x10 A-Z grid, unique words, one valid
 * straight placement per word, and every word actually present in the grid.
 */
export function validateWordSearchPuzzle(puzzle: WordSearchPuzzleShape): WordSearchProblem[] {
  const problems: WordSearchProblem[] = [];
  const { grid, words, placements } = puzzle;

  if (!Array.isArray(grid) || grid.length !== SIZE) {
    problems.push({
      severity: "error",
      code: "word-search/rows",
      message: `Expected ${SIZE} rows, got ${Array.isArray(grid) ? grid.length : "none"}.`,
    });
    return problems;
  }
  grid.forEach((row, index) => {
    if (typeof row !== "string" || row.length !== SIZE) {
      problems.push({
        severity: "error",
        code: "word-search/row-width",
        message: `Row ${index + 1} must be ${SIZE} characters.`,
      });
    } else if (!/^[A-Z]+$/.test(row)) {
      problems.push({
        severity: "error",
        code: "word-search/row-chars",
        message: `Row ${index + 1} may only contain A-Z.`,
      });
    }
  });

  if (!Array.isArray(words) || words.length === 0) {
    problems.push({ severity: "error", code: "word-search/words", message: "The level has no words." });
  }
  const seen = new Set<string>();
  for (const entry of words) {
    const word = entry.word;
    if (typeof word !== "string" || !/^[A-Z]{2,}$/.test(word)) {
      problems.push({
        severity: "error",
        code: "word-search/word",
        message: `Invalid word "${String(word)}".`,
      });
      continue;
    }
    if (seen.has(word)) {
      problems.push({ severity: "error", code: "word-search/duplicate-word", message: `Duplicate word ${word}.` });
    }
    seen.add(word);
  }

  const placementWords = new Set<string>();
  for (const placement of placements) {
    const { word, cells } = placement;
    if (!seen.has(word)) {
      problems.push({
        severity: "error",
        code: "word-search/placement-word",
        message: `Placement ${word} is not in the word list.`,
      });
    }
    if (placementWords.has(word)) {
      problems.push({
        severity: "error",
        code: "word-search/duplicate-placement",
        message: `Word ${word} has more than one placement.`,
      });
    }
    placementWords.add(word);
    if (!Array.isArray(cells) || cells.length !== word.length) {
      problems.push({
        severity: "error",
        code: "word-search/placement-length",
        message: `Placement ${word} must have ${word.length} cells.`,
      });
      continue;
    }
    const first = cells[0];
    const last = cells[cells.length - 1];
    if (!first || !last) {
      problems.push({
        severity: "error",
        code: "word-search/placement-cells",
        message: `Placement ${word} has no cells.`,
      });
      continue;
    }
    const line = lineCells(first[0], first[1], last[0], last[1]);
    if (!line || line.length !== cells.length) {
      problems.push({
        severity: "error",
        code: "word-search/placement-line",
        message: `Placement ${word} is not a straight line.`,
      });
      continue;
    }
    for (let i = 0; i < cells.length; i += 1) {
      const cell = cells[i];
      const expected = line[i];
      if (!cell || !expected || cell[0] !== expected[0] || cell[1] !== expected[1]) {
        problems.push({
          severity: "error",
          code: "word-search/placement-gap",
          message: `Placement ${word} is not contiguous at cell ${i}.`,
        });
        break;
      }
      const [r, c] = cell;
      if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) {
        problems.push({
          severity: "error",
          code: "word-search/placement-bounds",
          message: `Placement ${word} leaves the grid at ${r},${c}.`,
        });
        break;
      }
      const letter = grid[r]?.[c] ?? "";
      if (letter !== word[i]) {
        problems.push({
          severity: "error",
          code: "word-search/placement-letter",
          message: `Placement ${word} expects ${word[i]} at ${r},${c} but the grid has ${letter || "nothing"}.`,
        });
        break;
      }
    }
  }

  for (const entry of words) {
    const word = entry.word;
    if (!/^[A-Z]{2,}$/.test(word)) continue;
    if (!placementWords.has(word)) {
      problems.push({
        severity: "error",
        code: "word-search/missing-placement",
        message: `Word ${word} has no placement.`,
      });
    }
    if (!isWordInGrid(grid, word)) {
      problems.push({
        severity: "error",
        code: "word-search/missing-in-grid",
        message: `Word ${word} is not present in the grid.`,
      });
    }
  }

  return problems;
}
