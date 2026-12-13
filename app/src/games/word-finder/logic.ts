/*
 * Pure Word Finder rules: wheel matching, crossword grid checks, the grid
 * solver and the deterministic endless level generator. No Phaser, no DOM:
 * shared by the scene, the campaign validator and the unit tests.
 */
import { DICTIONARY, isDictionaryWord, sortedLetters, wordRank, wordsFromLetters } from "./words";

export const MIN_WORD_LENGTH = 3;
export const MIN_WHEEL = 3;
export const MAX_WHEEL = 7;
export const MAX_GRID = 11;
export const CAMPAIGN_LEVELS = 100;

/** One playable level: a letter wheel plus the crossword it fills. */
export interface WordFinderLevelData {
  /** 3-7 lowercase wheel letters in wheel order (duplicates allowed). */
  letters: string;
  /** Crossword rows of A-Z letters or "#" blocks, tightly cropped. */
  grid: string[];
  /** Target words, uppercase, longest first. */
  words: string[];
}

export interface WordFinderProblem {
  severity: "error" | "warning";
  code: string;
  message: string;
}

export interface GridRun {
  dir: "across" | "down";
  cells: ReadonlyArray<readonly [number, number]>;
  length: number;
  text: string;
}

/* --------------------------------- wheel --------------------------------- */

/** Letter -> how many times the wheel provides it. */
export function wheelCounts(letters: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const ch of letters) counts.set(ch, (counts.get(ch) ?? 0) + 1);
  return counts;
}

/** True when `word` can be spelled without reusing a wheel letter. */
export function canBuildWord(word: string, letters: string): boolean {
  const counts = wheelCounts(letters);
  for (const ch of word.toLowerCase()) {
    const left = counts.get(ch) ?? 0;
    if (left <= 0) return false;
    counts.set(ch, left - 1);
  }
  return true;
}

export function targetSet(level: WordFinderLevelData): Set<string> {
  return new Set(level.words.map((word) => word.toUpperCase()));
}

/** Dictionary words the wheel can spell that are not targets (lowercase). */
export function bonusWords(level: WordFinderLevelData): string[] {
  const targets = targetSet(level);
  return wordsFromLetters(level.letters).filter(
    (word) => word.length >= MIN_WORD_LENGTH && word.length <= level.letters.length && !targets.has(word.toUpperCase()),
  );
}

/* --------------------------------- grid ---------------------------------- */

export function gridWidth(rows: readonly string[]): number {
  return rows[0]?.length ?? 0;
}

export function isLetterCell(rows: readonly string[], row: number, col: number): boolean {
  const cell = rows[row]?.[col];
  return cell !== undefined && cell !== "#";
}

/** Every maximal horizontal and vertical run of two or more cells. */
export function gridRuns(rows: readonly string[]): GridRun[] {
  const height = rows.length;
  const width = gridWidth(rows);
  const runs: GridRun[] = [];

  const add = (dir: GridRun["dir"], cells: Array<readonly [number, number]>): void => {
    const text = cells.map(([r, c]) => rows[r]?.[c] ?? "").join("");
    runs.push({ dir, cells, length: cells.length, text });
  };

  for (let row = 0; row < height; row += 1) {
    let start = -1;
    for (let col = 0; col <= width; col += 1) {
      const letter = col < width && isLetterCell(rows, row, col);
      if (letter && start < 0) start = col;
      if (!letter && start >= 0) {
        if (col - start >= 2) {
          const cells: Array<readonly [number, number]> = [];
          for (let x = start; x < col; x += 1) cells.push([row, x]);
          add("across", cells);
        }
        start = -1;
      }
    }
  }

  for (let col = 0; col < width; col += 1) {
    let start = -1;
    for (let row = 0; row <= height; row += 1) {
      const letter = row < height && isLetterCell(rows, row, col);
      if (letter && start < 0) start = row;
      if (!letter && start >= 0) {
        if (row - start >= 2) {
          const cells: Array<readonly [number, number]> = [];
          for (let y = start; y < row; y += 1) cells.push([y, col]);
          add("down", cells);
        }
        start = -1;
      }
    }
  }

  return runs;
}

/** Target word -> flat cell indexes (row-major) it fills. */
export function wordCells(level: WordFinderLevelData): Map<string, number[]> {
  const width = gridWidth(level.grid);
  const targets = targetSet(level);
  const map = new Map<string, number[]>();
  for (const run of gridRuns(level.grid)) {
    if (targets.has(run.text) && !map.has(run.text)) {
      map.set(run.text, run.cells.map(([row, col]) => row * width + col));
    }
  }
  return map;
}

