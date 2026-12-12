/*
 * Online Yahtzee: two human seats share the same match. Everything on the
 * table is public, so the host publishes the state directly.
 */
import type { YahtzeeAction, YahtzeeState } from "./logic";

export type OnlineYahtzeeAction = YahtzeeAction | { type: "rematch" };

export interface YahtzeeOnlineBridge {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;
  readonly names: string[];
  send(action: OnlineYahtzeeAction): void;
  publish(state: YahtzeeState): void;
}
