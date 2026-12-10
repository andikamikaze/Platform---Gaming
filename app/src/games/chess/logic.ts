/*
 * Pure chess rules, evaluation, search, cat-bot AI and notation, ported from
 * Gaming/chess.js. No Phaser, no DOM: reused by the scene, the campaign
 * validator and the unit tests.
 *
 * Board cells are null or a two-character piece: colour ("w"/"b") + type
 * ("p"/"n"/"b"/"r"/"q"/"k"). Index 0 is a8, index 63 is h1.
 */

export const FILES = "abcdefgh";

export type Color = "w" | "b";
export type PieceType = "p" | "n" | "b" | "r" | "q" | "k";
export type Piece = `${Color}${PieceType}`;
export type Cell = Piece | null;
export type Board = Cell[];

export const WHITE: Color = "w";
export const BLACK: Color = "b";

export interface Castling {
  K: boolean;
  Q: boolean;
  k: boolean;
  q: boolean;
}

export type MoveFlag = "" | "pp" | "dp" | "ep" | "ck" | "cq";

export interface Move {
  f: number;
  t: number;
  flag: MoveFlag;
}

export type MoveClass =
  | "book"
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "inaccuracy"
  | "mistake"
  | "miss"
  | "blunder";

export interface MoveRecord {
  f: number;
  t: number;
  san: string;
  cls: MoveClass;
}

export interface LastMove {
  f: number;
  t: number;
}

export type GameOverKind = "mate" | "stale" | "material" | "fifty" | "repeat";

export interface GameOver {
  kind: GameOverKind;
  win: Color | null;
}

/** Full mutable game state; a superset of the search's LiteState. */
export interface ChessState {
  b: Board;
  turn: Color;
  cast: Castling;
  ep: number;
  /** Pieces captured by White / by Black (legacy naming). */
  capW: Piece[];
  capB: Piece[];
  last: LastMove | null;
  moves: MoveRecord[];
  over: GameOver | null;
  eval: number;
  /** Half-moves since a pawn move or capture; 100 is the 50-move draw. */
  half: number;
  /** Repetition keys, oldest first. */
  keys: string[];
  /** Seat colours: [campaign player, opponent]. */
  seats: [Color, Color];
}

/** The subset the rules and search need. */
export interface LiteState {
  b: Board;
  cast: Castling;
  ep: number;
}

export const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

const PIECE_VALUE: Record<PieceType, number> = {
  p: 100,
  n: 305,
  b: 330,
  r: 500,
  q: 920,
  k: 20000,
};

type Direction = readonly [number, number];

const KNIGHT_DIRS: readonly Direction[] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];
const KING_DIRS: readonly Direction[] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];
const DIAGONAL_DIRS: readonly Direction[] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
const ORTHOGONAL_DIRS: readonly Direction[] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export const MATE_SCORE = 100000;
const INFINITY_SCORE = 1e9;

/* ------------------------------- primitives ------------------------------- */

export function pieceColor(piece: Piece): Color {
  return piece.charCodeAt(0) === 119 ? WHITE : BLACK;
}

export function pieceType(piece: Piece): PieceType {
  const type = piece.charAt(1);
  if (type === "p" || type === "n" || type === "b" || type === "r" || type === "q" || type === "k") {
    return type;
  }
  return "p";
}

export function pieceValue(piece: Piece): number {
  return PIECE_VALUE[pieceType(piece)];
}

export function opponent(color: Color): Color {
  return color === WHITE ? BLACK : WHITE;
}

export function colorName(color: Color): string {
  return color === WHITE ? "White" : "Black";
}

export function squareName(index: number): string {
  return FILES[index & 7] + String(8 - (index >> 3));
}

export function emptyBoard(): Board {
  return new Array<Cell>(64).fill(null);
}

export function kingSquare(board: Board, color: Color): number {
  const king = `${color}k` as Piece;
  for (let index = 0; index < 64; index += 1) {
    if (board[index] === king) return index;
  }
  return -1;
}