function isConnected(rows: readonly string[]): boolean {
  const height = rows.length;
  const width = gridWidth(rows);
  let start: readonly [number, number] | null = null;
  let total = 0;
  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      if (!isLetterCell(rows, row, col)) continue;
      total += 1;
      start ??= [row, col];
    }
  }
  if (!start) return false;
  const seen = new Set<string>([`${start[0]},${start[1]}`]);
  const queue: Array<readonly [number, number]> = [start];
  while (queue.length) {
    const cell = queue.pop();
    if (!cell) continue;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const row = cell[0] + dr;
      const col = cell[1] + dc;
      if (!isLetterCell(rows, row, col)) continue;
      const key = `${row},${col}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push([row, col]);
    }
  }
  return seen.size === total;
}

/* ------------------------------ validation ------------------------------- */

/** Structural checks for one level: wheel, grid, targets and their crossings. */
export function validateWordFinderLevel(level: WordFinderLevelData): WordFinderProblem[] {
  const problems: WordFinderProblem[] = [];
  const error = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (!/^[a-z]{3,7}$/.test(level.letters)) {
    error("word-finder/letters", `The wheel must be 3-7 lowercase letters, got "${level.letters}".`);
  }

  const rows = level.grid;
  if (!Array.isArray(rows) || rows.length === 0) {
    error("word-finder/grid", "The grid is empty.");
    return problems;
  }
  const width = gridWidth(rows);
  if (width < 2 || rows.length < 2) error("word-finder/grid-size", "The grid must be at least 2x2.");
  if (width > MAX_GRID || rows.length > MAX_GRID) {
    error("word-finder/grid-size", `The grid must fit in ${MAX_GRID}x${MAX_GRID}.`);
  }
  rows.forEach((row, index) => {
    if (row.length !== width) error("word-finder/row-width", `Row ${index + 1} has width ${row.length}, expected ${width}.`);
    if (!/^[A-Z#]+$/.test(row)) error("word-finder/row-chars", `Row ${index + 1} may only contain A-Z or #.`);
  });
  if (rows.some((row) => row.length !== width)) return problems;

  const words = level.words;
  if (words.length < 2) error("word-finder/word-count", "A level needs at least two target words.");
  if (new Set(words).size !== words.length) error("word-finder/duplicate-word", "Target words must be unique.");
  for (const word of words) {
    if (!/^[A-Z]{3,}$/.test(word)) {
      error("word-finder/word", `Invalid target "${word}".`);
      continue;
    }
    if (!canBuildWord(word, level.letters)) {
      error("word-finder/word-wheel", `Target "${word}" cannot be built from "${level.letters}".`);
    }
    if (!isDictionaryWord(word)) {
      error("word-finder/word-dictionary", `Target "${word}" is not in the dictionary.`);
    }
  }

  const targets = targetSet(level);
  const runs = gridRuns(rows);
  for (const run of runs) {
    if (!targets.has(run.text)) {
      error("word-finder/run", `Grid run "${run.text}" is not a target word.`);
    }
  }
  for (const word of words) {
    const matches = runs.filter((run) => run.text === word).length;
    if (matches !== 1) error("word-finder/target-run", `Target "${word}" appears ${matches} times in the grid.`);
  }

  const covered = new Set<string>();
  for (const run of runs) for (const [row, col] of run.cells) covered.add(`${row},${col}`);
  for (let row = 0; row < rows.length; row += 1) {
    for (let col = 0; col < width; col += 1) {
      if (isLetterCell(rows, row, col) && !covered.has(`${row},${col}`)) {
        error("word-finder/cover", `Cell ${row + 1},${col + 1} belongs to no target word.`);
      }
    }
  }

  if (!isConnected(rows)) error("word-finder/connected", "The grid is not connected.");
  const borderEmpty =
    rows[0]?.split("").every((ch) => ch === "#") ||
    rows[rows.length - 1]?.split("").every((ch) => ch === "#") ||
    rows.every((row) => row[0] === "#") ||
    rows.every((row) => row[width - 1] === "#");
  if (borderEmpty) error("word-finder/crop", "The grid is not tightly cropped.");

  return problems;
}

/* --------------------------------- solver -------------------------------- */

/**
 * Fills the grid shape with distinct dictionary words buildable from the
 * wheel. Returns up to `limit` solutions as one word per run, or [] when the
 * shape cannot be filled.
 */
