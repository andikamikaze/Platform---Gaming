/*
 * Online Uno data contracts. The host keeps the authoritative UnoState; the
 * shared room document gets a redacted copy and each player's hand travels
 * through a private secret document.
 */
import type { UnoCard, UnoColor, UnoState } from "./logic";

export type UnoOnlineAction =
  | { type: "play"; index: number; color?: UnoColor }
  | { type: "draw" }
  | { type: "rematch" };

export interface UnoHandSecret {
  seat: number;
  hand: UnoCard[];
}

/** Placeholder card kept only to preserve the opponent's hand count. */
const HIDDEN_CARD: UnoCard = { color: "wild", kind: "num", rank: -1 };

/** Public state: every hand and the draw pile keep their size but lose their faces. */
export function redactState(state: UnoState): UnoState {
  return {
    ...state,
    deck: state.deck.map(() => HIDDEN_CARD),
    players: state.players.map((player) => ({
      ...player,
      hand: player.hand.map(() => HIDDEN_CARD),
    })),
  };
}

/** Guest view: public state plus the hand written to this player's secret. */
export function mergeOwnHand(state: UnoState, seat: number, hand: UnoCard[]): UnoState {
  return {
    ...state,
    players: state.players.map((player, index) =>
      index === seat ? { ...player, hand: hand.slice() } : player,
    ),
  };
}

/** Game-facing room bridge, implemented by the online controller. */
export interface UnoOnlineBridge {
  readonly seat: number;
  readonly isHost: boolean;
  readonly code: string;
  readonly names: string[];
  readonly playerCount: number;
  send(action: UnoOnlineAction): void;
  /** Host only: publish the redacted state and every player's private hand. */
  publish(state: UnoState): void;
}
