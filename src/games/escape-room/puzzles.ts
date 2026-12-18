/*
 * Puzzle archetypes for the bespoke Escape Room campaign. Pure data and
 * checks only: the scene renders each kind, the session owns the rewards.
 */

export interface OrderPuzzle {
  kind: "order";
  prompt: string;
  items: string[];
  /** Correct order as indices into items. Must be a full permutation. */
  solution: number[];
}

export interface MatchPuzzle {
  kind: "match";
  prompt: string;
  left: string[];
  right: string[];
  /** Correct connections as [leftIndex, rightIndex]. */
  pairs: readonly (readonly [number, number])[];
}

export interface CountPuzzle {
  kind: "count";
  prompt: string;
  answer: number;
  unit?: string;
}

export interface CodePuzzle {
  kind: "code";
  prompt: string;
  code: string;
}

export interface MemoryPuzzle {
  kind: "memory";
  prompt: string;
  symbols: string[];
  /** Flash order as indices into symbols. */
  sequence: number[];
}

export interface CipherPuzzle {
  kind: "cipher";
  prompt: string;
  /** Symbol to letter table shown to the player. */
  table: readonly (readonly [string, string])[];
  /** Encoded message, symbols separated by spaces. */
  encoded: string;
  answer: string;
}

export interface LogicSeatPuzzle {
  kind: "logicSeat";
  prompt: string;
  rules: string[];
  options: string[];
  /** Index of the only option that satisfies every rule. */
  answer: number;
}

export interface TimelinePuzzle {
  kind: "timeline";
  prompt: string;
  items: string[];
  years: number[];
  /** Correct chronological order as indices into items. */
  solution: number[];
}

export interface MirrorPuzzle {
  kind: "mirror";
  prompt: string;
  word: string;
}

export interface MorsePuzzle {
  kind: "morse";
  prompt: string;
  /** Pattern tokens, e.g. ["...", "---", "..."]. */
  pattern: string[];
  /** Letter to code table shown to the player. */
  table: readonly (readonly [string, string])[];
  answer: string;
}

export interface GridPuzzle {
  kind: "grid";
  prompt: string;
  rows: number;
  cols: number;
  rowCounts: number[];
  colCounts: number[];
}

export interface MosaicTile {
  options: string[];
  /** Index of the only correct orientation. */
  answer: number;
  /** Optional short question shown before the current option. */
  label?: string;
}

export interface MosaicPuzzle {
  kind: "mosaic";
  prompt: string;
  tiles: MosaicTile[];
}

export type PuzzleDef =
  | OrderPuzzle
  | MatchPuzzle
  | CountPuzzle
  | CodePuzzle
  | MemoryPuzzle
  | CipherPuzzle
  | LogicSeatPuzzle
  | TimelinePuzzle
  | MirrorPuzzle
  | MorsePuzzle
  | GridPuzzle
  | MosaicPuzzle;

export function normalizeCode(value: string): string {
  return value.toUpperCase().replace(/\s+/g, "");
}

export function checkOrder(puzzle: OrderPuzzle, picked: readonly number[]): boolean {
  return (
    picked.length === puzzle.solution.length &&
    picked.every((value, index) => value === puzzle.solution[index])
  );
}

export function pairIsCorrect(puzzle: MatchPuzzle, left: number, right: number): boolean {
  return puzzle.pairs.some(([l, r]) => l === left && r === right);
}

export function checkCount(puzzle: CountPuzzle, value: number): boolean {
  return Number.isFinite(value) && value === puzzle.answer;
}

export function checkCode(puzzle: CodePuzzle, value: string): boolean {
  return normalizeCode(value) === normalizeCode(puzzle.code);
}

export function checkMemory(puzzle: MemoryPuzzle, pressed: readonly number[]): boolean {
  return (
    pressed.length === puzzle.sequence.length &&
    pressed.every((value, index) => value === puzzle.sequence[index])
  );
}

