/*
 * Online Texas Hold'em: the host keeps the authoritative table, publishes a
 * redacted state and writes each seat's hole cards to its private secret.
 */
import type { Card, PokerState } from "./logic";

export type OnlinePokerAction =
  | { type: "act"; kind: "fold" | "call" | "raise" | "allin"; to?: number }
  | { type: "nextHand" }
  | { type: "rematch" };

export interface PokerSecret {
  seat: number;
  hole: Card[];
}

export interface PokerOnlineBridge {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;
  readonly names: string[];
  send(action: OnlinePokerAction): void;
  /** Host only: publish the public table and every private hole. */
  publish(state: PokerState): void;
}

const HIDDEN_CARD: Card = { r: 0, s: 0 };

/** Hides the deck and every hole still face down; showdown cards stay. */
export function redactPokerState(state: PokerState): PokerState {
  return {
    ...state,
    deck: [],
    rigBoard: [],
    players: state.players.map((player) => ({
      ...player,
      hole: player.showed ? player.hole.slice() : player.hole.map(() => HIDDEN_CARD),
    })),
  };
}

export function mergePokerSecret(state: PokerState, secret: PokerSecret): PokerState {
  return {
    ...state,
    players: state.players.map((player, index) =>
      index === secret.seat ? { ...player, hole: secret.hole.slice() } : player,
    ),
  };
}
