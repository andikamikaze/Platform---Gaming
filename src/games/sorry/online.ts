/*
 * Online Sorry!: up to four human seats. The host keeps the authoritative
 * SorryState; the shared document hides the draw pile order and forced card.
 */
import type { Seat } from "./logic";
import type { SorryState } from "./session";

export type OnlineSorryAction =
  | { type: "draw" }
  | { type: "playCard" }
  | { type: "split"; mode: string }
  | { type: "pick"; pl: Seat; pi: number }
  | { type: "done" }
  | { type: "endTurn" }
  | { type: "rematch" };

export interface SorryOnlineBridge {
  readonly seat: Seat;
  readonly isHost: boolean;
  readonly code: string;
  readonly names: string[];
  /** Occupied seats in rotation order. Test bridges may omit it (2 seats). */
  readonly seats?: readonly Seat[];
  send(action: OnlineSorryAction): void;
  publish(state: SorryState): void;
}

/** Removes the deck order and the armed card from the public state. */
export function redactSorryState(state: SorryState): SorryState {
  return {
    ...state,
    forcedCard: null,
    level: { ...state.level, deck: [] },
  };
}
