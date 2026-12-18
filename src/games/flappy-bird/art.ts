/*
 * Pixel art for Flappy Bird. Everything is authored as character grids and
 * stamped straight into a Graphics object, so no texture atlas or image asset
 * ships with the game.
 *
 * "Pip" is an original character: a round yellow bird with a red scarf, a
 * white belly and three wing frames. It is deliberately not a copy of the
 * classic Flappy Bird sprite.
 */
import type Phaser from "phaser";
import { MIX, VGA } from "../../engine/pixel";

type Graphics = Phaser.GameObjects.Graphics;

export const BIRD_PALETTE: Record<string, number> = {
  K: VGA.black,
  Y: VGA.yellow,
  L: VGA.white,
  W: VGA.white,
  B: VGA.black,
  O: MIX.brown,
  R: VGA.red,
  S: VGA.silver,
  F: MIX.brown,
};

/** 16x12 body facing right: round head, white belly, orange beak. */
export const BIRD_BODY = [
  "................",
  "......KKKK......",
  ".....KYYYYK.....",
  "....KYYYYYYK....",
  "....KYWWWYYK....",
  "....KYWBWYYK....",
  "....KYYYYYYK....",
  "....KYYYYYYK....",
  "...KYYYYYYYKK...",
  "...KYYYYYYYOOOK.",
  "...KYYYYYYYKKKK.",
  "....KKKKKKK.....",
] as const;

/** Three wing frames: up, mid, down. Stamped over the body's left side. */
export const BIRD_WINGS: readonly (readonly string[])[] = [
  ["..WW.", ".WWSS", "WWS.."],
  ["..WW.", ".WWSS", "..WS."],
  [".WW..", ".WWSS", "..WSS"],
] as const;

/**
 * Stamps a character-grid sprite with a per-row horizontal shear, so the bird
 * can tilt up or dive while every pixel stays on the integer grid.
 */
export function stampTilted(
  g: Graphics,
  rows: readonly string[],
  palette: Record<string, number>,
  x: number,
  y: number,
  scale: number,
  tilt: number,
): void {
  const s = Math.max(1, Math.round(scale));
  const height = rows.length;
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (width === 0 || height === 0) return;
  const ox = Math.round(x - (width * s) / 2);
  const oy = Math.round(y - (height * s) / 2);

  for (let ry = 0; ry < height; ry += 1) {
    const row = rows[ry] ?? "";
    const dx = Math.round((ry - height / 2) * tilt * 0.7) * s;
    let rx = 0;
    while (rx < row.length) {
      const ch = row[rx] ?? ".";
      const color = palette[ch];
      if (color === undefined) {
        rx += 1;
        continue;
      }
      let run = 1;
      while (row[rx + run] === ch) run += 1;
      g.fillStyle(color, 1);
      g.fillRect(ox + rx * s + dx, oy + ry * s, run * s, s);
      rx += run;
    }
  }
}

/**
 * The bird in one call: body (sheared by tilt), wing frame, scarf band and
 * tail, feet, and the X eye when the run is over.
 */
export function drawBird(
  g: Graphics,
  x: number,
  y: number,
  scale: number,
  wing: number,
  tilt: number,
  dead: boolean,
): void {
  const s = Math.max(1, Math.round(scale));
  const px = Math.round(x);
  const py = Math.round(y);

  stampTilted(g, BIRD_BODY, BIRD_PALETTE, px, py, s, tilt);

  const wingRows = BIRD_WINGS[Math.max(0, Math.min(BIRD_WINGS.length - 1, wing))] ?? BIRD_WINGS[1]!;
  stampTilted(g, wingRows, BIRD_PALETTE, px - 5 * s, py + 1 * s, s, tilt);

  /* Scarf: a red band at the neck plus a two-pixel tail that trails left. */
  g.fillStyle(VGA.red, 1);
  g.fillRect(px - 4 * s, py + 2 * s, 8 * s, 2 * s);
  g.fillStyle(VGA.maroon, 1);
  g.fillRect(px - 6 * s, py + 3 * s, 3 * s, s);
  g.fillRect(px - 7 * s, py + 4 * s, 2 * s, s);

  /* Feet. */
  g.fillStyle(MIX.brown, 1);
  g.fillRect(px - 2 * s, py + 6 * s, s, s);
  g.fillRect(px + 2 * s, py + 6 * s, s, s);

  if (dead) {
    g.fillStyle(VGA.black, 1);
    g.fillRect(px + 1 * s, py - 2 * s, s, s);
    g.fillRect(px + 3 * s, py - 2 * s, s, s);
    g.fillRect(px + 2 * s, py - 1 * s, s, s);
    g.fillRect(px + 1 * s, py, s, s);
    g.fillRect(px + 3 * s, py, s, s);
  }
}
