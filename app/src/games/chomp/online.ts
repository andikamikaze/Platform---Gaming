/*
 * Online Chomp: seat 0 and seat 1 alternate bites. Eating the poison square
 * loses; leaving only poison also loses because the rival is forced to eat it.
 */
import type { OnlineApplyResult, OnlineTurnState } from "../../core/rooms/turn-room";
import {
  type ChompMove,
  applyBite,
  fullWidths,
  isLegalMove,
  isPoisonOnly,
} from "./logic";

export interface OnlineChompState extends OnlineTurnState {
  widths: number[];
  rows: number;
  cols: number;
  lastMove: ChompMove | null;
}

export type OnlineChompAction = { type: "bite"; r: number; c: number } | { type: "rematch" };

export function createOnlineChompState(
  rows = 4,
  cols = 6,
  round = 1,
  scores: number[] = [0, 0, 0, 0],
): OnlineChompState {
  return {
    widths: fullWidths(rows, cols),
    rows,
    cols,
    turn: 0,
    over: false,
    winner: null,
    round,
    scores,
    lastMove: null,
  };
}

export function applyOnlineChomp(
  state: OnlineChompState,
  seat: number,
  action: OnlineChompAction,
): OnlineApplyResult<OnlineChompState> {
  if (action.type === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    return { state: createOnlineChompState(state.rows, state.cols, state.round + 1, state.scores) };
  }
  if (state.over) return { state, error: "Match sudah selesai." };
  if (state.turn !== seat) return { state, error: "Bukan giliranmu." };
  if (!isLegalMove(state.widths, action.r, action.c)) {
    return { state, error: "Gigitan tidak valid." };
  }

  const widths = applyBite(state.widths, action.r, action.c);
  const scores = state.scores.slice();
  let over = false;
  let winner: number | null = null;
  let turn = 1 - seat;

  if (action.r === 0 && action.c === 0) {
    // Ate the poison square: this seat loses.
    over = true;
    winner = 1 - seat;
  } else if (isPoisonOnly(widths)) {
    // The rival must eat the poison next, so this seat wins.
    over = true;
    winner = seat;
  }

  if (over && winner !== null) scores[winner] = (scores[winner] ?? 0) + 1;
  if (over) turn = state.turn;

  return {
    state: {
      ...state,
      widths,
      turn,
      over,
      winner,
      scores,
      lastMove: { r: action.r, c: action.c },
    },
  };
}