export function isAttacked(board: Board, square: number, by: Color): boolean {
  if (square < 0 || square > 63) return false;
  const row = square >> 3;
  const col = square & 7;
  const pawnRow = by === WHITE ? row + 1 : row - 1;
  if (pawnRow >= 0 && pawnRow < 8) {
    const pawn = `${by}p` as Piece;
    if (col > 0 && board[pawnRow * 8 + col - 1] === pawn) return true;
    if (col < 7 && board[pawnRow * 8 + col + 1] === pawn) return true;
  }
  const knight = `${by}n` as Piece;
  for (const [dr, dc] of KNIGHT_DIRS) {
    const rr = row + dr;
    const cc = col + dc;
    if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr * 8 + cc] === knight) return true;
  }
  const king = `${by}k` as Piece;
  for (const [dr, dc] of KING_DIRS) {
    const rr = row + dr;
    const cc = col + dc;
    if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr * 8 + cc] === king) return true;
  }
  const slide = (dirs: readonly Direction[], first: PieceType, second: PieceType): boolean => {
    for (const [dr, dc] of dirs) {
      let rr = row + dr;
      let cc = col + dc;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        const piece = board[rr * 8 + cc];
        if (piece) {
          if (pieceColor(piece) === by) {
            const type = pieceType(piece);
            if (type === first || type === second) return true;
          }
          break;
        }
        rr += dr;
        cc += dc;
      }
    }
    return false;
  };
  return slide(DIAGONAL_DIRS, "b", "q") || slide(ORTHOGONAL_DIRS, "r", "q");
}

export function inCheck(board: Board, color: Color): boolean {
  return isAttacked(board, kingSquare(board, color), opponent(color));
}

/* -------------------------------- move gen -------------------------------- */

