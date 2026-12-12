/*
 * Online Farkle: two human seats share the table. All dice and totals are
 * public, so the host publishes the state directly.
 */
import type { FarkleAction, FarkleState } from "./logic";

export type OnlineFarkleAction = FarkleAction | { type: "rematch" };

export interface FarkleOnlineBridge {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;
  readonly names: string[];
  send(action: OnlineFarkleAction): void;
  publish(state: FarkleState): void;
}
