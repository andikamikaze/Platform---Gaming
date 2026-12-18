/*
 * Pixel-art vocabulary for Zombie Survival: authored character bitmaps,
 * deterministic wall variants and shared icon stamps. Pure drawing helpers,
 * no game rules and no DOM.
 */
import type Phaser from "phaser";
import { PIXEL_ICON_ROWS, type PixelIconName } from "../../assets/generated/pixel-icons.generated";
import {
  DITHER,
  MIX,
  VGA,
  ditherFill,
  pixelLine,
  pixelRect,
  stampSprite,
  type DitherPattern,
} from "../../engine/pixel";
import type { ZombieType } from "./logic";

type Graphics = Phaser.GameObjects.Graphics;

/* ------------------------------- bitmaps -------------------------------- */

/** Hooded survivor, 12x14, front view. */
export const SURVIVOR_ROWS = [
  "....oooo....",
  "...ohhhho...",
  "..ohhhhhho..",
  "..ohssssho..",
  "..ohskksho..",
  "..ohssssho..",
  "...ohhhho...",
  "..oobbbboo..",
  ".oebbbbbbeo.",
  ".oebbbbbbeo.",
  "..obbbbbbo..",
  "...obbbbo...",
  "...offffo...",
  "....o..o....",
] as const;

export type SurvivorPalette = {
  o: number;
  h: number;
  s: number;
  k: number;
  b: number;
  e: number;
  f: number;
};

export const SURVIVOR_PALETTES: readonly SurvivorPalette[] = [
  {
    o: VGA.cyan,
    h: MIX.deepNavy,
    s: MIX.brownLight,
    k: VGA.black,
    b: VGA.blue,
    e: VGA.white,
    f: MIX.deepGray,
  },
  {
    o: VGA.white,
    h: MIX.deepOlive,
    s: MIX.brownLight,
    k: VGA.black,
    b: VGA.yellow,
    e: MIX.silverLight,
    f: MIX.deepGray,
  },
];

/** Shambling walker, 12x12: round body, arms out, uneven legs. */
export const WALKER_ROWS = [
  "....oooo....",
  "...oebbbo...",
  "..oebbbbbo..",
  "..obkbbkbo..",
  "..obbbbbbo..",
  "...obbbbo...",
  ".oo.bbbb.oo.",
  "obbo.bb.obbo",
  "obbo.bb.obbo",
  ".oo.bbbb.oo.",
  "....o..o....",
  "...oo..oo...",
] as const;

/** Runner, 10x12: lean body, long legs. */
export const RUNNER_ROWS = [
  "..oooo....",
  ".oebbbo...",
  ".obkbbko..",
  ".obbbbo...",
  "..obbo....",
  ".obbbbo...",
  ".obbbbo...",
  "..obbo....",
  "..obbo....",
  "..o..o....",
  ".oo..oo...",
  "..........",
] as const;

/** Brute, 16x14: wide shoulders, small head, heavy arms. */
export const BRUTE_ROWS = [
  "......oooo......",
  ".....oebbbo.....",
  "....oebbbbbo....",
  "....obkbbkbo....",
  "....obbbbbbo....",
  ".....obbbbo.....",
  "...oobbbbbboo...",
  "..obbbbbbbbbbo..",
  ".obbbbbbbbbbbbo.",
  ".obbbbbbbbbbbbo.",
  "..obbbbbbbbbbo..",
  "...obbbbbbbbo...",
  "....oo....oo....",
  "....o......o....",
] as const;

/** Abomination, 18x18: horned silhouette and two eye sockets. */
export const BOSS_ROWS = [
  "......oooooo......",
  ".....obbbbbbo.....",
  "....oebbbbbbbo....",
  "....obbbbbbbbo....",
  "....obkkbbkkbo....",
  "....obkkbbkkbo....",
  "....obbbbbbbbo....",
  ".....obbbbbbo.....",
  "...oobbbbbbbboo...",
  "..obbbbbbbbbbbbo..",
  ".obbbbbbbbbbbbbbo.",
  ".obbbbbbbbbbbbbbo.",
  ".obbbbbbbbbbbbbbo.",
  "..obbbbbbbbbbbbo..",
  "...obbbbbbbbbbo...",
  "....oobbbbbboo....",
  "......oo..oo......",
  "......o....o......",
] as const;

