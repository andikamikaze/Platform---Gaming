/*
 * Online Checkers: seat 0 is Red, seat 1 is Black. One room action is one
 * jump/step; a multi-jump chain keeps the turn until the chain ends.
 */
import type { OnlineApplyResult, OnlineTurnState } from "../../core/rooms/turn-room";
import {
  type Color,
  type GameState,
  applySingleStep,
  initialState,
  movesFor,
  standardBoard,
} from "./logic";

export interface OnlineCheckersState extends OnlineTurnState {
  game: GameState;
}

export type OnlineCheckersAction = { type: "step"; f: number; t: number } | { type: "rematch" };

export function seatColor(seat: number): Color {
  return seat === 1 ? "b" : "r";
}

export function createOnlineCheckersState(
  round = 1,
  scores: number[] = [0, 0, 0, 0],
): OnlineCheckersState {
  return {
    game: initialState(standardBoard(), "r"),
    turn: 0,
    over: false,
    winner: null,
    round,
    scores,
  };
}

export function applyOnlineCheckers(
  state: OnlineCheckersState,
  seat: number,
  action: OnlineCheckersAction,
): OnlineApplyResult<OnlineCheckersState> {
  if (action.type === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    return { state: createOnlineCheckersState(state.round + 1, state.scores) };
  }
  if (state.over || state.game.result) return { state, error: "Match sudah selesai." };
  if (state.game.turn !== seatColor(seat)) return { state, error: "Bukan giliranmu." };

  const move = movesFor(state.game).list.find((entry) => entry.f === action.f && entry.t === action.t);
  if (!move) return { state, error: "Langkah tidak valid." };

  const game = applySingleStep(state.game, move, false);
  const scores = state.scores.slice();
  let winner: number | null = null;
  if (game.result) {
    if (game.result.winner === "r") winner = 0;
    else if (game.result.winner === "b") winner = 1;
    if (winner !== null) scores[winner] = (scores[winner] ?? 0) + 1;
  }

  return {
    state: {
      ...state,
      game,
      turn: game.turn === "r" ? 0 : 1,
      over: game.result !== null,
      winner,
      scores,
    },
  };
}
