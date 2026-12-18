/** Shared player/seat vocabulary used by the shell, engine and room layer. */
export type SeatIndex = 0 | 1 | 2 | 3;
export const MAX_SEATS = 4;

export type LayoutMode = "single" | "hotseat" | "split2" | "split4";

export interface GameHudChipMeta {
  key: string;
  label: string;
  initial?: string;
}

export interface GamePadActionMeta {
  id: string;
  label: string;
  /** Optional pixel icon id rendered above the label on touch pads. */
  icon?: string;
  variant?: "primary" | "ghost";
}

export interface GamePadMeta {
  /** Default true. */
  dpad?: boolean;
  actions?: GamePadActionMeta[];
}