export const ZOMBIE_ROWS: Record<ZombieType, readonly string[]> = {
  walker: WALKER_ROWS,
  runner: RUNNER_ROWS,
  brute: BRUTE_ROWS,
  boss: BOSS_ROWS,
};

export type ZombiePalette = {
  o: number;
  b: number;
  e: number;
  k: number;
};

export const ZOMBIE_PALETTES: Record<ZombieType, ZombiePalette> = {
  walker: { o: VGA.black, b: VGA.green, e: VGA.lime, k: VGA.black },
  runner: { o: VGA.black, b: VGA.lime, e: VGA.yellow, k: VGA.black },
  brute: { o: VGA.black, b: VGA.olive, e: VGA.green, k: VGA.black },
  boss: { o: VGA.black, b: VGA.purple, e: VGA.magenta, k: VGA.magenta },
};

/** Flat white silhouette used for the one-frame hit flash. */
export function hitPalette(_palette: ZombiePalette): ZombiePalette {
  return { o: VGA.white, b: VGA.white, e: VGA.white, k: VGA.white };
}

/* --------------------------- shared utilities ---------------------------- */

/** Stamps a character grid centred on (cx, cy) with a whole-pixel art scale. */
export function stampRows(
  g: Graphics,
  rows: readonly string[],
  palette: Record<string, number>,
  cx: number,
  cy: number,
  scale: number,
): void {
  stampSprite(g, rows, palette, cx, cy, Math.max(1, Math.round(scale)));
}

/** Mirrors a character grid so the same bitmap can face the other way. */
export function flipRows(rows: readonly string[]): string[] {
  return rows.map((row) => [...row].reverse().join(""));
}

