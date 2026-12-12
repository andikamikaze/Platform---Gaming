/*
 * Pure online Tic Tac Toe rules. Seat 0 is X (opens), seat 1 is O. The host
 * applies actions and publishes the resulting state; guests only send intents.
 */
import {
  type Board,
  type Player,
  cloneBoard,
  emptyBoard,
  otherPlayer,
  winnerOf,
} from "./logic";

export interface OnlineScore {
  p1: number;
  p2: number;
  draws: number;
}

export interface OnlineTicState {
  board: Board;
  turn: Player;
  over: boolean;
  winner: 0 | Player;
  line: readonly [number, number, number] | null;
  last: number;
  round: number;
  score: OnlineScore;
}

export type OnlineTicAction = { type: "move"; cell: number } | { type: "rematch" };

export interface OnlineActionResult {
  state: OnlineTicState;
  error?: string;
}

export function markForSeat(seat: number): Player {
  return seat === 1 ? 2 : 1;
}

export function createOnlineState(round = 1, score: OnlineScore = { p1: 0, p2: 0, draws: 0 }): OnlineTicState {
  return {
    board: emptyBoard(),
    turn: 1,
    over: false,
    winner: 0,
    line: null,
    last: -1,
    round,
    score,
  };
}

export function applyOnlineAction(
  state: OnlineTicState,
  seat: number,
  action: OnlineTicAction,
): OnlineActionResult {
  if (action.type === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    return { state: createOnlineState(state.round + 1, state.score) };
  }

  if (state.over) return { state, error: "Match sudah selesai." };
  const mark = markForSeat(seat);
  if (state.turn !== mark) return { state, error: "Bukan giliranmu." };

  const cell = Math.trunc(action.cell);
  if (!Number.isInteger(cell) || cell < 0 || cell >= 9 || state.board[cell]) {
    return { state, error: "Langkah tidak valid." };
  }

  const board = cloneBoard(state.board);
  board[cell] = mark;
  const win = winnerOf(board);
  const next: OnlineTicState = { ...state, board, last: cell };
  if (win) {
    next.over = true;
    next.winner = win.player;
    next.line = win.line;
    if (win.player === 1) next.score = { ...state.score, p1: state.score.p1 + 1 };
    else if (win.player === 2) next.score = { ...state.score, p2: state.score.p2 + 1 };
    else next.score = { ...state.score, draws: state.score.draws + 1 };
  } else {
    next.turn = otherPlayer(mark);
  }
  return { state: next };
}
