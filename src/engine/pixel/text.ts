/*
 * Pixel typography for game canvases. Sizes are restricted to the tested
 * pixel-font steps so glyphs always land on their design grid.
 */
import type Phaser from "phaser";

export const UI_FONT = '"Departure Mono", "IBM Plex Mono", Consolas, monospace';
export const DISPLAY_FONT = '"VT323", "Departure Mono", monospace';

/** Tested pixel-font sizes; anything else is off-grid. */
export const PIXEL_TEXT_SIZES = [12, 14, 16, 24, 32, 40] as const;
export type PixelTextSize = (typeof PIXEL_TEXT_SIZES)[number];

export interface PixelTextOptions {
  family?: "ui" | "display";
  bold?: boolean;
}

export function pixelTextStyle(
  size: PixelTextSize,
  color: string,
  options: PixelTextOptions = {},
): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: options.family === "display" ? DISPLAY_FONT : UI_FONT,
    fontSize: `${size}px`,
    fontStyle: options.bold ? "bold" : "normal",
    color,
  };
}

/** Resolves once the self-hosted pixel fonts are ready (or failed to load). */
export async function waitForFonts(): Promise<void> {
  if (typeof document === "undefined" || !document.fonts) return;
  try {
    await Promise.all([
      document.fonts.load(`16px "Departure Mono"`),
      document.fonts.load(`24px "VT323"`),
    ]);
    await document.fonts.ready;
  } catch {
    // Fallback stacks in UI_FONT/DISPLAY_FONT keep the canvas readable.
  }
}