export function pseudoMoves(
  board: Board,
  cast: Castling,
  ep: number,
  color: Color,
): Move[] {
  const moves: Move[] = [];
  for (let index = 0; index < 64; index += 1) {
    const piece = board[index];
    if (!piece || pieceColor(piece) !== color) continue;
    const row = index >> 3;
    const col = index & 7;
    const type = pieceType(piece);

    if (type === "p") {
      const step = color === WHITE ? -1 : 1;
      const nextRow = row + step;
      if (nextRow >= 0 && nextRow < 8) {
        const promo: MoveFlag = nextRow === 0 || nextRow === 7 ? "pp" : "";
        if (!board[nextRow * 8 + col]) {
          moves.push({ f: index, t: nextRow * 8 + col, flag: promo });
          const doubleRow = row + 2 * step;
          if (row === (color === WHITE ? 6 : 1) && !board[doubleRow * 8 + col]) {
            moves.push({ f: index, t: doubleRow * 8 + col, flag: "dp" });
          }
        }
        for (const dc of [-1, 1]) {
          const c2 = col + dc;
          if (c2 < 0 || c2 > 7) continue;
          const target = nextRow * 8 + c2;
          const other = board[target];
          if (other && pieceColor(other) !== color) {
            moves.push({ f: index, t: target, flag: promo });
          } else if (!other && target === ep) {
            moves.push({ f: index, t: target, flag: "ep" });
          }
        }
      }
    } else if (type === "n" || type === "k") {
      const dirs = type === "n" ? KNIGHT_DIRS : KING_DIRS;
      for (const [dr, dc] of dirs) {
        const rr = row + dr;
        const cc = col + dc;
        if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
        const other = board[rr * 8 + cc];
        if (!other || pieceColor(other) !== color) {
          moves.push({ f: index, t: rr * 8 + cc, flag: "" });
        }
      }
      if (type === "k" && index === (color === WHITE ? 60 : 4)) {
        const enemy = opponent(color);
        const rook = `${color}r` as Piece;
        const kingSide = color === WHITE ? cast.K : cast.k;
        const queenSide = color === WHITE ? cast.Q : cast.q;
        const rookH = color === WHITE ? 63 : 7;
        const rookA = color === WHITE ? 56 : 0;
        if (
          kingSide &&
          board[rookH] === rook &&
          !board[index + 1] &&
          !board[index + 2] &&
          !isAttacked(board, index, enemy) &&
          !isAttacked(board, index + 1, enemy) &&
          !isAttacked(board, index + 2, enemy)
        ) {
          moves.push({ f: index, t: index + 2, flag: "ck" });
        }
        if (
          queenSide &&
          board[rookA] === rook &&
          !board[index - 1] &&
          !board[index - 2] &&
          !board[index - 3] &&
          !isAttacked(board, index, enemy) &&
          !isAttacked(board, index - 1, enemy) &&
          !isAttacked(board, index - 2, enemy)
        ) {
          moves.push({ f: index, t: index - 2, flag: "cq" });
        }
      }
    } else {
      const dirs =
        type === "b" ? DIAGONAL_DIRS : type === "r" ? ORTHOGONAL_DIRS : [...DIAGONAL_DIRS, ...ORTHOGONAL_DIRS];
      for (const [dr, dc] of dirs) {
        let rr = row + dr;
        let cc = col + dc;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
          const other = board[rr * 8 + cc];
          if (!other) {
            moves.push({ f: index, t: rr * 8 + cc, flag: "" });
          } else {
            if (pieceColor(other) !== color) {
              moves.push({ f: index, t: rr * 8 + cc, flag: "" });
            }
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
    }
  }
  return moves;
}

/** Applies a move to a lite state (mutating it) and returns the captured cell. */
export function applyMove(state: LiteState, move: Move): Cell {
  const board = state.b;
  const piece = board[move.f];
  if (!piece) return null;
  const color = pieceColor(piece);
  let captured: Cell = board[move.t] ?? null;
  board[move.t] = piece;
  board[move.f] = null;

  if (move.flag === "pp") {
    board[move.t] = `${color}q` as Piece;
  } else if (move.flag === "ep") {
    const victim = move.t + (color === WHITE ? 8 : -8);
    captured = board[victim] ?? null;
    board[victim] = null;
  } else if (move.flag === "ck") {
    board[move.t - 1] = board[move.t + 1] ?? null;
    board[move.t + 1] = null;
  } else if (move.flag === "cq") {
    board[move.t + 1] = board[move.t - 2] ?? null;
    board[move.t - 2] = null;
  }

  const cast = state.cast;
  if (pieceType(piece) === "k") {
    if (color === WHITE) {
      cast.K = false;
      cast.Q = false;
    } else {
      cast.k = false;
      cast.q = false;
    }
  }
  if (move.f === 63 || move.t === 63) cast.K = false;
  if (move.f === 56 || move.t === 56) cast.Q = false;
  if (move.f === 7 || move.t === 7) cast.k = false;
  if (move.f === 0 || move.t === 0) cast.q = false;
  state.ep = move.flag === "dp" ? (move.f + move.t) / 2 : -1;
  return captured;
}

export function cloneLite(state: LiteState): LiteState {
  return {
    b: state.b.slice(),
    cast: { K: state.cast.K, Q: state.cast.Q, k: state.cast.k, q: state.cast.q },
    ep: state.ep,
  };
}

export function legalMoves(
  board: Board,
  cast: Castling,
  ep: number,
  color: Color,
): Move[] {
  const out: Move[] = [];
  for (const move of pseudoMoves(board, cast, ep, color)) {
    const next: LiteState = {
      b: board.slice(),
      cast: { K: cast.K, Q: cast.Q, k: cast.k, q: cast.q },
      ep,
    };
    applyMove(next, move);
    if (!isAttacked(next.b, kingSquare(next.b, color), opponent(color))) out.push(move);
  }
  return out;
}

export function movesFor(state: Pick<ChessState, "b" | "cast" | "ep" | "turn">): Move[] {
  return legalMoves(state.b, state.cast, state.ep, state.turn);
}

/* ---------------------------------- state --------------------------------- */

export function initialState(): ChessState {
  const parsed = parseFen(START_FEN);
  return {
    b: parsed.b,
    turn: parsed.turn,
    cast: parsed.cast,
    ep: parsed.ep,
    capW: [],
    capB: [],
    last: null,
    moves: [],
    over: null,
    eval: 0,
    half: parsed.half,
    keys: [],
    seats: [WHITE, BLACK],
  };
}

export function cloneState(state: ChessState): ChessState {
  return {
    b: state.b.slice(),
    turn: state.turn,
    cast: { ...state.cast },
    ep: state.ep,
    capW: state.capW.slice(),
    capB: state.capB.slice(),
    last: state.last ? { f: state.last.f, t: state.last.t } : null,
    moves: state.moves.map((move) => ({ ...move })),
    over: state.over ? { ...state.over } : null,
    eval: state.eval,
    half: state.half,
    keys: state.keys.slice(),
    seats: [state.seats[0], state.seats[1]],
  };
}

export function positionKey(state: Pick<ChessState, "b" | "turn" | "cast" | "ep">): string {
  const board = state.b.map((cell) => cell ?? ".").join("");
  const cast =
    (state.cast.K ? "K" : "") +
    (state.cast.Q ? "Q" : "") +
    (state.cast.k ? "k" : "") +
    (state.cast.q ? "q" : "");
  return `${board}|${state.turn}|${cast}|${state.ep}`;
}

/** Recomputes mate/stalemate/insufficient/50-move/threefold after a move. */
export function recomputeGameOver(state: ChessState): GameOver | null {
  state.over = null;
  const legal = legalMoves(state.b, state.cast, state.ep, state.turn);
  if (legal.length === 0) {
    state.over = inCheck(state.b, state.turn)
      ? { kind: "mate", win: opponent(state.turn) }
      : { kind: "stale", win: null };
  } else if (insufficientMaterial(state.b)) {
    state.over = { kind: "material", win: null };
  } else if (state.half >= 100) {
    state.over = { kind: "fifty", win: null };
  } else {
    const key = state.keys[state.keys.length - 1];
    let count = 0;
    for (const entry of state.keys) if (entry === key) count += 1;
    if (count >= 3) state.over = { kind: "repeat", win: null };
  }
  return state.over;
}

export function insufficientMaterial(board: Board): boolean {
  const minor: { type: PieceType; square: number }[] = [];
  for (let index = 0; index < 64; index += 1) {
    const piece = board[index];
    if (!piece || pieceType(piece) === "k") continue;
    const type = pieceType(piece);
    if (type === "b" || type === "n") {
      minor.push({ type, square: ((index >> 3) + (index & 7)) & 1 });
    } else {
      return false;
    }
  }
  if (minor.length <= 1) return true;
  return (
    minor.every((entry) => entry.type === "b") &&
    minor.every((entry) => entry.square === minor[0]?.square)
  );
}

/* ------------------------------ FEN handling ------------------------------ */

export interface ParsedFen {
  b: Board;
  turn: Color;
  cast: Castling;
  ep: number;
  half: number;
}

export function parseFen(fen: string): ParsedFen {
  const parts = String(fen ?? "").trim().split(/\s+/);
  const rows = (parts[0] ?? "").split("/");
  const board = emptyBoard();
  for (let row = 0; row < 8; row += 1) {
    const line = rows[row] ?? "";
    let col = 0;
    for (let index = 0; index < line.length && col < 8; index += 1) {
      const char = line[index] ?? "";
      if (char >= "1" && char <= "8") {
        col += Number.parseInt(char, 10);
        continue;
      }
      const color: Color = char === char.toUpperCase() ? WHITE : BLACK;
      const type = char.toLowerCase();
      if (type === "p" || type === "n" || type === "b" || type === "r" || type === "q" || type === "k") {
        board[row * 8 + col] = `${color}${type}` as Piece;
      }
      col += 1;
    }
  }
  const turn: Color = parts[1] === "b" ? BLACK : WHITE;
  const castText = parts[2] ?? "-";
  const epText = parts[3] ?? "-";
  let ep = -1;
  if (epText && epText !== "-") {
    const file = FILES.indexOf(epText.charAt(0));
    const rank = Number.parseInt(epText.charAt(1), 10);
    if (file >= 0 && rank >= 1 && rank <= 8) ep = (8 - rank) * 8 + file;
  }
  const half = Number.parseInt(parts[4] ?? "0", 10) || 0;
  return {
    b: board,
    turn,
    cast: {
      K: castText.includes("K"),
      Q: castText.includes("Q"),
      k: castText.includes("k"),
      q: castText.includes("q"),
    },
    ep,
    half,
  };
}

/** Structural FEN problems shared by the level validator and the generator. */
export function fenProblems(fen: string): string[] {
  const problems: string[] = [];
  const parts = String(fen ?? "").trim().split(/\s+/);
  const rows = (parts[0] ?? "").split("/");
  if (rows.length !== 8) problems.push(`Expected 8 ranks, got ${rows.length}.`);
  for (const [index, row] of rows.entries()) {
    let width = 0;
    for (const char of row) {
      if (char >= "1" && char <= "8") width += Number.parseInt(char, 10);
      else width += 1;
    }
    if (width !== 8) problems.push(`Rank ${8 - index} covers ${width} files, expected 8.`);
  }
  const parsed = parseFen(fen);
  const whiteKings = parsed.b.filter((cell) => cell === "wk").length;
  const blackKings = parsed.b.filter((cell) => cell === "bk").length;
  if (whiteKings !== 1) problems.push(`White must have exactly one king, found ${whiteKings}.`);
  if (blackKings !== 1) problems.push(`Black must have exactly one king, found ${blackKings}.`);
  for (let index = 0; index < 64; index += 1) {
    const cell = parsed.b[index];
    if (!cell || pieceType(cell) !== "p") continue;
    const row = index >> 3;
    if (row === 0 || row === 7) problems.push(`Pawn on the back rank at ${squareName(index)}.`);
  }
  if (parts[1] !== undefined && parts[1] !== "w" && parts[1] !== "b") {
    problems.push(`Side to move must be w or b, got ${parts[1]}.`);
  }
  return problems;
}

/* -------------------------------- valuation ------------------------------- */

export function materialEval(board: Board): number {
  let score = 0;
  for (const cell of board) {
    if (!cell || pieceType(cell) === "k") continue;
    const value = PIECE_VALUE[pieceType(cell)];
    score += pieceColor(cell) === WHITE ? value : -value;
  }
  return score;
}

/** White-positive positional evaluation (legacy evalW). */
export function evaluateBoard(board: Board): number {
  let score = 0;
  let material = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  for (const cell of board) {
    if (cell && pieceType(cell) !== "k") material += PIECE_VALUE[pieceType(cell)];
  }
  const endgame = material < 2600;
  for (let index = 0; index < 64; index += 1) {
    const cell = board[index];
    if (!cell) continue;
    const row = index >> 3;
    const col = index & 7;
    const type = pieceType(cell);
    const white = pieceColor(cell) === WHITE;
    const center = 3.5 - Math.abs(col - 3.5) + (3.5 - Math.abs(row - 3.5));
    let value = PIECE_VALUE[type];
    if (type === "p") {
      value += (white ? 6 - row : row - 1) * 6 + (col > 1 && col < 6 ? 4 : 0);
      if (white ? row < 3 : row > 4) value += 12;
    } else if (type === "n") {
      value += center * 4 - (col === 0 || col === 7 || row === 0 || row === 7 ? 8 : 0);
    } else if (type === "b") {
      value += center * 2;
      if (white) whiteBishops += 1;
      else blackBishops += 1;
    } else if (type === "r") {
      value += (col === 3 || col === 4 ? 4 : 0) + ((white ? row === 1 : row === 6) ? 14 : 0);
    } else if (type === "q") {
      value += center;
    } else if (type === "k") {
      if (endgame) value += center * 4;
      else {
        value += ((white ? row === 7 : row === 0) ? 10 : 0) - center * 3;
        if ((white ? row === 7 : row === 0) && (col === 2 || col === 6)) value += 12;
      }
    }
    score += white ? value : -value;
  }
  if (whiteBishops >= 2) score += 28;
  if (blackBishops >= 2) score -= 28;
  return score;
}

/* --------------------------------- search --------------------------------- */

export interface ScoredMove {
  m: Move;
  v: number;
}

function moveScore(board: Board, move: Move): number {
  let score = 0;
  const victim = board[move.t];
  const attacker = board[move.f];
  if (victim) score += 10 * PIECE_VALUE[pieceType(victim)];
  if (attacker) score -= PIECE_VALUE[pieceType(attacker)];
  if (move.flag === "ep") score += 900;
  if (move.flag === "pp") score += 800;
  return score;
}

function orderMoves(board: Board, moves: Move[]): void {
  moves.sort((a, b) => moveScore(board, b) - moveScore(board, a));
}

function qsearch(
  state: LiteState,
  alpha: number,
  beta: number,
  ply: number,
  color: Color,
  qdepth: number,
): number {
  const check = inCheck(state.b, color);
  const stand = (color === WHITE ? 1 : -1) * evaluateBoard(state.b);
  let lower = alpha;
  if (!check) {
    if (stand >= beta) return beta;
    if (stand > lower) lower = stand;
  }
  if (qdepth >= 4) return check ? stand : lower;
  let moves = legalMoves(state.b, state.cast, state.ep, color);
  if (!moves.length) return check ? -MATE_SCORE + ply : 0;
  if (!check) {
    moves = moves.filter((move) => state.b[move.t] || move.flag === "ep" || move.flag === "pp");
    if (!moves.length) return lower;
  }
  orderMoves(state.b, moves);
  for (const move of moves) {
    const next = cloneLite(state);
    applyMove(next, move);
    const value = -qsearch(next, -beta, -lower, ply + 1, opponent(color), qdepth + 1);
    if (value >= beta) return beta;
    if (value > lower) lower = value;
  }
  return lower;
}

function negamax(
  state: LiteState,
  depth: number,
  alpha: number,
  beta: number,
  ply: number,
  color: Color,
  useQuiescence: boolean,
): number {
  if (depth <= 0) {
    return useQuiescence
      ? qsearch(state, alpha, beta, ply, color, 0)
      : (color === WHITE ? 1 : -1) * evaluateBoard(state.b);
  }
  const moves = legalMoves(state.b, state.cast, state.ep, color);
  if (!moves.length) return inCheck(state.b, color) ? -MATE_SCORE + ply : 0;
  orderMoves(state.b, moves);
  let lower = alpha;
  for (const move of moves) {
    const next = cloneLite(state);
    applyMove(next, move);
    const value = -negamax(next, depth - 1, -beta, -lower, ply + 1, opponent(color), useQuiescence);
    if (value >= beta) return beta;
    if (value > lower) lower = value;
  }
  return lower;
}

/** Exact-ish score for every root move (full window), sorted best first. */
export function analyzeScores(
  state: ChessState,
  depth: number,
  moves: readonly Move[],
  useQuiescence: boolean,
): ScoredMove[] {
  const out: ScoredMove[] = [];
  for (const move of moves) {
    const next: LiteState = {
      b: state.b.slice(),
      cast: { ...state.cast },
      ep: state.ep,
    };
    applyMove(next, move);
    const value = -negamax(next, depth - 1, -INFINITY_SCORE, INFINITY_SCORE, 1, opponent(state.turn), useQuiescence);
    out.push({ m: move, v: value });
  }
  out.sort((a, b) => b.v - a.v);
  return out;
}

/** Deterministic best move for hints and book-less openings. */
export function bestMove(state: ChessState, depth = 3): Move | null {
  const scored = analyzeScores(state, depth, movesFor(state), true);
  return scored[0]?.m ?? null;
}

/* ------------------------------- cat-bot AI ------------------------------- */

export interface CatBot {
  elo: number;
  name: string;
  depth: number;
  q: boolean;
  maxLoss: number;
  weakness: number;
  noise: number;
}

/*
 * Elo labels follow Chess.com's cat bots: the four real strengths plus the
 * "1 Elo" Mittens joke (actually full strength). The bot scores every legal
 * move like Stockfish's Skill Level, keeps candidates inside an Elo-scaled
 * loss ceiling, then pushes weaker moves so mistakes look human.
 */
export const CAT_BOTS: readonly CatBot[] = [
  { elo: 800, name: "Scaredy Cat", depth: 1, q: false, maxLoss: 380, weakness: 116, noise: 90 },
  { elo: 1000, name: "Angry Cat", depth: 2, q: true, maxLoss: 230, weakness: 110, noise: 50 },
  { elo: 1200, name: "Mr. Grumpers", depth: 2, q: true, maxLoss: 140, weakness: 102, noise: 22 },
  { elo: 1400, name: "Catspurrov", depth: 3, q: true, maxLoss: 85, weakness: 92, noise: 8 },
  { elo: 1, name: "Mittens (?)", depth: 4, q: true, maxLoss: 0, weakness: 0, noise: 0 },
];

export function catPick(
  state: ChessState,
  config: CatBot,
  random: () => number = Math.random,
): Move | null {
  const scored = analyzeScores(state, config.depth, movesFor(state), config.q);
  const bestEntry = scored[0];
  if (!bestEntry) return null;
  const best = bestEntry.v;
  const pool = scored.filter((entry) => best - entry.v <= config.maxLoss);
  const candidates = pool.slice(0, 4);
  const last = candidates[candidates.length - 1];
  const delta = last ? Math.min(best - last.v, PIECE_VALUE.p) : 0;
  let pick = bestEntry.m;
  let top = -INFINITY_SCORE;
  for (const entry of candidates) {
    const push = config.weakness
      ? (config.weakness * (best - entry.v) + delta * Math.floor(random() * config.weakness)) / 128
      : 0;
    const value = entry.v + push + (random() * 2 - 1) * config.noise;
    if (value >= top) {
      top = value;
      pick = entry.m;
    }
  }
  return pick;
}

/* ------------------------------ opening book ------------------------------ */

function squareIndex(name: string): number {
  return (8 - Number.parseInt(name.charAt(1), 10)) * 8 + FILES.indexOf(name.charAt(0));
}

function moveKey(text: string): number {
  return squareIndex(text.slice(0, 2)) * 64 + squareIndex(text.slice(2, 4));
}

const BOOK_LINES: readonly (readonly number[])[] = [
  "e2e4 e7e5 g1f3 b8c6 f1b5",
  "e2e4 e7e5 g1f3 b8c6 f1c4 f8c5",
  "e2e4 e7e5 g1f3 b8c6 d2d4",
  "e2e4 e7e5 g1f3 g8f6",
  "e2e4 e7e5 f2f4",
  "e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4",
  "e2e4 c7c5 b1c3",
  "e2e4 e7e6 d2d4 d7d5",
  "e2e4 c7c6 d2d4 d7d5",
  "e2e4 d7d5 e4d5",
  "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6",
  "d2d4 d7d5 c2c4 c7c6",
  "d2d4 d7d5 c2c4 d5c4",
  "d2d4 g8f6 c2c4 e7e6 g1f3 d7d5",
  "d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6",
  "d2d4 f7f5",
  "g1f3 d7d5 g2g3",
  "g1f3 g8f6 c2c4",
  "c2c4 e7e5 b1c3",
  "c2c4 g8f6 b1c3",
].map((line) => line.split(" ").map(moveKey));

function isBook(moves: readonly MoveRecord[], move: Move): boolean {
  const sequence = moves.map((entry) => entry.f * 64 + entry.t).concat(move.f * 64 + move.t);
  if (sequence.length > 12) return false;
  return BOOK_LINES.some(
    (line) => line.length >= sequence.length && sequence.every((value, index) => line[index] === value),
  );
}

/* --------------------------- move classification -------------------------- */

function cheapAttacker(board: Board, square: number, by: Color): number {
  const row = square >> 3;
  const col = square & 7;
  let min = Number.POSITIVE_INFINITY;
  const pawnRow = by === WHITE ? row + 1 : row - 1;
  if (pawnRow >= 0 && pawnRow < 8) {
    const pawn = `${by}p` as Piece;
    if ((col > 0 && board[pawnRow * 8 + col - 1] === pawn) || (col < 7 && board[pawnRow * 8 + col + 1] === pawn)) {
      min = 100;
    }
  }
  for (const [dr, dc] of KNIGHT_DIRS) {
    const rr = row + dr;
    const cc = col + dc;
    if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr * 8 + cc] === `${by}n`) {
      min = Math.min(min, PIECE_VALUE.n);
    }
  }
  for (const [dr, dc] of KING_DIRS) {
    const rr = row + dr;
    const cc = col + dc;
    if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr * 8 + cc] === `${by}k`) {
      min = Math.min(min, PIECE_VALUE.k);
    }
  }
  const slide = (dirs: readonly Direction[], first: PieceType, second: PieceType): void => {
    for (const [dr, dc] of dirs) {
      let rr = row + dr;
      let cc = col + dc;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
        const piece = board[rr * 8 + cc];
        if (piece) {
          if (pieceColor(piece) === by) {
            const type = pieceType(piece);
            if (type === first || type === second) min = Math.min(min, PIECE_VALUE[type]);
          }
          break;
        }
        rr += dr;
        cc += dc;
      }
    }
  };
  slide(DIAGONAL_DIRS, "b", "q");
  slide(ORTHOGONAL_DIRS, "r", "q");
  return min;
}

