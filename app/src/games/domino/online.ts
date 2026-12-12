/*
 * Online Domino (2 players): the host keeps the real deal, publishes a
 * redacted table and writes each player's hand to their private secret.
 */
import type { DominoRound, DominoTile, Seat, Side } from "./logic";

export type OnlineDominoAction =
  | { type: "play"; tileIdx: number; side: Side }
  | { type: "draw" }
  | { type: "pass" }
  | { type: "rematch" };

export interface DominoHandSecret {
  seat: Seat;
  hand: DominoTile[];
}

export interface DominoOnlineBridge {
  readonly seat: Seat;
  readonly isHost: boolean;
  readonly code: string;
  readonly names: string[];
  send(action: OnlineDominoAction): void;
  /** Host only: publish the redacted table plus both private hands. */
  publish(round: DominoRound): void;
}

const HIDDEN_TILE: DominoTile = { a: -1, b: -1 };

/** Keeps hand/boneyard sizes but hides the faces. */
export function redactRound(round: DominoRound): DominoRound {
  return {
    ...round,
    hands: [
      round.hands[0].map(() => HIDDEN_TILE),
      round.hands[1].map(() => HIDDEN_TILE),
    ],
    boneyard: round.boneyard.map(() => HIDDEN_TILE),
  };
}

export function mergeOwnHand(round: DominoRound, seat: Seat, hand: DominoTile[]): DominoRound {
  const hands: [DominoTile[], DominoTile[]] = [round.hands[0].slice(), round.hands[1].slice()];
  hands[seat] = hand.slice();
  return { ...round, hands };
}
