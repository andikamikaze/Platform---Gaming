/*
 * Online Chess: seat 0 is White (opens), seat 1 is Black. The host validates
 * every move with the same legal-move generator as the local game and
 * publishes the complete position.
 */
import type { OnlineApplyResult, OnlineTurnState } from "../../core/rooms/turn-room";
import {
  type ChessState,
  type Color,
  type Move,
  WHITE,
  applyMove,
  cloneState,
  inCheck,
  initialState,
  movesFor,
  notate,
  opponent,
  pieceType,
  positionKey,
  recomputeGameOver,
  sanDisambiguation,
} from "./logic";

export interface OnlineChessState extends OnlineTurnState {
  game: ChessState;
}

export type OnlineChessAction = { type: "move"; f: number; t: number } | { type: "rematch" };

export function seatColor(seat: number): Color {
  return seat === 1 ? "b" : "w";
}

export function createOnlineChessState(
  round = 1,
  scores: number[] = [0, 0, 0, 0],
): OnlineChessState {
  const game = initialState();
  game.keys = [positionKey(game)];
  return { game, turn: 0, over: false, winner: null, round, scores };
}

export function applyOnlineChess(
  state: OnlineChessState,
  seat: number,
  action: OnlineChessAction,
): OnlineApplyResult<OnlineChessState> {
  if (action.type === "rematch") {
    if (!state.over) return { state, error: "Match masih berjalan." };
    return { state: createOnlineChessState(state.round + 1, state.scores) };
  }
  if (state.over || state.game.over) return { state, error: "Match sudah selesai." };
  if (state.game.turn !== seatColor(seat)) return { state, error: "Bukan giliranmu." };

  const legal = movesFor(state.game);
  const move = legal.find((entry) => entry.f === action.f && entry.t === action.t);
  if (!move) return { state, error: "Langkah tidak valid." };

  const game = cloneState(state.game);
  applyChessTurn(game, move, legal);
  const scores = state.scores.slice();
  let winner: number | null = null;
  if (game.over) {
    if (game.over.win === "w") winner = 0;
    else if (game.over.win === "b") winner = 1;
    if (winner !== null) scores[winner] = (scores[winner] ?? 0) + 1;
  }

  return {
    state: {
      ...state,
      game,
      turn: game.turn === "w" ? 0 : 1,
      over: game.over !== null,
      winner,
      scores,
    },
  };
}

/** Applies one legal move and updates clocks, captures, notation and result. */
function applyChessTurn(game: ChessState, move: Move, legal: Move[]): void {
  const mover = game.turn;
  const piece = game.b[move.f];
  if (!piece) return;
  const disambiguation = sanDisambiguation(move, piece, legal, game.b);
  const captured = applyMove(game, move);
  if (captured) (mover === WHITE ? game.capW : game.capB).push(captured);
  game.last = { f: move.f, t: move.t };
  game.half = captured || pieceType(piece) === "p" ? 0 : game.half + 1;
  game.turn = opponent(mover);

  const check = inCheck(game.b, game.turn);
  const mate = check && movesFor(game).length === 0;
  game.moves.push({
    f: move.f,
    t: move.t,
    san: notate(move, piece, Boolean(captured), check, mate, disambiguation),
    cls: "good",
  });
  game.keys.push(positionKey(game));
  recomputeGameOver(game);
}
