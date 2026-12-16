/*
 * Pure Scrabble rules: tile bag, premium squares, placement validation,
 * scoring and move generation for the bot/hints. No Phaser, no DOM: shared
 * by the scene, the session and unit tests.
 */
import { candidatesForPattern, isDictionaryWord } from "./words";

export type RandomFn = () => number;

export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: RandomFn): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = tmp;
  }
  return copy;
}

/* ---------------------------------- tiles --------------------------------- */

export interface Tile {
  id: number;
  /** Lowercase letter, or null for a blank tile. */
  letter: string | null;
  value: number;
}

export const LETTER_VALUES: Readonly<Record<string, number>> = {
  a: 1, b: 3, c: 3, d: 2, e: 1, f: 4, g: 2, h: 4, i: 1, j: 8, k: 5, l: 1, m: 3,
  n: 1, o: 1, p: 3, q: 10, r: 1, s: 1, t: 1, u: 1, v: 4, w: 4, x: 8, y: 4, z: 10,
};

export const TILE_DISTRIBUTION: readonly (readonly [string, number])[] = [
  ["a", 9], ["b", 2], ["c", 2], ["d", 4], ["e", 12], ["f", 2], ["g", 3],
  ["h", 2], ["i", 9], ["j", 1], ["k", 1], ["l", 4], ["m", 2], ["n", 6],
  ["o", 8], ["p", 2], ["q", 1], ["r", 6], ["s", 4], ["t", 6], ["u", 4],
  ["v", 2], ["w", 2], ["x", 1], ["y", 2], ["z", 1], ["", 2],
];

let nextTileId = 1;

export function buildBag(rng: RandomFn): Tile[] {
  const tiles: Tile[] = [];
  for (const [letter, count] of TILE_DISTRIBUTION) {
    for (let i = 0; i < count; i += 1) {
      tiles.push({
        id: nextTileId++,
        letter: letter === "" ? null : letter,
        value: letter === "" ? 0 : (LETTER_VALUES[letter] ?? 0),
      });
    }
  }
  return shuffle(tiles, rng);
}

export function drawTiles(bag: Tile[], count: number): Tile[] {
  return bag.splice(0, Math.max(0, Math.min(count, bag.length)));
}

export function refillRack(rack: Tile[], bag: Tile[]): void {
  while (rack.length < 7 && bag.length > 0) {
    rack.push(bag.pop() as Tile);
  }
}

export function rackValue(rack: readonly Tile[]): number {
  return rack.reduce((sum, tile) => sum + tile.value, 0);
}

/* ---------------------------------- board --------------------------------- */

export const BOARD_SIZE = 15;
export const CENTER = 7;

export interface BoardCell {
  letter: string;
  value: number;
  blank: boolean;
}

export type Board = (BoardCell | null)[][];

export function emptyBoard(): Board {
  return Array.from({ length: BOARD_SIZE }, () => Array<BoardCell | null>(BOARD_SIZE).fill(null));
}

export type Premium = "TW" | "DW" | "TL" | "DL" | null;

const TW_SET = new Set([
  "0,0", "0,7", "0,14", "7,0", "7,14", "14,0", "14,7", "14,14",
]);
const DW_SET = new Set([
  "1,1", "2,2", "3,3", "4,4", "10,10", "11,11", "12,12", "13,13",
  "1,13", "2,12", "3,11", "4,10", "10,4", "11,3", "12,2", "13,1",
  "7,7",
]);
const TL_SET = new Set([
  "1,5", "1,9", "5,1", "5,5", "5,9", "5,13", "9,1", "9,5", "9,9", "9,13", "13,5", "13,9",
]);
const DL_SET = new Set([
  "0,3", "0,11", "2,6", "2,8", "3,0", "3,7", "3,14", "6,2", "6,6", "6,8", "6,12",
  "7,3", "7,11", "8,2", "8,6", "8,8", "8,12", "11,0", "11,7", "11,14", "12,6", "12,8", "14,3", "14,11",
]);

