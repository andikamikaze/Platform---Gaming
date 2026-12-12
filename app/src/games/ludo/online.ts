/*
 * Online Ludo: four seats (Red, Blue, Green, Yellow). The host applies the
 * die and pawn moves with the same pure rules as the campaign, and every
 * seat owns one pawn row, one score entry and one turn in the rotation.
 */
import type { OnlineApplyResult, OnlineTurnState } from "../../core/rooms/turn-room";
import {
  type LudoMatchState,
  type LudoObjective,
  type LudoSetup,
  type Seat,
  type SeatScores,
  applyPawnMove,
  applyRoll,
  createMatch,
  isSeat,
  rollDie,
} from "./logic";

/** Seats in an online Ludo room. */
export const ONLINE_LUDO_SEATS = 4;

export interface OnlineLudoState extends OnlineTurnState {
  game: LudoMatchState;
}

export type OnlineLudoAction =
  | { type: "roll" }
  | { type: "pawn"; index: number }
  | { type: "rematch" };

const OBJECTIVE: LudoObjective = { type: "win" };
const EMPTY_PAWNS = [-1, -1, -1, -1];
const EMPTY_SETUP: LudoSetup = {
  red: EMPTY_PAWNS,
  blue: EMPTY_PAWNS,
  green: EMPTY_PAWNS,
  yellow: EMPTY_PAWNS,
};

function seatScores(scores: readonly number[]): SeatScores {
  return [scores[0] ?? 0, scores[1] ?? 0, scores[2] ?? 0, scores[3] ?? 0];
}

export function createOnlineLudoState(
  round = 1,
  scores: number[] = [0, 0, 0, 0],
): OnlineLudoState {
  const game = createMatch(EMPTY_SETUP, 0, "P1 rolls first.", ONLINE_LUDO_SEATS);
  return {
    game,
    turn: game.turn,
    over: false,
    winner: null,
    round,
    scores: seatScores(scores),
  };
}

export function applyOnlineLudo(
  state: OnlineLudoState,
  seat: number,
  action: OnlineLudoAction,
  random: () => number = Math.random,
): OnlineApplyResult<OnlineLudoState> {
  if (action.type === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    return { state: createOnlineLudoState(state.round + 1, state.scores) };
  }
  if (!isSeat(seat) || seat >= state.game.activeSeats) {
    return { state, error: "Seat tidak valid." };
  }
  if (state.over || state.game.winner !== null) return { state, error: "Match sudah selesai." };
  if (state.game.turn !== seat) return { state, error: "Bukan giliranmu." };

  const game: LudoMatchState =
    action.type === "roll"
      ? applyRoll(state.game, seat, rollDie(random), OBJECTIVE)
      : applyPawnMove(state.game, seat, action.index, OBJECTIVE);
  if (game === state.game) return { state, error: "Langkah tidak valid." };

  const scores = seatScores(state.scores);
  const winner: Seat | null = game.winner;
  if (winner !== null) scores[winner] += 1;

  return {
    state: {
      ...state,
      game,
      turn: game.turn,
      over: winner !== null,
      winner,
      scores,
    },
  };
}
