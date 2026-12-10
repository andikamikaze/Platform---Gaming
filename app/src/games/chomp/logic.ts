/*
 * Pure Chomp rules, solver and AI. No Phaser, no DOM: shared by the scene,
 * the campaign validator and unit tests. Ported from Gaming/chomp.js.
 *
 * The board is stored as bottom-to-top row widths: widths[r] is how many
 * chocolate cells remain in row r, counted from the left. The poison square
 * is always (0, 0), so a position is "poison only" when widths is [1, 0, ...].
 * A bite at (r, c) removes that cell plus every cell above and to the right.
 */

export type Player = 0 | 1;
export type Difficulty = "easy" | "hard";
export type RandomFn = () => number;

export interface ChompMove {
  r: number;
  c: number;
}

/** Memo shared by the solver, the hard AI and the hint action. */
export type SolverMemo = Map<string, ChompMove | null>;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function widthAt(widths: readonly number[], row: number): number {
  return widths[row] ?? 0;
}

export function cloneWidths(widths: readonly number[]): number[] {
  return widths.slice();
}

export function fullWidths(rows: number, cols: number): number[] {
  return Array.from({ length: rows }, () => cols);
}

/**
 * Clamps raw row widths into a legal non-increasing shape. Poison always
 * exists. Same algorithm as the legacy boardFromLevel helper.
 */
export function normalizeWidths(
  raw: readonly number[] | undefined,
  rows: number,
  cols: number,
): number[] {
  const widths: number[] = [];
  for (let r = 0; r < rows; r += 1) {
    const value = raw?.[r] ?? cols;
    const previous = r === 0 ? widths[0] || cols : (widths[r - 1] ?? cols);
    const limit = r === 0 ? cols : Math.min(cols, previous);
    widths.push(clamp(Math.floor(Number(value) || 0), 0, limit));
  }
  if ((widths[0] ?? 0) < 1) widths[0] = 1; // poison must exist
  for (let r = 1; r < rows; r += 1) {
    widths[r] = Math.min(widths[r] ?? 0, widths[r - 1] ?? 0);
  }
  return widths;
}

/** True when only the poison square is left: the player to move must eat it. */
export function isPoisonOnly(widths: readonly number[]): boolean {
  for (let r = 0; r < widths.length; r += 1) {
    const width = widths[r] ?? 0;
    if (r === 0) {
      if (width > 1) return false;
    } else if (width > 0) {
      return false;
    }
  }
  return true;
}

export function isLegalMove(widths: readonly number[], r: number, c: number): boolean {
  return r >= 0 && c >= 0 && r < widths.length && c < widthAt(widths, r);
}

/** Removes (r, c) and every cell above/right of it. */
export function applyBite(widths: readonly number[], r: number, c: number): number[] {
  const next = cloneWidths(widths);
  for (let row = r; row < next.length; row += 1) {
    next[row] = Math.min(next[row] ?? 0, c);
  }
  return next;
}

export function remainingCount(widths: readonly number[]): number {
  let total = 0;
  for (const width of widths) total += width;
  return total;
}

/** How many cells a bite at (r, c) would remove, for previews. */
export function biteSize(widths: readonly number[], r: number, c: number): number {
  let total = 0;
  for (let row = r; row < widths.length; row += 1) {
    total += Math.max(0, widthAt(widths, row) - c);
  }
  return total;
}

export function listLegalMoves(widths: readonly number[], excludePoison = false): ChompMove[] {
  const moves: ChompMove[] = [];
  for (let r = 0; r < widths.length; r += 1) {
    for (let c = 0; c < widthAt(widths, r); c += 1) {
      if (excludePoison && r === 0 && c === 0) continue;
      moves.push({ r, c });
    }
  }
  return moves;
}

/** Canonical key: trailing empty rows are dropped (legacy stateKey). */
export function stateKey(widths: readonly number[]): string {
  let last = widths.length;
  while (last > 0 && widths[last - 1] === 0) last -= 1;
  const parts: number[] = [];
  for (let i = 0; i < last; i += 1) parts.push(widths[i] ?? 0);
  return parts.join(",");
}

/**
 * Memoized win/loss search: returns a winning move, or null when the
 * position is lost for the player to move (terminal poison included).
 */
export function winningMove(widths: readonly number[], memo: SolverMemo = new Map()): ChompMove | null {
  const key = stateKey(widths);
  if (memo.has(key)) return memo.get(key) ?? null;
  // Terminal: only poison remains, so the current player loses.
  if (isPoisonOnly(widths)) {
    memo.set(key, null);
    return null;
  }
  for (let r = 0; r < widths.length; r += 1) {
    for (let c = 0; c < widthAt(widths, r); c += 1) {
      if (r === 0 && c === 0) continue;
      const next = applyBite(widths, r, c);
      // A move into a lost position for the opponent wins on the spot.
      if (winningMove(next, memo) === null) {
        const move: ChompMove = { r, c };
        memo.set(key, move);
        return move;
      }
    }
  }
  memo.set(key, null);
  return null;
}

/** True when the player to move can force a win with perfect play. */
export function isWinningPosition(widths: readonly number[], memo: SolverMemo = new Map()): boolean {
  return winningMove(widths, memo) !== null;
}

/**
 * Picks a bite for the AI. Easy is a random non-poison move; hard uses the
 * exact solver and, when lost, maximizes the opponent's reply count.
 */
export function pickAiMove(
  widths: readonly number[],
  difficulty: Difficulty,
  memo: SolverMemo = new Map(),
  random: RandomFn = Math.random,
): ChompMove {
  const legal = listLegalMoves(widths, true);
  if (legal.length === 0) return { r: 0, c: 0 }; // forced poison
  if (difficulty === "easy") {
    return legal[Math.floor(random() * legal.length)] ?? legal[0] ?? { r: 0, c: 0 };
  }
  const win = winningMove(widths, memo);
  if (win) return win;
  // Lost position: keep the board open and never hand over poison-only.
  let best = legal[0] ?? { r: 0, c: 0 };
  let bestScore = -1;
  for (const move of legal) {
    const next = applyBite(widths, move.r, move.c);
    const replies = listLegalMoves(next, true).length;
    const score = replies + (isPoisonOnly(next) ? -999 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}

/**
 * Mulberry32, byte-for-byte the legacy chomp seeded generator. The `|| 1`
 * guard keeps a zero seed from degenerating, matching the old behaviour.
 */
export function createSeededRandom(seed: number): RandomFn {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
