/*
 * Online Dots and Boxes: seat 0 is player 1, seat 1 is player 2. Completing a
 * box keeps the turn, exactly like the local rules.
 */
import type { OnlineApplyResult, OnlineTurnState } from "../../core/rooms/turn-room";
import {
  type BoardState,
  type Seat,
  applySetup,
  playEdge,
} from "./logic";

export interface OnlineDotsState extends OnlineTurnState {
  board: BoardState;
}

export type OnlineDotsAction = { type: "edge"; key: string } | { type: "rematch" };

export function createOnlineDotsState(
  round = 1,
  scores: number[] = [0, 0, 0, 0],
): OnlineDotsState {
  return {
    board: applySetup({ size: 4, turn: "p", objective: { type: "win" } }, 1),
    turn: 0,
    over: false,
    winner: null,
    round,
    scores,
  };
}

export function applyOnlineDots(
  state: OnlineDotsState,
  seat: number,
  action: OnlineDotsAction,
): OnlineApplyResult<OnlineDotsState> {
  if (action.type === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    return { state: createOnlineDotsState(state.round + 1, state.scores) };
  }
  if (state.over) return { state, error: "Match sudah selesai." };
  if (state.turn !== seat) return { state, error: "Bukan giliranmu." };
  if (state.board.edges[action.key]) return { state, error: "Garis sudah dipakai." };

  const result = playEdge(state.board, action.key, (seat + 1) as Seat);
  if (!result) return { state, error: "Langkah tidak valid." };

  const board = result.state;
  const scores = state.scores.slice();
  let winner: number | null = null;
  if (board.over) {
    if (board.scores[0] > board.scores[1]) winner = 0;
    else if (board.scores[1] > board.scores[0]) winner = 1;
    if (winner !== null) scores[winner] = (scores[winner] ?? 0) + 1;
  }

  return {
    state: {
      ...state,
      board,
      turn: board.turn - 1,
      over: board.over,
      winner,
      scores,
    },
  };
}