export function premiumAt(row: number, col: number): Premium {
  const key = `${row},${col}`;
  if (TW_SET.has(key)) return "TW";
  if (DW_SET.has(key)) return "DW";
  if (TL_SET.has(key)) return "TL";
  if (DL_SET.has(key)) return "DL";
  return null;
}

/* ------------------------------- validation ------------------------------- */

export interface Placement {
  row: number;
  col: number;
  letter: string;
  blank: boolean;
}

export interface ScoredWord {
  word: string;
  score: number;
  row: number;
  col: number;
  dir: "across" | "down";
}

export type ValidationResult =
  | { ok: true; words: ScoredWord[]; score: number }
  | { ok: false; reason: string };

function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

/** Extract the maximal contiguous word through (row,col) in a direction. */
function extractWord(
  board: Board,
  placed: Map<string, Placement>,
  row: number,
  col: number,
  dir: "across" | "down",
): { word: string; cells: { row: number; col: number }[] } {
  const stepR = dir === "down" ? 1 : 0;
  const stepC = dir === "across" ? 1 : 0;
  let r = row;
  let c = col;
  while (inBounds(r - stepR, c - stepC) && (board[r - stepR]?.[c - stepC] || placed.has(`${r - stepR},${c - stepC}`))) {
    r -= stepR;
    c -= stepC;
  }
  let word = "";
  const cells: { row: number; col: number }[] = [];
  while (inBounds(r, c)) {
    const key = `${r},${c}`;
    const existing = board[r]?.[c];
    const fresh = placed.get(key);
    if (existing) word += existing.letter;
    else if (fresh) word += fresh.letter;
    else break;
    cells.push({ row: r, col: c });
    r += stepR;
    c += stepC;
  }
  return { word, cells };
}

function scoreWord(
  cells: readonly { row: number; col: number }[],
  board: Board,
  placed: Map<string, Placement>,
): number {
  let letterSum = 0;
  let wordMult = 1;
  for (const cell of cells) {
    const fresh = placed.get(`${cell.row},${cell.col}`);
    const existing = board[cell.row]?.[cell.col];
    if (fresh) {
      const value = fresh.blank ? 0 : (LETTER_VALUES[fresh.letter] ?? 0);
      const premium = premiumAt(cell.row, cell.col);
      let letterValue = value;
      if (premium === "DL") letterValue *= 2;
      else if (premium === "TL") letterValue *= 3;
      else if (premium === "DW") wordMult *= 2;
      else if (premium === "TW") wordMult *= 3;
      letterSum += letterValue;
    } else if (existing) {
      letterSum += existing.blank ? 0 : existing.value;
    }
  }
  return letterSum * wordMult;
}

/**
 * Validate a placement (tiles newly put down this turn) and score it.
 * Covers: single line, contiguity, first-move center cover, connection to
 * the board, every formed word (main + cross) in the dictionary.
 */