function isSacrifice(state: ChessState, move: Move): boolean {
  const piece = state.b[move.f];
  if (!piece || PIECE_VALUE[pieceType(piece)] < 300 || move.flag === "ck" || move.flag === "cq") {
    return false;
  }
  const next = cloneLite(state);
  const captured = applyMove(next, move);
  if (captured && PIECE_VALUE[pieceType(captured)] >= PIECE_VALUE[pieceType(piece)]) return false;
  if (!isAttacked(next.b, move.t, opponent(pieceColor(piece)))) return false;
  const defended = isAttacked(next.b, move.t, pieceColor(piece));
  return !defended || cheapAttacker(next.b, move.t, opponent(pieceColor(piece))) < PIECE_VALUE[pieceType(piece)];
}

export interface MoveAnalysis {
  cls: MoveClass;
  /** White-positive evaluation after the move, in centipawns. */
  ev: number;
}

export function classifyMove(
  state: ChessState,
  move: Move,
  legal: readonly Move[],
  scores: readonly ScoredMove[],
): MoveAnalysis {
  const mover = state.turn;
  const bestEntry = scores[0];
  if (!bestEntry) return { cls: "good", ev: 0 };
  const hit = scores.find((entry) => entry.m.f === move.f && entry.m.t === move.t);
  const played = hit ? hit.v : bestEntry.v;
  const best = bestEntry.v;
  const second = scores.length > 1 ? (scores[1]?.v ?? -INFINITY_SCORE) : -INFINITY_SCORE;
  const centipawnLoss = Math.max(0, best - played);
  const ev = mover === WHITE ? played : -played;
  let cls: MoveClass;
  if (isBook(state.moves, move)) cls = "book";
  else if (centipawnLoss <= 25 && played >= -40 && isSacrifice(state, move)) cls = "brilliant";
  else if (
    centipawnLoss <= 15 &&
    (legal.length === 1 ||
      (second <= best - 160 && scores.filter((entry) => entry.v >= best - 30).length === 1))
  ) {
    cls = "great";
  } else if (centipawnLoss <= 8) cls = "best";
  else if (
    (best >= 280 && centipawnLoss >= 200 && played >= -60) ||
    (best > MATE_SCORE - 200 && played < MATE_SCORE - 200 && played > -(MATE_SCORE - 200))
  ) {
    cls = "miss";
  } else if (centipawnLoss >= 300) cls = "blunder";
  else if (centipawnLoss >= 130) cls = "mistake";
  else if (centipawnLoss >= 55) cls = "inaccuracy";
  else if (centipawnLoss <= 25) cls = "excellent";
  else cls = "good";
  return { cls, ev };
}

