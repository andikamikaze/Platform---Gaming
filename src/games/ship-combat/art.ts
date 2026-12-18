/*
 * Pixel icons for the Shipyard table and the raider intel list.
 *
 * The dialog runs in the DOM, outside Phaser, so each hull is a small
 * character grid painted onto a canvas with fillRect. Characters are semantic:
 * B base hull, L lit deck, D shaded keel, T trim, K ink and W foam.
 */
import { hex } from "../../engine/pixel/palette";
import type { ShipKey } from "./logic";

export type ShipSpriteKey = ShipKey | "raider";

/** Side-view silhouettes, bow right. Rows may differ in length. */
export const SHIP_ICON_ROWS: Record<ShipSpriteKey, readonly string[]> = {
  frigate: [
    "..........T.........",
    "..........K.........",
    ".......KKKKKK.......",
    "....LLLLLLLLLLLL....",
    "..KBBBBBBBBBBBBBBK..",
    ".KBBBBBBBBBBBBBBBBK.",
    ".KDDDDDDDDDDDDDDDDK.",
    "..KKKKKKKKKKKKKKKK..",
    "...WW..WW..WW..WW...",
  ],
  destroyer: [
    "....................",
    "....KK......KK......",
    "...KTTK....KTTK.....",
    "..LLLLLLLLLLLLLLLL..",
    ".KBBBBBBBBBBBBBBBBK.",
    "KBBBBBBBBBBBBBBBBBBK",
    "KDDDDDDDDDDDDDDDDDDK",
    ".KKKKKKKKKKKKKKKKKK.",
    "..WWW..WWW..WWW..WW.",
  ],
  submarine: [
    "....................",
    ".........K..........",
    ".........K..........",
    "........KKK.........",
    ".......KBBBK........",
    "..KKKKKKKKKKKKKKKK..",
    ".KBBBBBBBBBBBBBBBBK.",
    "..KDDDDDDDDDDDDDDK..",
    "....WWWWWWWWWWWW....",
  ],
  lsd: [
    "....................",
    "......KKKKKKK.......",
    ".....KBBBBBBBK......",
    ".....KBBBBBBBK......",
    "..LLLLLLLLLLLLLLLL..",
    ".KBBBBBBBBBBBBBBBBK.",
    ".KBBBBBBBBBBBBBBBBK.",
    ".KDDDDDDDDDDDDDDDDK.",
    "..KKKKKKKKKKKKKKKK..",
  ],
  carrier: [
    "....................",
    "....................",
    "...W....W....W......",
    "..LLLLLLLLLLLLLLLL..",
    ".KBBBBBBBBBBBBBBBBK.",
    "KBBBBBBBBBBBBBBBBBBK",
    "KDDDDDDDDDDDDDDDDDDK",
    ".KKKKKKKKKKKKKKKKKK.",
    "..WW..WW..WW..WW....",
  ],
  raider: [
    ".........TTTT.......",
    "..........TK........",
    ".......KKKKKK.......",
    "....LLLLLLLLLLLL....",
    "..KBBBBBBBBBBBBBBK..",
    ".KBBBBBBBBBBBBBBBBK.",
    ".KDDDDDDDDDDDDDDDDK.",
    "..KKKKKKKKKKKKKKKK..",
    "...WW..WW..WW..WW...",
  ],
};

/** Colours a hull icon needs; the scene's HullTones table satisfies this. */
export interface IconTones {
  base: number;
  light: number;
  dark: number;
  trim: number;
}

/** Paints one hull icon at an integer scale for a DOM table cell. */
export function shipThumb(key: ShipSpriteKey, tones: IconTones, scale = 2): HTMLCanvasElement {
  const rows = SHIP_ICON_ROWS[key];
  const width = Math.max(0, ...rows.map((row) => row.length));
  const canvas = document.createElement("canvas");
  canvas.className = "sprite-thumb";
  canvas.width = width * scale;
  canvas.height = rows.length * scale;
  canvas.setAttribute("aria-hidden", "true");

  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    ctx = null;
  }
  if (!ctx) return canvas;

  const palette: Record<string, number> = {
    B: tones.base,
    L: tones.light,
    D: tones.dark,
    T: tones.trim,
    K: 0x000000,
    W: 0xffffff,
  };
  for (let ry = 0; ry < rows.length; ry += 1) {
    const row = rows[ry] ?? "";
    for (let rx = 0; rx < row.length; rx += 1) {
      const color = palette[row[rx] ?? ""];
      if (color === undefined) continue;
      ctx.fillStyle = hex(color);
      ctx.fillRect(rx * scale, ry * scale, scale, scale);
    }
  }
  return canvas;
}