/** Deterministic 0..1 hash for a cell index, stable across frames. */
export function cellNoise(index: number, salt = 0): number {
  let value = (index + 1) * 0x9e3779b1 + salt * 0x85ebca6b;
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

/** 16x16 pixel icon from the shared generated set, stamped into a Graphics. */
export function stampIcon(
  g: Graphics,
  name: string,
  cx: number,
  cy: number,
  scale: number,
  color: number,
): void {
  const rows: readonly string[] =
    PIXEL_ICON_ROWS[name as PixelIconName] ?? PIXEL_ICON_ROWS.gamepad2;
  stampRows(g, rows, { "#": color }, cx, cy, scale);
}

/** Sparse 12.5% speckle: floor texture without a checkerboard. */
export const FLOOR_DITHER: DitherPattern = [
  [0, 0, 0, 1, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 1, 0],
  [0, 1, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 1, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 1, 0, 0, 0],
];

/** Draws only the lit cells of a dither pattern, as a transparent overlay. */
export function ditherOverlay(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
  pattern: DitherPattern = DITHER.check25,
  cell = 2,
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const pw = Math.round(width);
  const ph = Math.round(height);
  const rows = pattern.length;
  const cols = pattern[0]?.length ?? 1;
  for (let ty = 0; ty < ph; ty += cell) {
    const row = pattern[Math.floor(ty / cell) % rows];
    if (!row) continue;
    for (let tx = 0; tx < pw; tx += cell) {
      if (!row[Math.floor(tx / cell) % cols]) continue;
      pixelRect(g, px + tx, py + ty, Math.min(cell, pw - tx), Math.min(cell, ph - ty), color);
    }
  }
}

/* -------------------------------- walls --------------------------------- */

export type WallKind = "barricade" | "crate" | "tombstone";

const WALL_KINDS: readonly WallKind[] = ["barricade", "crate", "tombstone"];

export function wallKind(index: number): WallKind {
  return WALL_KINDS[Math.floor(cellNoise(index, 7) * WALL_KINDS.length)] ?? "barricade";
}

/**
 * One blocked cell as a raised prop with a hard shadow. The light always
 * comes from the top-left, matching the arena frame and the character rim.
 */
export function drawWall(g: Graphics, x: number, y: number, size: number, index: number): void {
  const w = Math.max(2, Math.round(size));
  const kind = wallKind(index);
  const moss = cellNoise(index, 11) < 0.4;

  // One contact shadow step, then a single black outline for every prop.
  pixelRect(g, x + 2, y + 2, w, w, MIX.deepGray);
  pixelRect(g, x, y, w, w, VGA.black);

  if (kind === "crate") {
    pixelRect(g, x + 1, y + 1, w - 2, w - 2, MIX.brown);
    pixelRect(g, x + 1, y + 1, w - 2, 2, MIX.brownLight);
    pixelRect(g, x + 1, y + w - 3, w - 2, 2, MIX.deepMaroon);
    pixelLine(g, x + 2, y + 2, x + w - 3, y + w - 3, MIX.brownLight, 1);
    pixelLine(g, x + w - 3, y + 2, x + 2, y + w - 3, MIX.brownLight, 1);
    pixelRect(g, x + 2, y + Math.round(w / 2), w - 4, 1, MIX.deepMaroon);
  } else if (kind === "tombstone") {
    // Concrete slab with a stepped top, no oversized cross.
    const inset = Math.max(1, Math.round(w * 0.12));
    pixelRect(g, x + inset, y, w - inset * 2, w, VGA.black);
    pixelRect(g, x, y + inset, w, w - inset, VGA.black);
    pixelRect(g, x + inset, y + 1, w - inset * 2, w - 1, VGA.gray);
    pixelRect(g, x + 1, y + inset, w - 2, w - inset - 1, VGA.gray);
    pixelRect(g, x + inset, y + 1, w - inset * 2, 1, MIX.silverLight);
    pixelRect(g, x + 1, y + inset, 1, w - inset - 1, MIX.silverLight);
    pixelRect(g, x + 2, y + w - 3, w - 4, 2, MIX.inkMuted);
    pixelRect(
      g,
      x + Math.round(w * 0.32),
      y + Math.round(w * 0.35),
      Math.max(3, Math.round(w * 0.3)),
      2,
      MIX.inkMuted,
    );
    pixelRect(
      g,
      x + Math.round(w * 0.42),
      y + Math.round(w * 0.35) + 3,
      2,
      Math.max(2, Math.round(w * 0.22)),
      MIX.inkMuted,
    );
    pixelRect(g, x + Math.round(w * 0.32), y + Math.round(w * 0.68), 2, 2, MIX.deepGray);
  } else {
    // Metal barricade: ribs, two rivets and a short hazard foot.
    pixelRect(g, x + 1, y + 1, w - 2, w - 2, MIX.deepOlive);
    pixelRect(g, x + 1, y + 1, w - 2, 2, VGA.olive);
    pixelRect(g, x + 1, y + 1, w - 2, 1, MIX.silverLight);
    pixelRect(g, x + 1, y + w - 4, w - 2, 3, MIX.deepGray);
    for (let ry = y + 5; ry < y + w - 5; ry += 5) {
      pixelRect(g, x + 2, ry, w - 4, 1, MIX.deepGray);
    }
    for (let rx = x + 3; rx < x + w - 4; rx += 7) {
      pixelRect(g, rx, y + w - 3, 3, 1, VGA.yellow);
    }
    pixelRect(g, x + 2, y + 2, 1, 1, VGA.yellow);
    pixelRect(g, x + w - 3, y + 2, 1, 1, VGA.yellow);
  }

  if (moss) {
    ditherFill(g, x + 2, y + w - 2, w - 4, 2, MIX.deepOlive, VGA.green, DITHER.check25, 1);
  }
}

