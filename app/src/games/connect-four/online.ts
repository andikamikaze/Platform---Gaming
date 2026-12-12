/*
 * Online Connect Four: seat 0 is Red (opens), seat 1 is Blue. The host applies
 * every drop and publishes the resulting grid.
 */
import type { OnlineApplyResult, OnlineTurnState } from "../../core/rooms/turn-room";
import { type CellRef, type Grid, cloneGrid, dropDisc, emptyGrid } from "./logic";

export interface OnlineConnectState extends OnlineTurnState {
  grid: Grid;
  winCells: CellRef[] | null;
  lastMove: { row: number; col: number; player: 1 | 2 } | null;
}

export type OnlineConnectAction = { type: "drop"; col: number } | { type: "rematch" };

export function createOnlineConnectState(
  round = 1,
  scores: number[] = [0, 0, 0, 0],
): OnlineConnectState {
  return {
    grid: emptyGrid(),
    turn: 0,
    over: false,
    winner: null,
    round,
    scores,
    winCells: null,
    lastMove: null,
  };
}

export function applyOnlineConnect(
  state: OnlineConnectState,
  seat: number,
  action: OnlineConnectAction,
): OnlineApplyResult<OnlineConnectState> {
  if (action.type === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    return { state: createOnlineConnectState(state.round + 1, state.scores) };
  }
  if (state.over) return { state, error: "Match sudah selesai." };
  if (state.turn !== seat) return { state, error: "Bukan giliranmu." };

  const player = (seat + 1) as 1 | 2;
  const outcome = dropDisc(cloneGrid(state.grid), action.col, player);
  if (!outcome) return { state, error: "Kolom tidak valid." };

  const scores = state.scores.slice();
  let over = false;
  let winner: number | null = null;
  if (outcome.winCells) {
    over = true;
    winner = seat;
    scores[seat] = (scores[seat] ?? 0) + 1;
  } else if (outcome.draw) {
    over = true;
  }

  return {
    state: {
      ...state,
      grid: outcome.grid,
      lastMove: { row: outcome.row, col: action.col, player },
      winCells: outcome.winCells,
      over,
      winner,
      scores,
      turn: over ? state.turn : 1 - seat,
    },
  };
}
