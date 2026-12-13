/*
 * Online Snakes and Ladders: four seats take turns rolling on the classic
 * board. The host rolls the die and validates every action; every client
 * animates the published outcome.
 */
import type { OnlineApplyResult, OnlineTurnState } from "../../core/rooms/turn-room";
import { CLASSIC_BOARD, DICE_FACES, START_SQUARE, type RollOutcome, resolveRoll } from "./logic";

export const ONLINE_SEATS = 4;

export type Seat = 0 | 1 | 2 | 3;
export type SeatPositions = [number, number, number, number];
export type SeatRolls = [number, number, number, number];

export function isSeat(value: number): value is Seat {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

export interface OnlineSnakesLastMove {
  id: number;
  seat: Seat;
  outcome: RollOutcome;
}

export interface OnlineSnakesState extends OnlineTurnState {
  positions: SeatPositions;
  rolls: SeatRolls;
  phase: "roll" | "anim" | "over";
  die: number;
  lastMove: OnlineSnakesLastMove | null;
  message: string;
}

export type OnlineSnakesAction = { type: "roll" } | { type: "done" } | { type: "rematch" };

export function createOnlineSnakesState(
  round = 1,
  scores: number[] = [0, 0, 0, 0],
): OnlineSnakesState {
  return {
    positions: [START_SQUARE, START_SQUARE, START_SQUARE, START_SQUARE],
    rolls: [0, 0, 0, 0],
    phase: "roll",
    die: DICE_FACES,
    lastMove: null,
    message: "P1 rolls first.",
    turn: 0,
    over: false,
    winner: null,
    round,
    scores,
  };
}

function nextSeat(seat: Seat): Seat {
  if (seat === 0) return 1;
  if (seat === 1) return 2;
  if (seat === 2) return 3;
  return 0;
}

function rollMessage(seat: Seat, outcome: RollOutcome): string {
  let message = `P${seat + 1} rolled ${outcome.die}.`;
  if (outcome.bounced) message += ` Overshot - bounced back to ${outcome.landing}.`;
  if (outcome.jump) {
    message +=
      outcome.jump.kind === "ladder"
        ? ` Ladder! Up to ${outcome.jump.to}.`
        : ` Snake! Down to ${outcome.jump.to}.`;
  }
  if (outcome.won) message += " Finish!";
  return message;
}

export function applyOnlineSnakes(
  state: OnlineSnakesState,
  seat: Seat,
  action: OnlineSnakesAction,
  random: () => number = Math.random,
): OnlineApplyResult<OnlineSnakesState> {
  if (action.type === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    return { state: createOnlineSnakesState(state.round + 1, state.scores) };
  }

  if (action.type === "done") {
    if (state.phase !== "anim") return { state, error: "Tidak ada animasi." };
    if (state.winner !== null) {
      const scores = state.scores.slice();
      scores[state.winner] = (scores[state.winner] ?? 0) + 1;
      return {
        state: {
          ...state,
          phase: "over",
          over: true,
          scores,
          message: `P${state.winner + 1} menang!`,
        },
      };
    }
    return { state: { ...state, phase: "roll", message: `P${state.turn + 1} roll.` } };
  }

  if (state.over || state.phase !== "roll") return { state, error: "Bukan fase roll." };
  if (state.turn !== seat) return { state, error: "Bukan giliranmu." };

  const die = 1 + Math.floor(random() * DICE_FACES);
  const outcome = resolveRoll(CLASSIC_BOARD, state.positions[seat], die);
  const positions: SeatPositions = [
    state.positions[0],
    state.positions[1],
    state.positions[2],
    state.positions[3],
  ];
  positions[seat] = outcome.final;
  const rolls: SeatRolls = [state.rolls[0], state.rolls[1], state.rolls[2], state.rolls[3]];
  rolls[seat] += 1;

  return {
    state: {
      ...state,
      positions,
      rolls,
      die,
      lastMove: { id: (state.lastMove?.id ?? 0) + 1, seat, outcome },
      message: rollMessage(seat, outcome),
      winner: outcome.won ? seat : null,
      turn: nextSeat(seat),
      phase: "anim",
    },
  };
}
