/*
 * Pure American checkers rules, AI and playout helpers, ported from
 * Gaming/checkers.js. No Phaser, no DOM: reused by the scene, the campaign
 * validator and the unit tests.
 *
 * Board cells: null empty, "r"/"b" men, "R"/"B" kings. Red moves up the
 * board (toward row 0), Black moves down (toward row 7).
 */

export const BOARD_SIZE = 8;
export const CELL_COUNT = BOARD_SIZE * BOARD_SIZE;

export type Color = "r" | "b";
export type Piece = "r" | "b" | "R" | "B";
export type Cell = Piece | null;
export type Board = readonly Cell[];

/** One jump or step. `mid` is the captured square for jumps. */
export interface StepMove {
  f: number;
  t: number;
  mid?: number;
}

/** A complete turn: one step, or a whole multi-jump chain. */
export interface TurnMove {
  steps: StepMove[];
}

export type MoveKind = "jump" | "step" | "free";

export interface MoveList {
  type: MoveKind;
  list: StepMove[];
  forced: number[];
}

export interface TurnMoveList {
  type: "jump" | "step";
  list: TurnMove[];
}

export interface LastMove {
  f: number;
  t: number;
}

export type ResultReason = "captured" | "blocked" | "draw" | "objective";

export interface GameResult {
  winner: Color | null;
  reason: ResultReason;
}

export interface GameState {
  board: Board;
  turn: Color;
  /** Square a multi-jump chain continues from, or -1. */
  chain: number;
  last: LastMove | null;
  capturedByRed: number;
  capturedByBlack: number;
  /** Plies without a capture or a crown; 80 is a draw. */
  quiet: number;
  result: GameResult | null;
}

export type CheckersObjective = { type: "win" } | { type: "capture"; count: number };

export interface BotConfig {
  depth: number;
  noise: number;
  rand: number;
  ms: number;
}

type Direction = readonly [number, number];

const ALL_DIRS: readonly Direction[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const RED_DIRS: readonly Direction[] = [
  [-1, -1],
  [-1, 1],
];
const BLACK_DIRS: readonly Direction[] = [
  [1, -1],
  [1, 1],
];

export function colorOf(piece: Piece): Color {
  return piece === "r" || piece === "R" ? "r" : "b";
}

export function isKing(piece: Piece): boolean {
  return piece === "R" || piece === "B";
}

export function opponent(color: Color): Color {
  return color === "r" ? "b" : "r";
}

export function colorName(color: Color): string {
  return color === "r" ? "Red" : "Black";
}

function dirsFor(piece: Piece): readonly Direction[] {
  if (isKing(piece)) return ALL_DIRS;
  return piece === "r" ? RED_DIRS : BLACK_DIRS;
}

export function pieceAt(board: Board, index: number): Cell {
  return board[index] ?? null;
}

/* --------------------------------- board ---------------------------------- */

export function emptyBoard(): Cell[] {
  return new Array<Cell>(CELL_COUNT).fill(null);
}

/** Legacy initial position: Black in rows 0-2, Red in rows 5-7, dark squares. */
export function standardBoard(): Cell[] {
  const board = emptyBoard();
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      if ((row + col) % 2 !== 1) continue;
      if (row < 3) board[row * 8 + col] = "b";
      else if (row > 4) board[row * 8 + col] = "r";
    }
  }
  return board;
}

/** Legacy parser: reads the first 64 characters, everything else is empty. */
export function parseBoard(text: string | null | undefined): Cell[] {
  const board = emptyBoard();
  const source = String(text ?? "");
  for (let index = 0; index < CELL_COUNT && index < source.length; index += 1) {
    const char = source[index];
    if (char === "r" || char === "b" || char === "R" || char === "B") board[index] = char;
  }
  return board;
}

export function boardToString(board: Board): string {
  return board.map((cell) => cell ?? ".").join("");
}

export function countPieces(board: Board): { red: number; black: number } {
  let red = 0;
  let black = 0;
  for (const cell of board) {
    if (!cell) continue;
    if (colorOf(cell) === "r") red += 1;
    else black += 1;
  }
  return { red, black };
}

export function initialState(board: Board, turn: Color = "r"): GameState {
  return {
    board,
    turn,
    chain: -1,
    last: null,
    capturedByRed: 0,
    capturedByBlack: 0,
    quiet: 0,
    result: null,
  };
}

/* --------------------------------- moves ---------------------------------- */

