/*
 * Online Battleship: seat 0 and seat 1 each keep a hidden fleet, their own
 * shot/scan intel and their own credits. The host runs the existing rules; the
 * public document only carries shared phase/turn/event data.
 */
import type { BattleshipState, PlayerState, Side } from "./logic";

export type OnlineBattleAction =
  | { type: "place"; shipIndex: number; row: number; col: number; horiz: boolean }
  | { type: "auto" }
  | { type: "clear" }
  | { type: "mine"; row: number; col: number }
  | { type: "ready" }
  | { type: "fire"; row: number; col: number }
  | { type: "radar"; row: number; col: number }
  | { type: "strike"; row: number; col: number }
  | { type: "torpedo"; row: number; col: number; horiz: boolean }
  | { type: "aircraft"; row: number; col: number }
  | { type: "nuclear"; row: number; col: number }
  | { type: "submarine" }
  | { type: "emp" }
  | { type: "repair" }
  | { type: "rematch" };

export interface BattleSecret {
  seat: Side;
  player: PlayerState;
}

export interface BattleOnlineBridge {
  readonly seat: Side;
  readonly isHost: boolean;
  readonly code: string;
  readonly names: string[];
  send(action: OnlineBattleAction): void;
  /** Host only: publish the public battle plus both private player views. */
  publish(state: BattleshipState): void;
}

function redactPlayer(player: PlayerState): PlayerState {
  return {
    ...player,
    money: 0,
    ships: [],
    mines: [],
    shots: {},
    scans: {},
  };
}

/** Public view: fleets, mines, money and private intel are stripped. */
export function redactBattleState(state: BattleshipState): BattleshipState {
  const players: [PlayerState, PlayerState] = [
    redactPlayer(state.players[0]),
    redactPlayer(state.players[1]),
  ];
  return { ...state, players };
}

/** Player view: the public battle plus this seat's private player state. */
export function mergeBattleSecret(state: BattleshipState, secret: BattleSecret): BattleshipState {
  const players: [PlayerState, PlayerState] = [
    state.players[0],
    state.players[1],
  ];
  players[secret.seat] = secret.player;
  return { ...state, players };
}