export function checkCipher(puzzle: CipherPuzzle, value: string): boolean {
  return normalizeCode(value) === normalizeCode(puzzle.answer);
}

export function checkLogicSeat(puzzle: LogicSeatPuzzle, option: number): boolean {
  return option === puzzle.answer;
}

export function checkTimeline(puzzle: TimelinePuzzle, picked: readonly number[]): boolean {
  return (
    picked.length === puzzle.solution.length &&
    picked.every((value, index) => value === puzzle.solution[index])
  );
}

export function checkMirror(puzzle: MirrorPuzzle, value: string): boolean {
  return normalizeCode(value) === normalizeCode(puzzle.word);
}

export function checkMorse(puzzle: MorsePuzzle, value: string): boolean {
  return normalizeCode(value) === normalizeCode(puzzle.answer);
}

export function checkGrid(puzzle: GridPuzzle, cells: readonly boolean[]): boolean {
  if (cells.length !== puzzle.rows * puzzle.cols) return false;
  for (let row = 0; row < puzzle.rows; row += 1) {
    let filled = 0;
    for (let col = 0; col < puzzle.cols; col += 1) {
      if (cells[row * puzzle.cols + col]) filled += 1;
    }
    if (filled !== (puzzle.rowCounts[row] ?? 0)) return false;
  }
  for (let col = 0; col < puzzle.cols; col += 1) {
    let filled = 0;
    for (let row = 0; row < puzzle.rows; row += 1) {
      if (cells[row * puzzle.cols + col]) filled += 1;
    }
    if (filled !== (puzzle.colCounts[col] ?? 0)) return false;
  }
  return true;
}

export function checkMosaic(puzzle: MosaicPuzzle, states: readonly number[]): boolean {
  return (
    states.length === puzzle.tiles.length &&
    puzzle.tiles.every((tile, index) => states[index] === tile.answer)
  );
}