export function solveGrid(level: WordFinderLevelData, limit = 1): string[][] {
  const runs = gridRuns(level.grid);
  if (!runs.length) return [];
  const byLength = new Map<number, string[]>();
  for (const word of wordsFromLetters(level.letters)) {
    const list = byLength.get(word.length);
    if (list) list.push(word);
    else byLength.set(word.length, [word]);
  }
  const slots = runs.map((run) => ({ cells: run.cells, candidates: byLength.get(run.length) ?? [] }));
  if (slots.some((slot) => slot.candidates.length === 0)) return [];

  const letters = level.grid.map((row) => new Array<string>(row.length).fill(""));
  const used = new Set<string>();
  const solutions: string[][] = [];
  const words: string[] = [];

  const search = (remaining: number[]): void => {
    if (solutions.length >= limit) return;
    if (!remaining.length) {
      solutions.push([...words]);
      return;
    }
    let best = -1;
    let bestOptions: string[] = [];
    for (const slotIndex of remaining) {
      const slot = slots[slotIndex];
      if (!slot) continue;
      const options = slot.candidates.filter((word) => {
        if (used.has(word)) return false;
        for (let k = 0; k < slot.cells.length; k += 1) {
          const cell = slot.cells[k];
          if (!cell) continue;
          const current = letters[cell[0]]?.[cell[1]] ?? "";
          if (current && current !== word[k]) return false;
        }
        return true;
      });
      if (!bestOptions.length || options.length < bestOptions.length) {
        best = slotIndex;
        bestOptions = options;
      }
      if (!options.length) break;
    }
    if (best < 0 || !bestOptions.length) return;
    const slot = slots[best];
    if (!slot) return;
    const rest = remaining.filter((slotIndex) => slotIndex !== best);
    for (const word of bestOptions) {
      const previous: string[] = [];
      slot.cells.forEach(([row, col], position) => {
        previous.push(letters[row]?.[col] ?? "");
        const line = letters[row];
        if (line) line[col] = word[position] ?? "";
      });
      used.add(word);
      words.push(word);
      search(rest);
      words.pop();
      used.delete(word);
      slot.cells.forEach(([row, col], position) => {
        const line = letters[row];
        if (line) line[col] = previous[position] ?? "";
      });
      if (solutions.length >= limit) return;
    }
  };

  search(slots.map((_, index) => index));
  return solutions;
}

/** True when the targets form a consistent, connected, wheel-buildable grid. */
export function isSolvableLevel(level: WordFinderLevelData): boolean {
  const problems = validateWordFinderLevel(level);
  if (problems.some((problem) => problem.severity === "error")) return false;
  return solveGrid(level, 1).length > 0;
}

/* -------------------------------- random --------------------------------- */

