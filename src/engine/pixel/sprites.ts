/*
 * Texture helpers for pixel art. Bitmaps are authored as character grids and
 * baked once into a canvas texture; repeating patterns become small tiles that
 * large surfaces can stretch without per-pixel graphics commands.
 */
import type Phaser from "phaser";
import { hex } from "./palette";
import type { DitherPattern } from "./dither";

export interface BitmapSpec {
  /** Character -> colour. Unknown characters (including ".") stay transparent. */
  palette: Record<string, number>;
  /** Rows of equal or differing length; short rows are padded transparent. */
  rows: readonly string[];
}

/** Bakes a character-grid bitmap into a texture; returns the texture key. */
export function bitmapTexture(scene: Phaser.Scene, key: string, spec: BitmapSpec): string {  if (scene.textures.exists(key)) return key;
  const height = spec.rows.length;
  const width = Math.max(0, ...spec.rows.map((row) => row.length));
  if (width === 0 || height === 0) return key;

  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return key;
  const context = texture.context;
  for (let y = 0; y < height; y += 1) {
    const row = spec.rows[y] ?? "";
    for (let x = 0; x < row.length; x += 1) {
      const color = spec.palette[row[x] ?? ""];
      if (color === undefined) continue;
      context.fillStyle = hex(color);
      context.fillRect(x, y, 1, 1);
    }
  }
  texture.refresh();
  return key;
}

/**
 * Stamps a character-grid sprite into an existing Graphics object, one
 * horizontal run at a time (no texture allocation). `x`/`y` address the
 * sprite centre; `scale` is an integer art scale.
 */
export function stampSprite(
  g: Phaser.GameObjects.Graphics,
  rows: readonly string[],
  palette: Record<string, number>,
  x: number,
  y: number,
  scale = 1,
): void {
  const s = Math.max(1, Math.round(scale));
  const height = rows.length;
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (width === 0 || height === 0) return;

  const ox = Math.round(x - (width * s) / 2);
  const oy = Math.round(y - (height * s) / 2);
  for (let ry = 0; ry < height; ry += 1) {
    const row = rows[ry] ?? "";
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
      g.fillRect(ox + rx * s, oy + ry * s, run * s, s);
      rx += run;
    }
  }
}

/**
 * Bakes a repeating two-colour dither tile into a texture; returns the key.
 * Pair it with a TileSprite for large dithered surfaces.
 */
export function patternTexture(
  scene: Phaser.Scene,
  key: string,
  base: number,
  alt: number,
  pattern: DitherPattern,
  cell = 2,
): string {
  if (scene.textures.exists(key)) return key;
  const rows = pattern.length;
  const cols = pattern[0]?.length ?? 1;
  const width = Math.max(1, cols * cell);
  const height = Math.max(1, rows * cell);
  const texture = scene.textures.createCanvas(key, width, height);
  if (!texture) return key;
  const context = texture.context;
  context.fillStyle = hex(base);
  context.fillRect(0, 0, width, height);
  context.fillStyle = hex(alt);
  for (let ry = 0; ry < rows; ry += 1) {
    const row = pattern[ry];
    if (!row) continue;
    for (let rx = 0; rx < cols; rx += 1) {
      if (!row[rx]) continue;
      context.fillRect(rx * cell, ry * cell, cell, cell);
    }
  }
  texture.refresh();
  return key;
}