/** Data sanity checks, used by the campaign tests before a room ships. */
export function validatePuzzle(puzzle: PuzzleDef): string[] {
  const problems: string[] = [];
  if (!puzzle.prompt.trim()) problems.push("prompt kosong");

  switch (puzzle.kind) {
    case "order": {
      if (puzzle.items.length < 2) problems.push("order butuh minimal 2 item");
      const sorted = puzzle.solution.slice().sort((a, b) => a - b);
      const expected = puzzle.items.map((_, index) => index);
      if (sorted.length !== expected.length || sorted.some((value, index) => value !== expected[index])) {
        problems.push("solution harus permutasi penuh dari items");
      }
      break;
    }
    case "match": {
      if (puzzle.left.length !== puzzle.right.length) {
        problems.push("kolom match harus sama panjang");
      }
      const lefts = new Set<number>();
      const rights = new Set<number>();
      for (const [l, r] of puzzle.pairs) {
        if (l < 0 || l >= puzzle.left.length || r < 0 || r >= puzzle.right.length) {
          problems.push(`pasangan (${l}, ${r}) di luar jangkauan`);
        }
        if (lefts.has(l)) problems.push(`kiri ${l} dipasangkan dua kali`);
        if (rights.has(r)) problems.push(`kanan ${r} dipasangkan dua kali`);
        lefts.add(l);
        rights.add(r);
      }
      if (lefts.size !== puzzle.left.length) problems.push("tidak semua kolom kiri terpasang");
      break;
    }
    case "count": {
      if (!Number.isInteger(puzzle.answer) || puzzle.answer < 0) {
        problems.push("jawaban count harus bilangan bulat positif");
      }
      break;
    }
    case "code": {
      if (!normalizeCode(puzzle.code)) problems.push("kode kosong");
      break;
    }
    case "memory": {
      if (puzzle.symbols.length < 2) problems.push("memory butuh minimal 2 simbol");
      if (puzzle.sequence.length < 3) problems.push("memory butuh minimal 3 langkah");
      for (const step of puzzle.sequence) {
        if (step < 0 || step >= puzzle.symbols.length) problems.push(`langkah ${step} di luar simbol`);
      }
      break;
    }
    case "cipher": {
      if (puzzle.table.length < 2) problems.push("cipher butuh minimal 2 simbol");
      const letters = new Map<string, string>();
      for (const [symbol, letter] of puzzle.table) {
        if (letters.has(symbol)) problems.push(`simbol ${symbol} ganda`);
        letters.set(symbol, letter);
      }
      const tokens = puzzle.encoded.trim().split(/\s+/);
      for (const token of tokens) {
        if (!letters.has(token)) problems.push(`simbol ${token} tidak ada di tabel`);
      }
      if (!puzzle.answer.trim()) problems.push("jawaban cipher kosong");
      break;
    }
    case "logicSeat": {
      if (puzzle.rules.length === 0) problems.push("logicSeat butuh aturan");
      if (puzzle.options.length < 2) problems.push("logicSeat butuh minimal 2 opsi");
      if (puzzle.answer < 0 || puzzle.answer >= puzzle.options.length) {
        problems.push("jawaban logicSeat di luar opsi");
      }
      break;
    }
    case "timeline": {
      if (puzzle.items.length !== puzzle.years.length) {
        problems.push("panjang items dan years harus sama");
      }
      const sorted = puzzle.solution.slice().sort((a, b) => a - b);
      const expected = puzzle.items.map((_, index) => index);
      if (sorted.length !== expected.length || sorted.some((value, index) => value !== expected[index])) {
        problems.push("solution timeline harus permutasi penuh dari items");
      }
      for (let index = 1; index < puzzle.solution.length; index += 1) {
        const previous = puzzle.solution[index - 1];
        const current = puzzle.solution[index];
        const previousYear = previous === undefined ? 0 : (puzzle.years[previous] ?? 0);
        const currentYear = current === undefined ? 0 : (puzzle.years[current] ?? 0);
        if (previousYear > currentYear) problems.push("solution timeline tidak kronologis");
      }
      break;
    }
    case "mirror": {
      if (!puzzle.word.trim()) problems.push("kata mirror kosong");
      break;
    }
    case "morse": {
      if (puzzle.pattern.length === 0) problems.push("pola morse kosong");
      for (const token of puzzle.pattern) {
        if (!/^[.\-]+$/.test(token)) problems.push(`token morse tidak valid: ${token}`);
        if (!puzzle.table.some(([, code]) => code === token)) {
          problems.push(`token morse ${token} tidak ada di tabel`);
        }
      }
      if (!puzzle.answer.trim()) problems.push("jawaban morse kosong");
      break;
    }
    case "grid": {
      if (puzzle.rows < 2 || puzzle.cols < 2) problems.push("grid minimal 2x2");
      if (puzzle.rowCounts.length !== puzzle.rows) problems.push("rowCounts tidak cocok dengan rows");
      if (puzzle.colCounts.length !== puzzle.cols) problems.push("colCounts tidak cocok dengan cols");
      const rowSum = puzzle.rowCounts.reduce((sum, value) => sum + value, 0);
      const colSum = puzzle.colCounts.reduce((sum, value) => sum + value, 0);
      if (rowSum !== colSum) problems.push("jumlah baris dan kolom harus sama");
      for (const count of [...puzzle.rowCounts, ...puzzle.colCounts]) {
        if (count < 0 || count > Math.max(puzzle.rows, puzzle.cols)) {
          problems.push("hitungan grid di luar jangkauan");
        }
      }
      break;
    }
    case "mosaic": {
      if (puzzle.tiles.length === 0) problems.push("mosaic butuh minimal 1 ubin");
      for (const tile of puzzle.tiles) {
        if (tile.options.length < 2) problems.push("ubin butuh minimal 2 orientasi");
        if (tile.answer < 0 || tile.answer >= tile.options.length) {
          problems.push("jawaban ubin di luar orientasi");
        }
      }
      break;
    }
  }
  return problems;
}
