import type Phaser from "phaser";
import type { RoomContext } from "../core/rooms/types";
import type { GameHudChipMeta, GamePadMeta, LayoutMode } from "../shared/player";
import type { GameShell } from "../shell/GameShell";
export type { LayoutMode } from "../shared/player";

/** How the match is played. Local modes never touch the network. */
export type MatchMode =
  | "solo"
  | "soloBot"
  | "local"
  | "split"
  | "coopLocal"
  | "room"
  | "coopRoom";

export interface GameMeta {
  id: string;
  name: string;
  category: string;
  catLabel: string;
  description: string;
  modes: readonly MatchMode[];
  layouts: readonly LayoutMode[];
  /** 1-4. */
  maxPlayers: number;
  /** True when players must not see each other's information (cards, hidden roles). */
  hiddenInfo: boolean;
  /** HUD chips rendered by the shell for this game. */
  hud?: readonly GameHudChipMeta[];
  /** Touch pad controls. Omit when the game is keyboard/pointer only. */
  pad?: GamePadMeta | null;
}

/** Shared services injected by the shell. No game imports Firebase or storage directly. */
export interface GameServices {
  shell: GameShell;
  /** Present only when the match was opened from a private room. */
  room?: RoomContext;
}

export interface GameInstance {
  scenes: Phaser.Scene[];
  pause?(paused: boolean): void;
  restart?(): void;
  help?(): void;
  cheats?(): void;
  /** Host pressed Start in the room lobby. */
  startRoom?(): void;
  destroy(): void;
}

export interface GameDefinition {
  meta: GameMeta;
  create(services: GameServices): GameInstance;
}