export function jumpsFor(board: Board, index: number): StepMove[] {
  const piece = pieceAt(board, index);
  if (!piece) return [];
  const row = index >> 3;
  const col = index & 7;
  const out: StepMove[] = [];
  for (const [dr, dc] of dirsFor(piece)) {
    const midRow = row + dr;
    const midCol = col + dc;
    const landRow = row + 2 * dr;
    const landCol = col + 2 * dc;
    if (landRow < 0 || landRow > 7 || landCol < 0 || landCol > 7) continue;
    const mid = pieceAt(board, midRow * 8 + midCol);
    if (mid && colorOf(mid) !== colorOf(piece) && !pieceAt(board, landRow * 8 + landCol)) {
      out.push({ f: index, t: landRow * 8 + landCol, mid: midRow * 8 + midCol });
    }
  }
  return out;
}

export function stepsFor(board: Board, index: number): StepMove[] {
  const piece = pieceAt(board, index);
  if (!piece) return [];
  const row = index >> 3;
  const col = index & 7;
  const out: StepMove[] = [];
  for (const [dr, dc] of dirsFor(piece)) {
    const nextRow = row + dr;
    const nextCol = col + dc;
    if (
      nextRow >= 0 &&
      nextRow < 8 &&
      nextCol >= 0 &&
      nextCol < 8 &&
      !pieceAt(board, nextRow * 8 + nextCol)
    ) {
      out.push({ f: index, t: nextRow * 8 + nextCol });
    }
  }
  return out;
}

/** Single-step legal moves for the side to move (chain-aware, forced jumps). */
export function movesFor(state: Pick<GameState, "board" | "turn" | "chain">): MoveList {
  if (state.chain >= 0) {
    const jumps = jumpsFor(state.board, state.chain);
    return { type: "jump", list: jumps, forced: jumps.length ? [state.chain] : [] };
  }
  const jumps: StepMove[] = [];
  const steps: StepMove[] = [];
  const forced: number[] = [];
  for (let index = 0; index < CELL_COUNT; index += 1) {
    const piece = pieceAt(state.board, index);
    if (!piece || colorOf(piece) !== state.turn) continue;
    const pieceJumps = jumpsFor(state.board, index);
    if (pieceJumps.length) {
      jumps.push(...pieceJumps);
      forced.push(index);
    } else {
      steps.push(...stepsFor(state.board, index));
    }
  }
  return jumps.length
    ? { type: "jump", list: jumps, forced }
    : { type: "step", list: steps, forced: [] };
}

/** Cheat mode: any own piece may move to any empty dark square. */
export function freeMoves(board: Board, turn: Color): MoveList {
  const list: StepMove[] = [];
  for (let from = 0; from < CELL_COUNT; from += 1) {
    const piece = pieceAt(board, from);
    if (!piece || colorOf(piece) !== turn) continue;
    for (let to = 0; to < CELL_COUNT; to += 1) {
      if (((to >> 3) + (to & 7)) % 2 !== 1 || pieceAt(board, to)) continue;
      if (to !== from) list.push({ f: from, t: to });
    }
  }
  return { type: "free", list, forced: [] };
}

/** Applies one jump to `board` in place. Returns true when the piece crowned. */
export function applyJump(board: Cell[], move: StepMove): boolean {
  const piece = pieceAt(board, move.f);
  if (!piece) return false;
  board[move.f] = null;
  if (move.mid !== undefined) board[move.mid] = null;
  const row = move.t >> 3;
  const crowned = !isKing(piece) && (piece === "r" ? row === 0 : row === 7);
  board[move.t] = crowned ? (piece.toUpperCase() as Piece) : piece;
  return crowned;
}

/** Applies one step to `board` in place. Returns true when the piece crowned. */
export function applyStep(board: Cell[], move: StepMove): boolean {
  const piece = pieceAt(board, move.f);
  if (!piece) return false;
  board[move.f] = null;
  const row = move.t >> 3;
  const crowned = !isKing(piece) && (piece === "r" ? row === 0 : row === 7);
  board[move.t] = crowned ? (piece.toUpperCase() as Piece) : piece;
  return crowned;
}

