/*
 * Online Who Is It?: both players keep their own mystery card and their own
 * flipped board. The host runs the existing pure engine; the public state omits
 * private boards, and each player's card/board travels in a secret document.
 */
import type { Seat, WhoIsItAction, WhoIsItState } from "./logic";

export type OnlineWhoAction = WhoIsItAction;

export interface WhoHandSecret {
  seat: Seat;
  secret: number;
  flipped: boolean[];
  wrong: number[];
  skipped: number;
  autoFlip: boolean;
}

export interface WhoOnlineBridge {
  readonly seat: Seat;
  readonly isHost: boolean;
  readonly code: string;
  readonly names: string[];
  send(action: OnlineWhoAction): void;
  /** Host only: publish the public state and both private payloads. */
  publish(state: WhoIsItState): void;
}

/** Round is hidden while playing; once it ends the cards are public. */
export function redactWhoState(state: WhoIsItState): WhoIsItState {
  const reveal = state.phase !== "playing";
  return {
    ...state,
    secrets: reveal ? [state.secrets[0], state.secrets[1]] : [-1, -1],
    flipped: reveal
      ? [state.flipped[0].slice(), state.flipped[1].slice()]
      : [[], []],
    wrong: [[], []],
    skipped: [0, 0],
    settings: { ...state.settings, autoFlip: [false, false] },
  };
}

export function mergeWhoSecret(state: WhoIsItState, secret: WhoHandSecret): WhoIsItState {
  const seat = secret.seat;
  const secrets: [number, number] = [state.secrets[0], state.secrets[1]];
  if (!(state.phase !== "playing" && secrets[seat] >= 0)) secrets[seat] = secret.secret;
  const flipped: [boolean[], boolean[]] = [
    state.flipped[0].slice(),
    state.flipped[1].slice(),
  ];
  flipped[seat] = secret.flipped.slice();
  const wrong: [number[], number[]] = [state.wrong[0].slice(), state.wrong[1].slice()];
  wrong[seat] = secret.wrong.slice();
  const skipped: [number, number] = [state.skipped[0], state.skipped[1]];
  skipped[seat] = secret.skipped;
  const autoFlip: [boolean, boolean] = [state.settings.autoFlip[0], state.settings.autoFlip[1]];
  autoFlip[seat] = secret.autoFlip;
  return {
    ...state,
    secrets,
    flipped,
    wrong,
    skipped,
    settings: { ...state.settings, autoFlip },
  };
}
