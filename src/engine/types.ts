import type Phaser from "phaser";
import type { RoomContext } from "../core/rooms/types";
import type { LockableOrientation } from "../core/platform";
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
  /** Nearest-neighbour rendering for pixel-art scenes (Action games). */
  pixelArt?: boolean;
  /** Preferred screen orientation; defaults to the layout's natural choice. */
  orientation?: LockableOrientation;
}

/** One button in the shared main menu. */
export interface GameMenuAction {
  id: string;
  label: string;
  /** Secondary line: mode, level, difficulty or availability. */
  hint?: string;
  /** Renders as the filled primary button. */
  primary?: boolean;
  /** Keep the menu open after the action (e.g. opening Help on top). */
  keepOpen?: boolean;
  /** Set false when the action leaves the game instead of starting it. */
  start?: boolean;
  onSelect?: () => void;
}

/**
 * Content a game supplies to the shared main menu. The shell owns the window,
 * layout and styling; the game only describes its own data.
 */
export interface GameMenuData {
  eyebrow?: string;
  title?: string;
  tagline?: string;
  badges?: string[];
  stats?: { label: string; value: string }[];
  actions: GameMenuAction[];
  note?: string;
}

/** Host-side control so a game can reopen the shared menu mid-session. */
export interface MainMenuHost {
  show(): void;
  hide(): void;
  isOpen(): boolean;
}

/** Shared services injected by the shell. No game imports Firebase or storage directly. */
export interface GameServices {
  shell: GameShell;
  /** Present only when the match was opened from a private room. */
  room?: RoomContext;
  /** Shared main menu; present for games opened from the library. */
  mainMenu?: MainMenuHost;
}

export interface GameInstance {
  scenes: Phaser.Scene[];
  pause?(paused: boolean): void;
  restart?(): void;
  help?(): void;
  cheats?(): void;
  /**
   * Main menu content shown before (or over) the match. Omit for the standard
   * menu built from the game meta; return null for no menu at all.
   */
  menu?(): GameMenuData | null;
  /** Optional checkpoint support for the shared pause menu save slots. */
  saveState?(): unknown;
  loadState?(state: unknown): void;
  /** Host pressed Start in the room lobby. */
  startRoom?(): void;
  /** Wipes the game's saved progress and starts over. Opt-in for the pause menu. */
  newGame?(): void;
  destroy(): void;
}

export interface GameDefinition {
  meta: GameMeta;
  create(services: GameServices): GameInstance;
}