/** Full-turn sequences (whole jump chains) - used by the search. */
export function turnMoves(board: Board, color: Color): TurnMoveList {
  const out: TurnMove[] = [];
  let anyJump = false;
  const expand = (current: Board, index: number, path: StepMove[]): void => {
    const jumps = jumpsFor(current, index);
    if (!jumps.length) {
      if (path.length) out.push({ steps: path });
      return;
    }
    for (const jump of jumps) {
      const next = current.slice();
      const crowned = applyJump(next, jump);
      const steps = [...path, jump];
      if (crowned) out.push({ steps });
      else expand(next, jump.t, steps);
    }
  };
  for (let index = 0; index < CELL_COUNT; index += 1) {
    const piece = pieceAt(board, index);
    if (!piece || colorOf(piece) !== color) continue;
    if (jumpsFor(board, index).length) {
      anyJump = true;
      expand(board, index, []);
    }
  }
  if (anyJump) return { type: "jump", list: out };
  const steps: TurnMove[] = [];
  for (let index = 0; index < CELL_COUNT; index += 1) {
    const piece = pieceAt(board, index);
    if (!piece || colorOf(piece) !== color) continue;
    for (const step of stepsFor(board, index)) steps.push({ steps: [step] });
  }
  return { type: "step", list: steps };
}

export function applyFullTurn(board: Board, move: TurnMove): Board {
  const next = board.slice();
  for (const step of move.steps) {
    if (step.mid !== undefined) next[step.mid] = null;
    applyStep(next, step);
  }
  return next;
}

/* ------------------------------ turn flow ---------------------------------- */

/**
 * Applies one jump/step and advances the turn when the move (or jump chain)
 * is over. `keepTurn` is the legacy "extra turn" cheat.
 */
export function applySingleStep(state: GameState, move: StepMove, keepTurn = false): GameState {
  const board = state.board.slice();
  const piece = pieceAt(board, move.f);
  if (!piece) return state;

  let capturedByRed = state.capturedByRed;
  let capturedByBlack = state.capturedByBlack;
  if (move.mid !== undefined) {
    board[move.mid] = null;
    if (colorOf(piece) === "r") capturedByRed += 1;
    else capturedByBlack += 1;
  }
  const crowned =
    move.mid !== undefined ? applyJump(board, move) : applyStep(board, move);

  const next: GameState = {
    ...state,
    board,
    last: { f: move.f, t: move.t },
    capturedByRed,
    capturedByBlack,
  };

  if (move.mid !== undefined) {
    next.quiet = 0;
    if (!crowned && jumpsFor(board, move.t).length > 0) {
      next.chain = move.t;
      return next;
    }
  } else {
    next.quiet = crowned ? 0 : state.quiet + 1;
  }
  return finishTurn(next, keepTurn);
}

/** Legacy finishTurn(): hands over the turn, detects a blocked side and draws. */
export function finishTurn(state: GameState, keepTurn = false): GameState {
  const mover = state.turn;
  const nextTurn = keepTurn ? mover : opponent(mover);
  const next: GameState = { ...state, chain: -1, turn: nextTurn };
  if (movesFor(next).list.length === 0) {
    const hasPieces = next.board.some((cell) => cell !== null && colorOf(cell) === nextTurn);
    return {
      ...next,
      result: { winner: opponent(nextTurn), reason: hasPieces ? "blocked" : "captured" },
    };
  }
  if (next.quiet >= 80) {
    return { ...next, result: { winner: null, reason: "draw" } };
  }
  return next;
}

/* ---------------------------------- AI ------------------------------------- */

export function evalBoard(board: Board, color: Color): number {
  let score = 0;
  for (let index = 0; index < CELL_COUNT; index += 1) {
    const piece = pieceAt(board, index);
    if (!piece) continue;
    const pieceColor = colorOf(piece);
    const row = index >> 3;
    const col = index & 7;
    let value: number;
    if (isKing(piece)) {
      value = 170 + (3.5 - Math.abs(col - 3.5)) * 2;
    } else {
      value =
        100 +
        (pieceColor === "r" ? 7 - row : row) * 4 +
        (3.5 - Math.abs(col - 3.5)) * 3;
      if ((pieceColor === "r" && row === 7) || (pieceColor === "b" && row === 0)) value += 6;
      if (col === 0 || col === 7) value += 2;
    }
    score += pieceColor === color ? value : -value;
  }
  return score;
}

function orderMoves(board: Board, moves: TurnMoveList): void {
  const score = (move: TurnMove): number => {
    const last = move.steps[move.steps.length - 1];
    const first = move.steps[0];
    if (!last || !first) return 0;
    const piece = pieceAt(board, first.f);
    if (!piece) return 0;
    const row = last.t >> 3;
    const crown = !isKing(piece) && (piece === "r" ? row === 0 : row === 7);
    return move.steps.length * 10 + (crown ? 6 : 0);
  };
  moves.list.sort((a, b) => score(b) - score(a));
}

