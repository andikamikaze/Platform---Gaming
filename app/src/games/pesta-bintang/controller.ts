import type { PestaMatchState } from "./logic";
import type { PestaAction } from "./session";

/**
 * What the Phaser scene needs from a match driver. PestaSession (offline) and
 * PestaOnlineView (online room) both implement it, so the scene stays one view.
 */
export interface PestaViewController {
  readonly state: PestaMatchState;
  readonly revision: number;
  readonly levelNum: number;
  readonly levelLabel: string;
  readonly unlocked: number;
  readonly bestLabel: string;
  readonly campaignWins: number;
  readonly humans: readonly boolean[];
  readonly online?: boolean;
  readonly roomCode?: string | null;

  begin(): void;
  advance(dt: number): void;
  stop(): void;
  restart(): void;
  setLevel(level: number): void;
  nextLevel(): void;
  requestHint(): string;
  toggleHuman(seat: number): void;
  cycleCharacter(seat: number): void;
  cheatCoins(): void;
  cheatStar(): void;
  cheatForceMinigame(): void;
  cheatSkipTurn(): void;

  submit(action: PestaAction): boolean;
  press(seat: number): boolean;
  lane(seat: number, lane: number): boolean;
  sequence(seat: number, value: number): boolean;
  guess(seat: number, target: number): boolean;
}
