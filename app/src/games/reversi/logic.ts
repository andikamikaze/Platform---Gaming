/*
 * Pure Reversi (Othello) rules, AI and objective helpers, ported from
 * Gaming/reversi.js. No Phaser, no DOM: reused by the scene, the campaign
 * validator and the unit tests.
 *
 * Board cells: 0 empty, 1 black (the human), 2 white (the AI).
 */

export const BOARD_SIZE = 8;
export const EMPTY = 0;
export const BLACK = 1;
export const WHITE = 2;

export type Disc = typeof EMPTY | typeof BLACK | typeof WHITE;
export type Player = typeof BLACK | typeof WHITE;
export type Board = Disc[][];

export interface Position {
  row: number;
  col: number;
}

export interface Move extends Position {
  /** Every opponent disc this move flips. */
  flips: Position[];
}

export type AiDifficulty = "easy" | "greedy";

export type ReversiObjective =
  | { type: "win" }
  | { type: "winBy"; margin: number }
  | { type: "minDiscs"; count: number };

export const DIRECTIONS: readonly (readonly [number, number])[] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

/** Corner-heavy positional weights from the legacy AI. */
export const WEIGHTS: readonly (readonly number[])[] = [
  [120, -20, 20, 5, 5, 20, -20, 120],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [120, -20, 20, 5, 5, 20, -20, 120],
];

export function otherPlayer(player: Player): Player {
  return player === BLACK ? WHITE : BLACK;
}

export function createStandardBoard(): Board {
  const board: Board = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, (): Disc => EMPTY),
  );
  const row3 = board[3];
  const row4 = board[4];
  if (row3 && row4) {
    row3[3] = WHITE;
    row3[4] = BLACK;
    row4[3] = BLACK;
    row4[4] = WHITE;
  }
  return board;
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

/** Legacy parser: B -> black, W -> white, anything else -> empty. */
export function parseBoardRows(rows: readonly string[] | null | undefined): Board | null {
  if (!rows || rows.length !== BOARD_SIZE) return null;
  const board: Board = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    const line = String(rows[row] ?? "");
    if (line.length !== BOARD_SIZE) return null;
    board.push(
      [...line].map((char): Disc => (char === "B" ? BLACK : char === "W" ? WHITE : EMPTY)),
    );
  }
  return board;
}

export function boardToRows(board: Board): string[] {
  return board.map((row) =>
    row.map((disc) => (disc === BLACK ? "B" : disc === WHITE ? "W" : ".")).join(""),
  );
}

/**
 * The discs `player` would flip by placing at (row, col), or null when the
 * move is not legal. Same eight-direction walk as the legacy flipsFor().
 */
export function flipsFor(board: Board, row: number, col: number, player: Player): Position[] | null {
  if (board[row]?.[col] !== EMPTY) return null;
  const opponent = otherPlayer(player);
  let all: Position[] | null = null;
  for (const [dr, dc] of DIRECTIONS) {
    let r = row + dr;
    let c = col + dc;
    const line: Position[] = [];
    while (board[r]?.[c] === opponent) {
      line.push({ row: r, col: c });
      r += dr;
      c += dc;
    }
    if (line.length > 0 && board[r]?.[c] === player) {
      all = all ? [...all, ...line] : line;
    }
  }
  return all;
}

export function legalMoves(board: Board, player: Player): Move[] {
  const moves: Move[] = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const flips = flipsFor(board, row, col, player);
      if (flips) moves.push({ row, col, flips });
    }
  }
  return moves;
}

export function applyMove(board: Board, move: Move, player: Player): Board {
  const next = cloneBoard(board);
  const target = next[move.row];
  if (target) target[move.col] = player;
  for (const flip of move.flips) {
    const line = next[flip.row];
    if (line) line[flip.col] = player;
  }
  return next;
}

export function countDiscs(board: Board): { black: number; white: number } {
  let black = 0;
  let white = 0;
  for (const row of board) {
    for (const disc of row) {
      if (disc === BLACK) black += 1;
      else if (disc === WHITE) white += 1;
    }
  }
  return { black, white };
}

export function hasAnyMove(board: Board): boolean {
  return legalMoves(board, BLACK).length > 0 || legalMoves(board, WHITE).length > 0;
}

/** Weighted pick used by the greedy AI and hints. Ties keep the first move. */
export function bestMove(moves: readonly Move[]): Move | null {
  let best = Number.NEGATIVE_INFINITY;
  let pick: Move | null = null;
  for (const move of moves) {
    const score = (WEIGHTS[move.row]?.[move.col] ?? 0) * 3 + move.flips.length;
    if (score > best) {
      best = score;
      pick = move;
    }
  }
  return pick;
}

export function chooseAiMove(
  board: Board,
  player: Player,
  difficulty: AiDifficulty,
  random: () => number = Math.random,
): Move | null {
  const moves = legalMoves(board, player);
  if (moves.length === 0) return null;
  if (difficulty === "easy") {
    const index = Math.min(moves.length - 1, Math.floor(random() * moves.length));
    return moves[index] ?? null;
  }
  return bestMove(moves);
}

/** Legacy seeded RNG, used by the endless generator and by tests. */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PlayoutResult {
  black: number;
  white: number;
  moves: number;
  passes: number;
}

/**
 * Plays a deterministic greedy-vs-greedy game from a position to the end.
 * Used by the campaign validator to prove a level can actually be played out
 * (every Othello game terminates: each move adds one disc).
 */
export function playOut(board: Board, turn: Player): PlayoutResult {
  let current = cloneBoard(board);
  let player = turn;
  let moves = 0;
  let passes = 0;
  while (moves < BOARD_SIZE * BOARD_SIZE) {
    const options = legalMoves(current, player);
    if (options.length === 0) {
      const other = otherPlayer(player);
      if (legalMoves(current, other).length === 0) break;
      passes += 1;
      player = other;
      continue;
    }
    const move = bestMove(options);
    if (!move) break;
    current = applyMove(current, move, player);
    moves += 1;
    player = otherPlayer(player);
  }
  const { black, white } = countDiscs(current);
  return { black, white, moves, passes };
}

export function objectiveMet(objective: ReversiObjective, black: number, white: number): boolean {
  if (black <= white) return false;
  if (objective.type === "win") return true;
  if (objective.type === "winBy") return black - white >= objective.margin;
  return black >= objective.count;
}

export function objectiveText(objective: ReversiObjective | null | undefined): string {
  if (!objective) return "Win the game.";
  if (objective.type === "winBy") return `Win by ${objective.margin}+ discs.`;
  if (objective.type === "minDiscs") return `Finish with ${objective.count}+ discs (and win).`;
  return "Win the game.";
}