const ABORT = Symbol("checkers-search-abort");

interface SearchContext {
  nodes: number;
  deadline: number;
  now: (() => number) | null;
}

function negamax(
  board: Board,
  color: Color,
  depth: number,
  alpha: number,
  beta: number,
  ctx: SearchContext,
): number {
  ctx.nodes += 1;
  if ((ctx.nodes & 255) === 0 && ctx.now && ctx.now() > ctx.deadline) throw ABORT;
  const moves = turnMoves(board, color);
  if (!moves.list.length) return -(100000 + depth);
  if (depth <= 0) return evalBoard(board, color);
  orderMoves(board, moves);
  let best = Number.NEGATIVE_INFINITY;
  for (const move of moves.list) {
    const next = applyFullTurn(board, move);
    const score = -negamax(next, opponent(color), depth - 1, -beta, -alpha, ctx);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * Ported legacy bot: iterative deepening with an evaluation-noise term and a
 * random blunder chance. Pass a fixed `now` for deterministic tests.
 */
export function chooseBotMove(
  board: Board,
  color: Color,
  config: BotConfig,
  random: () => number = Math.random,
  now: (() => number) | null = null,
): TurnMove | null {
  const moves = turnMoves(board, color);
  if (!moves.list.length) return null;
  const first = moves.list[0];
  if (!first) return null;
  if (moves.list.length === 1) return first;
  if (config.rand > 0 && random() < config.rand) {
    const index = Math.min(moves.list.length - 1, Math.floor(random() * moves.list.length));
    return moves.list[index] ?? first;
  }
  orderMoves(board, moves);
  const deadline = now ? now() + config.ms : Number.POSITIVE_INFINITY;
  const ctx: SearchContext = { nodes: 0, deadline, now };
  let pick = first;
  for (let depth = 1; depth <= config.depth; depth += 1) {
    try {
      let best = Number.NEGATIVE_INFINITY;
      let current: TurnMove | null = null;
      for (const move of moves.list) {
        const next = applyFullTurn(board, move);
        let score = -negamax(next, opponent(color), depth - 1, -1e9, 1e9, ctx);
        score += (random() * 2 - 1) * config.noise;
        if (score > best) {
          best = score;
          current = move;
        }
      }
      if (current) {
        pick = current;
        moves.list = [pick, ...moves.list.filter((move) => move !== pick)];
      }
    } catch (error) {
      if (error === ABORT) break;
      throw error;
    }
  }
  return pick;
}

/** Deterministic best move (no noise, no blunder chance) used by hints. */
export function bestTurnMove(board: Board, color: Color, depth = 4): TurnMove | null {
  return chooseBotMove(
    board,
    color,
    { depth, noise: 0, rand: 0, ms: 0 },
    mulberry32(0x1eaf),
    null,
  );
}

/* -------------------------------- playout ---------------------------------- */

export interface PlayoutResult {
  plies: number;
  winner: Color | null;
  reason: ResultReason | "limit";
  redPieces: number;
  blackPieces: number;
}

/**
 * Deterministic greedy-vs-greedy playout used by the campaign validator.
 * Guaranteed to terminate: the 80-quiet-ply draw rule or `maxPlies` stops it.
 */
export function playOut(board: Board, turn: Color, maxPlies = 240): PlayoutResult {
  const random = mulberry32(0x5eed);
  let state = initialState(board, turn);
  let plies = 0;
  while (!state.result && plies < maxPlies) {
    const move = chooseBotMove(
      state.board,
      state.turn,
      { depth: 2, noise: 0, rand: 0, ms: 0 },
      random,
      null,
    );
    if (!move) break;
    for (const step of move.steps) {
      if (state.result || plies >= maxPlies) break;
      state = applySingleStep(state, step);
      plies += 1;
    }
  }
  const pieces = countPieces(state.board);
  return {
    plies,
    winner: state.result?.winner ?? null,
    reason: state.result?.reason ?? "limit",
    redPieces: pieces.red,
    blackPieces: pieces.black,
  };
}

/* --------------------------------- helpers --------------------------------- */

export function objectiveText(objective: CheckersObjective | null | undefined): string {
  if (!objective) return "Win the game";
  if (objective.type === "capture") return `Capture ${objective.count}+ pieces and win`;
  return "Win the game";
}

/** Legacy seeded RNG (mulberry32), shared by the generator and the playout. */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