/* ----------------------------------- SAN ---------------------------------- */

export function sanDisambiguation(
  move: Move,
  piece: Piece,
  legal: readonly Move[],
  board: Board,
): string {
  const type = pieceType(piece);
  if (type === "p" || type === "k") return "";
  const rivals = legal.filter(
    (entry) => entry.t === move.t && entry.f !== move.f && board[entry.f] === piece,
  );
  if (!rivals.length) return "";
  if (!rivals.some((entry) => (entry.f & 7) === (move.f & 7))) return FILES[move.f & 7] ?? "";
  if (!rivals.some((entry) => entry.f >> 3 === move.f >> 3)) return String(8 - (move.f >> 3));
  return squareName(move.f);
}

export function notate(
  move: Move,
  piece: Piece,
  captured: boolean,
  check: boolean,
  mate: boolean,
  disambiguation: string,
): string {
  let text: string;
  if (move.flag === "ck") text = "O-O";
  else if (move.flag === "cq") text = "O-O-O";
  else if (pieceType(piece) === "p") {
    text = captured ? `${FILES[move.f & 7] ?? ""}x${squareName(move.t)}` : squareName(move.t);
    if (move.flag === "pp") text += "=Q";
  } else {
    text = pieceType(piece).toUpperCase() + disambiguation + (captured ? "x" : "") + squareName(move.t);
  }
  return text + (mate ? "#" : check ? "+" : "");
}

