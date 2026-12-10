/*
 * Pure Tic Tac Toe rules and AI. No Phaser, no DOM: shared by the scene,
 * the campaign validator and unit tests. Ported from Gaming/tic-tac-toe.js.
 *
 * Marks: 1 = X (blue, always opens the game), 2 = O (red).
 */

export type Player = 1 | 2;
export type Cell = 0 | Player;
export type Board = Cell[];
export type RandomFn = () => number;

export const BOARD_SIZE = 9;

export const LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export interface WinInfo {
  /** 0 means a full board without a line (draw). */
  player: 0 | Player;
  line: readonly [number, number, number] | null;
}

export interface MarkCount {
  x: number;
  o: number;
}

export interface GeneratedPuzzle {
  board: Board;
  mover: Player;
}

export function otherPlayer(player: Player): Player {
  return player === 1 ? 2 : 1;
}

export function emptyBoard(): Board {
  return new Array<Cell>(BOARD_SIZE).fill(0);
}

export function cloneBoard(board: readonly Cell[]): Board {
  return board.slice();
}

export function emptyCells(board: readonly Cell[]): number[] {
  const cells: number[] = [];
  for (let index = 0; index < BOARD_SIZE; index += 1) {
    if (!board[index]) cells.push(index);
  }
  return cells;
}

export function countMarks(board: readonly Cell[]): MarkCount {
  let x = 0;
  let o = 0;
  for (const cell of board) {
    if (cell === 1) x += 1;
    else if (cell === 2) o += 1;
  }
  return { x, o };
}

/** Winning line or draw, or null while the round is still open. */
export function winnerOf(board: readonly Cell[]): WinInfo | null {
  for (const line of LINES) {
    const [a, b, c] = line;
    const first = board[a];
    if (first && first === board[b] && first === board[c]) {
      return { player: first, line };
    }
  }
  if (board.length === BOARD_SIZE && board.every((cell) => cell !== 0)) {
    return { player: 0, line: null };
  }
  return null;
}

/**
 * Minimax with alpha-beta from X's point of view (legacy scoreBoard).
 * Positive scores favour X, negative scores favour O.
 */
export function scoreBoard(
  board: Board,
  mover: Player,
  depth: number,
  alpha: number,
  beta: number,
): number {
  const win = winnerOf(board);
  if (win) {
    return win.player === 1 ? 10 - depth : win.player === 2 ? depth - 10 : 0;
  }

  if (mover === 1) {
    let bestScore = Number.NEGATIVE_INFINITY;
    for (let index = 0; index < BOARD_SIZE; index += 1) {
      if (board[index]) continue;
      board[index] = 1;
      const score = scoreBoard(board, 2, depth + 1, alpha, beta);
      board[index] = 0;
      if (score > bestScore) bestScore = score;
      if (bestScore > alpha) alpha = bestScore;
      if (beta <= alpha) break;
    }
    return bestScore;
  }

  let bestScore = Number.POSITIVE_INFINITY;
  for (let index = 0; index < BOARD_SIZE; index += 1) {
    if (board[index]) continue;
    board[index] = 2;
    const score = scoreBoard(board, 1, depth + 1, alpha, beta);
    board[index] = 0;
    if (score < bestScore) bestScore = score;
    if (bestScore < beta) beta = bestScore;
    if (beta <= alpha) break;
  }
  return bestScore;
}

/** Best move for `mark`; ties are broken with `random` (legacy behaviour). */
export function bestMoveFor(
  board: readonly Cell[],
  mark: Player,
  random: RandomFn = Math.random,
): number {
  const work = cloneBoard(board);
  let bestScore = mark === 1 ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;
  let pool: number[] = [];

  for (const index of emptyCells(work)) {
    work[index] = mark;
    const score = scoreBoard(
      work,
      otherPlayer(mark),
      1,
      Number.NEGATIVE_INFINITY,
      Number.POSITIVE_INFINITY,
    );
    work[index] = 0;
    const better = mark === 1 ? score > bestScore : score < bestScore;
    if (better) {
      bestScore = score;
      pool = [index];
    } else if (score === bestScore) {
      pool.push(index);
    }
  }

  if (pool.length === 0) return -1;
  const pick = Math.min(pool.length - 1, Math.floor(random() * pool.length));
  return pool[pick] ?? -1;
}

/** True when `mover` can force a win against perfect defence. */
export function forcedWinFor(board: readonly Cell[], mover: Player): boolean {
  if (winnerOf(board)) return false;
  const value = scoreBoard(
    cloneBoard(board),
    mover,
    0,
    Number.NEGATIVE_INFINITY,
    Number.POSITIVE_INFINITY,
  );
  return mover === 1 ? value > 0 : value < 0;
}

/**
 * A position is legal when the mark counts fit the mover, nobody has already
 * won and the board is not full (X opens, so X moves with x === o and O with
 * x === o + 1).
 */
export function isLegalPosition(board: readonly Cell[], mover: Player): boolean {
  if (board.length !== BOARD_SIZE) return false;
  if (board.some((cell) => cell !== 0 && cell !== 1 && cell !== 2)) return false;
  if (winnerOf(board)) return false;
  const { x, o } = countMarks(board);
  return mover === 1 ? x === o : x === o + 1;
}

/** Legacy LCG (makeRng): never Math.random for level data. */
export function createSeededRandom(seed: number): RandomFn {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Legacy puzzle generator: deal 2-5 alternating plies, keep only positions
 * where the side to move has a forced win, prefer deeper wins. Deterministic
 * for a given RNG.
 */
export function generatePuzzleFromRng(random: RandomFn, minPlies: number): GeneratedPuzzle {
  interface Candidate {
    board: Board;
    mover: Player;
    winPlies: number;
  }

  const candidates: Candidate[] = [];
  for (let attempt = 0; attempt < 400; attempt += 1) {
    const board = emptyBoard();
    const plies = 2 + Math.floor(random() * 4);
    let mover: Player = 1;
    let dead = false;
    for (let ply = 0; ply < plies; ply += 1) {
      const cells = emptyCells(board);
      const pick = cells[Math.min(cells.length - 1, Math.floor(random() * cells.length))];
      if (pick === undefined) {
        dead = true;
        break;
      }
      board[pick] = mover;
      if (winnerOf(board)) {
        dead = true;
        break;
      }
      mover = otherPlayer(mover);
    }
    if (dead || emptyCells(board).length < 3) continue;
    const value = scoreBoard(
      board,
      mover,
      0,
      Number.NEGATIVE_INFINITY,
      Number.POSITIVE_INFINITY,
    );
    const forced = mover === 1 ? value > 0 : value < 0;
    if (!forced) continue;
    candidates.push({ board: board.slice(), mover, winPlies: 10 - Math.abs(value) });
  }

  const deep = candidates.filter((candidate) => candidate.winPlies >= minPlies);
  const pool = deep.length > 0 ? deep : candidates;
  if (pool.length > 0) {
    const choice = pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))];
    if (choice) return { board: choice.board, mover: choice.mover };
  }
  // Verified classic fork fallback from the legacy generator.
  return { board: [1, 0, 0, 0, 2, 0, 0, 0, 1], mover: 1 };
}