/** Seeded RNG (mulberry32): every level is reproducible from its index. */
export function createSeededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWith<T>(items: readonly T[], random: () => number): T[] {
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

/* ------------------------------- generator ------------------------------- */

const WORK_SIZE = 15;
const COMMON_RANK = 12000;
const TARGET_RANK = 8000;
const MIN_TARGET_RANK = 400;
const MAX_ATTEMPTS = 400;

/** Valid dictionary entries that make poor targets (names, slang, interjections). */
const WEAK_TARGETS = new Set(
  `pam wha yah takin heil lucifer meth puke hong lang bam ciao gosh arse patsy feces
   aids hank hale dale dean earl alec carl mac padre vicar dame bro`
    .split(/\s+/)
    .filter(Boolean),
);

export interface LevelShape {
  wheelSize: number;
  targetCount: number;
}

/** Difficulty ramp for the 100 static levels; endless levels cycle 5-7 letters. */
export function levelShape(index: number): LevelShape {
  if (index > CAMPAIGN_LEVELS) {
    return { wheelSize: 5 + (index % 3), targetCount: 3 + (index % 4) };
  }
  let wheelSize: number;
  if (index <= 3) wheelSize = 3;
  else if (index <= 12) wheelSize = 4;
  else if (index <= 32) wheelSize = 5;
  else if (index <= 62) wheelSize = 6;
  else wheelSize = 7;

  let targetCount: number;
  if (index <= 10) targetCount = 2;
  else if (index <= 30) targetCount = 3;
  else if (index <= 55) targetCount = 4;
  else if (index <= 80) targetCount = 5;
  else targetCount = 6;
  return { wheelSize, targetCount };
}

export function levelDifficulty(index: number): number {
  const { wheelSize, targetCount } = levelShape(index);
  return Math.max(1, Math.min(10, wheelSize + targetCount - 3));
}

interface PlacedWord {
  word: string;
  row: number;
  col: number;
  horiz: boolean;
  cells: ReadonlyArray<readonly [number, number]>;
}

interface Placement {
  crossings: number;
  fresh: number;
}

function canPlace(
  grid: string[][],
  orient: number[][],
  word: string,
  row: number,
  col: number,
  horiz: boolean,
): Placement | null {
  const dr = horiz ? 0 : 1;
  const dc = horiz ? 1 : 0;
  const endRow = row + dr * (word.length - 1);
  const endCol = col + dc * (word.length - 1);
  if (row < 0 || col < 0 || endRow >= WORK_SIZE || endCol >= WORK_SIZE) return null;
  const beforeRow = row - dr;
  const beforeCol = col - dc;
  const afterRow = endRow + dr;
  const afterCol = endCol + dc;
  if (beforeRow >= 0 && beforeCol >= 0 && grid[beforeRow]?.[beforeCol]) return null;
  if (afterRow < WORK_SIZE && afterCol < WORK_SIZE && grid[afterRow]?.[afterCol]) return null;

  const bit = horiz ? 1 : 2;
  let crossings = 0;
  let fresh = 0;
  for (let k = 0; k < word.length; k += 1) {
    const r = row + dr * k;
    const c = col + dc * k;
    const current = grid[r]?.[c] ?? "";
    if (current) {
      if (current !== word[k]) return null;
      if (((orient[r]?.[c] ?? 0) & bit) !== 0) return null;
      crossings += 1;
    } else {
      fresh += 1;
      if (horiz) {
        if (grid[r - 1]?.[c]) return null;
        if (grid[r + 1]?.[c]) return null;
      } else {
        if (grid[r]?.[c - 1]) return null;
        if (grid[r]?.[c + 1]) return null;
      }
    }
  }
  if (crossings === 0 || fresh === 0) return null;
  return { crossings, fresh };
}

function placeWord(
  grid: string[][],
  orient: number[][],
  placed: PlacedWord[],
  word: string,
  row: number,
  col: number,
  horiz: boolean,
): void {
  const dr = horiz ? 0 : 1;
  const dc = horiz ? 1 : 0;
  const bit = horiz ? 1 : 2;
  const cells: Array<readonly [number, number]> = [];
  for (let k = 0; k < word.length; k += 1) {
    const r = row + dr * k;
    const c = col + dc * k;
    const gridRow = grid[r];
    const orientRow = orient[r];
    if (!gridRow || !orientRow) continue;
    gridRow[c] = word[k] ?? "";
    orientRow[c] = (orientRow[c] ?? 0) | bit;
    cells.push([r, c]);
  }
  placed.push({ word, row, col, horiz, cells });
}

interface CrosswordLayout {
  grid: string[];
  words: string[];
}

/** Places words longest-first, each one crossing the existing block. */
export function buildCrossword(
  words: readonly string[],
  random: () => number,
  maxWords = words.length,
): CrosswordLayout | null {
  const unique = [...new Set(words)];
  const shuffled = shuffleWith(unique, random);
  shuffled.sort((a, b) => b.length - a.length || a.localeCompare(b));
  const first = shuffled[0];
  if (!first) return null;

  const grid: string[][] = Array.from({ length: WORK_SIZE }, () => new Array<string>(WORK_SIZE).fill(""));
  const orient: number[][] = Array.from({ length: WORK_SIZE }, () => new Array<number>(WORK_SIZE).fill(0));
  const placed: PlacedWord[] = [];
  placeWord(grid, orient, placed, first, Math.floor(WORK_SIZE / 2), Math.floor((WORK_SIZE - first.length) / 2), true);

  for (const word of shuffled.slice(1)) {
    if (placed.length >= maxWords) break;
    const options: Array<{ word: string; row: number; col: number; horiz: boolean; score: number }> = [];
    for (const entry of placed) {
      for (const [r, c] of entry.cells) {
        const ch = grid[r]?.[c] ?? "";
        for (let j = 0; j < word.length; j += 1) {
          if (word[j] !== ch) continue;
          const horiz = !entry.horiz;
          const row = horiz ? r : r - j;
          const col = horiz ? c - j : c;
          const fit = canPlace(grid, orient, word, row, col, horiz);
          if (fit) options.push({ word, row, col, horiz, score: fit.crossings * 4 + fit.fresh + word.length });
        }
      }
    }
    if (!options.length) continue;
    options.sort((a, b) => b.score - a.score || a.word.localeCompare(b.word));
    const top = options.slice(0, Math.min(3, options.length));
    const chosen = top[Math.floor(random() * top.length)];
    if (!chosen) continue;
    placeWord(grid, orient, placed, chosen.word, chosen.row, chosen.col, chosen.horiz);
  }

  if (placed.length < 2) return null;
  const rows = trimWorkGrid(grid);
  if (!rows) return null;
  return { grid: rows, words: placed.map((entry) => entry.word) };
}

function trimWorkGrid(grid: string[][]): string[] | null {
  let minRow = WORK_SIZE;
  let maxRow = -1;
  let minCol = WORK_SIZE;
  let maxCol = -1;
  for (let row = 0; row < WORK_SIZE; row += 1) {
    for (let col = 0; col < WORK_SIZE; col += 1) {
      if (!grid[row]?.[col]) continue;
      minRow = Math.min(minRow, row);
      maxRow = Math.max(maxRow, row);
      minCol = Math.min(minCol, col);
      maxCol = Math.max(maxCol, col);
    }
  }
  if (maxRow < 0) return null;
  const rows: string[] = [];
  for (let row = minRow; row <= maxRow; row += 1) {
    let line = "";
    for (let col = minCol; col <= maxCol; col += 1) line += grid[row]?.[col] || "#";
    rows.push(line.toUpperCase());
  }
  return rows;
}

/** Simple guaranteed-valid layout used if the random attempts run dry. */
function fallbackLevel(index: number): WordFinderLevelData {
  const random = createSeededRandom((Math.imul(index, 0x85ebca6b) ^ 0xc2b2ae35) >>> 0);
  const candidates = DICTIONARY.filter((word) => word.length >= 4 && word.length <= 7 && wordRank(word) < COMMON_RANK);
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const across = candidates[Math.floor(random() * candidates.length)];
    if (!across) break;
    const options = wordsFromLetters(across).filter((word) => word !== across && word.length >= MIN_WORD_LENGTH);
    const down = options[Math.floor(random() * options.length)];
    if (!down) continue;

    for (let i = 0; i < across.length; i += 1) {
      for (let j = 0; j < down.length; j += 1) {
        if (across[i] !== down[j]) continue;
        const work: string[][] = Array.from({ length: WORK_SIZE }, () => new Array<string>(WORK_SIZE).fill(""));
        const anchor = 7;
        for (let k = 0; k < across.length; k += 1) {
          const row = work[anchor];
          if (row) row[k] = across[k] ?? "";
        }
        for (let k = 0; k < down.length; k += 1) {
          const row = work[anchor - j + k];
          if (row) row[i] = down[k] ?? "";
        }
        const rows = trimWorkGrid(work);
        if (!rows) continue;
        const level: WordFinderLevelData = {
          letters: shuffleWith([...across], random).join(""),
          grid: rows,
          words: [across, down].sort((a, b) => b.length - a.length).map((word) => word.toUpperCase()),
        };
        if (!validateWordFinderLevel(level).some((problem) => problem.severity === "error")) return level;
      }
    }
  }
  /* Last resort: a tiny hand-built level that always validates. */
  return {
    letters: "stone",
    grid: ["STONE", "##N##", "##E##"],
    words: ["STONE", "ONE"],
  };
}