export function validatePlacement(
  board: Board,
  placements: readonly Placement[],
  isFirstMove: boolean,
): ValidationResult {
  if (placements.length === 0) return { ok: false, reason: "Place at least one tile." };
  const placed = new Map<string, Placement>();
  for (const p of placements) {
    if (!inBounds(p.row, p.col)) return { ok: false, reason: "That square is off the board." };
    const key = `${p.row},${p.col}`;
    if (placed.has(key)) return { ok: false, reason: "Two tiles on one square." };
    if (board[p.row]?.[p.col]) return { ok: false, reason: "That square is already taken." };
    if (!/^[a-z]$/.test(p.letter)) return { ok: false, reason: "Blank tiles need a letter." };
    placed.set(key, p);
  }
  const sameRow = placements.every((p) => p.row === placements[0]?.row);
  const sameCol = placements.every((p) => p.col === placements[0]?.col);
  if (!sameRow && !sameCol) return { ok: false, reason: "Tiles must form one straight line." };
  const dir: "across" | "down" = sameRow ? "across" : "down";

  // Contiguity between the extreme new tiles (existing tiles may fill gaps).
  const positions = placements.map((p) => (dir === "across" ? p.col : p.row)).sort((a, b) => a - b);
  const fixed = dir === "across" ? (placements[0] as Placement).row : (placements[0] as Placement).col;
  for (let i = positions[0] as number; i <= (positions[positions.length - 1] as number); i += 1) {
    const r = dir === "across" ? fixed : i;
    const c = dir === "across" ? i : fixed;
    if (!board[r]?.[c] && !placed.has(`${r},${c}`)) {
      return { ok: false, reason: "Leave no gaps in your word." };
    }
  }

  if (isFirstMove) {
    if (!placed.has(`${CENTER},${CENTER}`)) {
      return { ok: false, reason: "The first word must cover the centre star." };
    }
  } else {
    // Connected: a new tile touches an existing tile or the line runs
    // through one.
    let connected = false;
    for (const p of placements) {
      const neighbours: readonly (readonly [number, number])[] = [
        [p.row - 1, p.col], [p.row + 1, p.col], [p.row, p.col - 1], [p.row, p.col + 1],
      ];
      if (neighbours.some(([r, c]) => inBounds(r, c) && board[r]?.[c])) connected = true;
      const along = extractWord(board, placed, p.row, p.col, dir);
      if (along.cells.some((cell) => board[cell.row]?.[cell.col])) connected = true;
    }
    if (!connected) return { ok: false, reason: "Your word must touch the tiles already played." };
  }

  const words: ScoredWord[] = [];
  const seenWords = new Set<string>();
  const addWord = (row: number, col: number, wordDir: "across" | "down"): ValidationResult | null => {
    const extracted = extractWord(board, placed, row, col, wordDir);
    if (extracted.cells.length < 2) return null;
    const key = `${wordDir}:${extracted.cells[0]?.row},${extracted.cells[0]?.col}`;
    if (seenWords.has(key)) return null;
    seenWords.add(key);
    if (!isDictionaryWord(extracted.word)) {
      return { ok: false, reason: `"${extracted.word.toUpperCase()}" is not in the dictionary.` };
    }
    words.push({
      word: extracted.word,
      score: scoreWord(extracted.cells, board, placed),
      row: extracted.cells[0]?.row as number,
      col: extracted.cells[0]?.col as number,
      dir: wordDir,
    });
    return null;
  };

  const first = placements[0] as Placement;
  const mainFailure = addWord(first.row, first.col, dir);
  if (mainFailure) return mainFailure;
  if (placements.length === 1) {
    // A single tile can form a word in either direction; the perpendicular
    // word (if any) is scored as a cross word below.
    const cross: "across" | "down" = dir === "across" ? "down" : "across";
    const failure = addWord(first.row, first.col, cross);
    if (failure) return failure;
  }
  for (const p of placements) {
    const cross: "across" | "down" = dir === "across" ? "down" : "across";
    const failure = addWord(p.row, p.col, cross);
    if (failure) return failure;
  }

  if (words.length === 0) return { ok: false, reason: "Form a word of at least 2 letters." };
  let score = words.reduce((sum, w) => sum + w.score, 0);
  if (placements.length === 7) score += 50; // bingo
  return { ok: true, words, score };
}

/* ------------------------------ move generation ---------------------------- */

export interface GeneratedMove {
  placements: Placement[];
  score: number;
  words: ScoredWord[];
}

function rackLetters(rack: readonly Tile[]): string[] {
  return rack.map((t) => t.letter ?? "");
}

/** Multiset of rack letters ("" = blank) that can cover needed letters. */
function canCover(needed: readonly string[], rack: readonly string[]): boolean {
  const pool = new Map<string, number>();
  let blanks = 0;
  for (const letter of rack) {
    if (letter === "") blanks += 1;
    else pool.set(letter, (pool.get(letter) ?? 0) + 1);
  }
  for (const letter of needed) {
    const have = pool.get(letter) ?? 0;
    if (have > 0) pool.set(letter, have - 1);
    else if (blanks > 0) blanks -= 1;
    else return false;
  }
  return true;
}

