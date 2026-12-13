/*
 * Online Monopoly: up to four human seats. Every board fact is public, so
 * the host publishes the state directly (only the chance/chest order is
 * stripped) and applies each seat's action.
 */
import type { MonopolyAction, MonopolyState } from "./logic";

export type OnlineMonopolyAction = MonopolyAction | { type: "rematch" };

export interface MonopolyOnlineBridge {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;
  readonly names: string[];
  readonly playerCount: number;
  send(action: OnlineMonopolyAction): void;
  publish(state: MonopolyState): void;
}

export function redactMonopolyState(state: MonopolyState): MonopolyState {
  return { ...state, deckC: [], deckK: [] };
}