/** Deterministic endless level for 101+ (static levels live in levels.ts). */
export function generateLevel(index: number): WordFinderLevelData {
  const safeIndex = Math.max(1, Math.floor(index) || 1);
  const { wheelSize, targetCount } = levelShape(safeIndex);
  const random = createSeededRandom((Math.imul(safeIndex, 0x9e3779b1) ^ 0x5f3759df) >>> 0);

  const seeds = DICTIONARY.filter(
    (word) => word.length === wheelSize && wordRank(word) < COMMON_RANK,
  );
  const distinctSeeds = seeds.filter((word) => new Set(word).size === word.length);
  const seedPool = distinctSeeds.length >= 20 ? distinctSeeds : seeds;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const seedWord = seedPool[Math.floor(random() * seedPool.length)];
    if (!seedWord) break;
    const wheel = shuffleWith([...seedWord], random);
    const letters = wheel.join("");
    const pool = wordsFromLetters(letters).filter(
      (word) =>
        word.length >= MIN_WORD_LENGTH &&
        word.length <= letters.length &&
        wordRank(word) >= MIN_TARGET_RANK &&
        wordRank(word) < TARGET_RANK &&
        !WEAK_TARGETS.has(word),
    );
    if (pool.length < 2) continue;
    const layout = buildCrossword(pool, random, targetCount);
    if (!layout) continue;
    const level: WordFinderLevelData = {
      letters,
      grid: layout.grid,
      words: layout.words.map((word) => word.toUpperCase()),
    };
    if (validateWordFinderLevel(level).some((problem) => problem.severity === "error")) continue;
    return level;
  }
  return fallbackLevel(safeIndex);
}

/** Wheel order is cosmetic: shuffling keeps the same level. */
export function shuffleWheelOrder(letters: string, random: () => number): string {
  return shuffleWith([...letters], random).join("");
}

export { sortedLetters };