/* -------------------------------- generator -------------------------------- */

/** Legacy seeded RNG (mulberry32), shared by the endless generator and tests. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------ mate search ------------------------------- */

export type MateSearchResult = "mate" | "no-mate" | "unknown";

interface SearchPosition {
  b: Board;
  cast: Castling;
  ep: number;
  turn: Color;
}

function searchFrom(state: ChessState): SearchPosition {
  return {
    b: state.b.slice(),
    cast: { ...state.cast },
    ep: state.ep,
    turn: state.turn,
  };
}

function searchApply(position: SearchPosition, move: Move): SearchPosition {
  const next: SearchPosition = {
    b: position.b.slice(),
    cast: { ...position.cast },
    ep: position.ep,
    turn: opponent(position.turn),
  };
  applyMove(next, move);
  return next;
}

/**
 * Proves a forced mate for the side to move within `moves` attacker moves.
 * Returns "unknown" when the node budget runs out, so callers can warn
 * instead of failing on an expensive position.
 */
export function findForcedMate(state: ChessState, moves: number, nodeBudget = 120000): MateSearchResult {
  let nodes = 0;
  let aborted = false;

  const isMate = (position: SearchPosition): boolean => {
    const legal = legalMoves(position.b, position.cast, position.ep, position.turn);
    return legal.length === 0 && inCheck(position.b, position.turn);
  };

  const attacker = (position: SearchPosition, remaining: number): boolean => {
    nodes += 1;
    if (nodes > nodeBudget) {
      aborted = true;
      return false;
    }
    const legal = legalMoves(position.b, position.cast, position.ep, position.turn);
    if (!legal.length) return false;
    for (const move of legal) {
      const child = searchApply(position, move);
      if (isMate(child)) {
        if (remaining >= 1) return true;
        continue;
      }
      if (remaining <= 1) continue;
      const replies = legalMoves(child.b, child.cast, child.ep, child.turn);
      if (!replies.length) continue;
      let all = true;
      for (const reply of replies) {
        const grandchild = searchApply(child, reply);
        if (!attacker(grandchild, remaining - 1)) {
          all = false;
          break;
        }
      }
      if (all) return true;
    }
    return false;
  };

  const found = attacker(searchFrom(state), Math.max(1, Math.floor(moves)));
  if (found) return "mate";
  return aborted ? "unknown" : "no-mate";
}