/**
 * Find high-scoring legal moves for a rack. Scans every line span anchored
 * on existing tiles (or through the centre on move one), pulls dictionary
 * candidates from the rarest fixed-letter bucket, then fully validates.
 * Returns the best moves, best first.
 */
export function generateMoves(
  board: Board,
  rack: readonly Tile[],
  isFirstMove: boolean,
  limit = 5,
): GeneratedMove[] {
  const letters = rackLetters(rack);
  const rackCounts = new Map<string, number>();
  let blanks = 0;
  for (const letter of letters) {
    if (letter === "") blanks += 1;
    else rackCounts.set(letter, (rackCounts.get(letter) ?? 0) + 1);
  }
  const results: GeneratedMove[] = [];
  const seen = new Set<string>();

  const considerLine = (dir: "across" | "down", fixedLine: number): void => {
    for (let start = 0; start < BOARD_SIZE; start += 1) {
      for (let len = 2; len <= BOARD_SIZE - start; len += 1) {
        const fixed = new Map<number, string>();
        const needed: string[] = [];
        let touchesBoard = false;
        let coversCenter = false;
        for (let i = 0; i < len; i += 1) {
          const pos = start + i;
          const r = dir === "across" ? fixedLine : pos;
          const c = dir === "across" ? pos : fixedLine;
          const cell = board[r]?.[c];
          if (cell) {
            fixed.set(i, cell.letter);
            touchesBoard = true;
          } else {
            needed.push("");
          }
          if (r === CENTER && c === CENTER) coversCenter = true;
        }
        if (needed.length === 0 || needed.length > rack.length) continue;
        if (isFirstMove ? !coversCenter : !touchesBoard) continue;
        const candidates = candidatesForPattern(len, fixed);
        for (const word of candidates) {
          const needLetters: string[] = [];
          const placements: Placement[] = [];
          let key = "";
          for (let i = 0; i < len; i += 1) {
            const pos = start + i;
            const r = dir === "across" ? fixedLine : pos;
            const c = dir === "across" ? pos : fixedLine;
            if (!board[r]?.[c]) {
              needLetters.push(word[i] as string);
              placements.push({ row: r, col: c, letter: word[i] as string, blank: false });
              key += `${r},${c}${word[i]}`;
            }
          }
          if (!canCover(needLetters, letters)) continue;
          if (seen.has(key)) continue;
          seen.add(key);
          // Mark blank usage: letters the rack cannot supply come from blanks.
          const pool = new Map(rackCounts);
          let blankPool = blanks;
          for (const placement of placements) {
            const have = pool.get(placement.letter) ?? 0;
            if (have > 0) pool.set(placement.letter, have - 1);
            else {
              placement.blank = true;
              blankPool -= 1;
            }
          }
          const validation = validatePlacement(board, placements, isFirstMove);
          if (validation.ok) {
            results.push({ placements, score: validation.score, words: validation.words });
          }
          void blankPool;
        }
      }
    }
  };

  if (isFirstMove) {
    considerLine("across", CENTER);
    considerLine("down", CENTER);
  } else {
    for (let line = 0; line < BOARD_SIZE; line += 1) {
      considerLine("across", line);
      considerLine("down", line);
    }
  }
  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}

/* --------------------------------- ending --------------------------------- */

export interface AdjustedScore {
  total: number;
  leftoverValue: number;
}

/** End-game tile adjustments: subtract leftovers, credit them to the player who went out. */
export function adjustScores(
  scores: readonly number[],
  racks: readonly (readonly Tile[])[],
  wentOutSeat: number | null,
): AdjustedScore[] {
  const leftovers = racks.map((rack) => rackValue(rack));
  return scores.map((score, i) => {
    const leftoverValue = leftovers[i] ?? 0;
    let total = score - leftoverValue;
    if (wentOutSeat !== null && i === wentOutSeat) {
      total += leftovers.reduce((a, b) => a + b, 0) - leftoverValue;
    }
    return { total, leftoverValue };
  });
}
