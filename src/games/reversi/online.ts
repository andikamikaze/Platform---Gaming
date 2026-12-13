/*
 * Online Reversi: seat 0 is Black (opens), seat 1 is White. The host applies
 * every move, handles passes and publishes the board.
 */
import type { OnlineApplyResult, OnlineTurnState } from "../../core/rooms/turn-room";
import {
  BLACK,
  WHITE,
  type Board,
  type Player,
  applyMove,
  cloneBoard,
  countDiscs,
  createStandardBoard,
  flipsFor,
  legalMoves,
} from "./logic";

export interface OnlineReversiState extends OnlineTurnState {
  board: Board;
  lastMove: { row: number; col: number; seat: number } | null;
  notice: string | null;
}

export type OnlineReversiAction =
  | { type: "move"; row: number; col: number }
  | { type: "rematch" };

export function seatDisc(seat: number): Player {
  return seat === 1 ? WHITE : BLACK;
}

export function createOnlineReversiState(
  round = 1,
  scores: number[] = [0, 0, 0, 0],
): OnlineReversiState {
  return {
    board: createStandardBoard(),
    turn: 0,
    over: false,
    winner: null,
    round,
    scores,
    lastMove: null,
    notice: null,
  };
}

export function applyOnlineReversi(
  state: OnlineReversiState,
  seat: number,
  action: OnlineReversiAction,
): OnlineApplyResult<OnlineReversiState> {
  if (action.type === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    return { state: createOnlineReversiState(state.round + 1, state.scores) };
  }
  if (state.over) return { state, error: "Match sudah selesai." };
  if (state.turn !== seat) return { state, error: "Bukan giliranmu." };

  const disc = seatDisc(seat);
  const flips = flipsFor(state.board, action.row, action.col, disc);
  if (!flips) return { state, error: "Langkah tidak valid." };

  const board = applyMove(state.board, { row: action.row, col: action.col, flips }, disc);
  const rival = 1 - seat;
  let turn = rival;
  let notice: string | null = null;
  let over = false;
  let winner: number | null = null;
  const scores = state.scores.slice();

  if (legalMoves(board, seatDisc(rival)).length === 0) {
    if (legalMoves(board, disc).length > 0) {
      turn = seat;
      notice = `P${rival + 1} tidak punya langkah - pass.`;
    } else {
      over = true;
      const { black, white } = countDiscs(board);
      if (black > white) winner = 0;
      else if (white > black) winner = 1;
      if (winner !== null) scores[winner] = (scores[winner] ?? 0) + 1;
    }
  }

  return {
    state: {
      ...state,
      board,
      turn: over ? state.turn : turn,
      over,
      winner,
      scores,
      lastMove: { row: action.row, col: action.col, seat },
      notice,
    },
  };
}

/** Defensive copy used when the host publishes. */
export function copyReversiState(state: OnlineReversiState): OnlineReversiState {
  return { ...state, board: cloneBoard(state.board), scores: state.scores.slice() };
}
