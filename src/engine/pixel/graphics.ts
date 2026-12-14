/*
 * Integer-grid drawing primitives for pixel-art game scenes. Every helper
 * snaps to whole pixels and uses rectangular runs, so nothing is antialiased
 * and the result stays crisp at any integer scale.
 */
import type Phaser from "phaser";
import { DITHER, type DitherPattern } from "./dither";

type Graphics = Phaser.GameObjects.Graphics;

export interface BevelOptions {
  fill?: number;
  light?: number;
  dark?: number;
  thickness?: number;
  /** Outset bevel for raised chrome, inset for wells. */
  raised?: boolean;
}

/** Rectangular bevel: light on top/left when raised, dark when sunken. */
export function bevelRect(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  options: BevelOptions = {},
): void {
  const w = Math.round(width);
  const h = Math.round(height);
  const px = Math.round(x);
  const py = Math.round(y);
  if (w <= 0 || h <= 0) return;

  if (options.fill !== undefined) {
    g.fillStyle(options.fill, 1);
    g.fillRect(px, py, w, h);
  }

  const requested = Math.max(1, Math.round(options.thickness ?? 2));
  const t = Math.min(requested, Math.floor(Math.min(w, h) / 2));
  if (t <= 0) return;

  const raised = options.raised ?? true;
  const light = options.light ?? 0xffffff;
  const dark = options.dark ?? 0x404040;

  g.fillStyle(raised ? light : dark, 1);
  g.fillRect(px, py, w, t);
  g.fillRect(px, py, t, h);
  g.fillStyle(raised ? dark : light, 1);
  g.fillRect(px, py + h - t, w, t);
  g.fillRect(px + w - t, py, t, h);
}

/** Sunken white well, the standard container for editable or selected content. */
export function wellRect(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  fill = 0xffffff,
  options: Omit<BevelOptions, "fill" | "raised"> = {},
): void {
  bevelRect(g, x, y, width, height, { ...options, fill, raised: false });
}

/** Hard offset shadow with no blur. Draw it before the element it belongs to. */
export function hardShadow(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  offset = 2,
  color = 0x000000,
): void {
  g.fillStyle(color, 1);
  g.fillRect(Math.round(x + offset), Math.round(y + offset), Math.round(width), Math.round(height));
}

/** Solid integer-aligned rectangle. */
export function pixelRect(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
): void {
  g.fillStyle(color, 1);
  g.fillRect(Math.round(x), Math.round(y), Math.round(width), Math.round(height));
}

/**
 * Filled pixel ellipse built from horizontal runs. Use it for holes, shadows
 * and round props instead of Phaser's antialiased ellipses.
 */
export function pixelEllipse(
  g: Graphics,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: number,
): void {
  const px = Math.round(cx);
  const py = Math.round(cy);
  const a = Math.max(1, Math.round(rx));
  const b = Math.max(1, Math.round(ry));
  g.fillStyle(color, 1);
  for (let dy = -b; dy <= b; dy += 1) {
    const span = Math.floor(a * Math.sqrt(Math.max(0, 1 - (dy * dy) / (b * b))));
    g.fillRect(px - span, py + dy, span * 2 + 1, 1);
  }
}

/** Stepped outline ellipse; thickness is measured in whole pixels. */
export function pixelEllipseOutline(
  g: Graphics,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: number,
  thickness = 2,
): void {
  const px = Math.round(cx);
  const py = Math.round(cy);
  const a = Math.max(1, Math.round(rx));
  const b = Math.max(1, Math.round(ry));
  const t = Math.max(1, Math.round(thickness));
  g.fillStyle(color, 1);

  const plot = (x: number, y: number): void => {
    g.fillRect(px + x, py + y, t, t);
    g.fillRect(px - x - t + 1, py + y, t, t);
    g.fillRect(px + x, py - y - t + 1, t, t);
    g.fillRect(px - x - t + 1, py - y - t + 1, t, t);
  };

  let x = 0;
  let y = b;
  const a2 = a * a;
  const b2 = b * b;
  let px2 = 0;
  let py2 = 2 * a2 * y;
  let p = Math.round(b2 - a2 * b + 0.25 * a2);
  while (px2 < py2) {
    plot(x, y);
    x += 1;
    px2 += 2 * b2;
    if (p < 0) {
      p += b2 + px2;
    } else {
      y -= 1;
      py2 -= 2 * a2;
      p += b2 + px2 - py2;
    }
  }
  p = Math.round(b2 * (x + 0.5) * (x + 0.5) + a2 * (y - 1) * (y - 1) - a2 * b2);
  while (y >= 0) {
    plot(x, y);
    y -= 1;
    py2 -= 2 * a2;
    if (p > 0) {
      p += a2 - py2;
    } else {
      x += 1;
      px2 += 2 * b2;
      p += a2 - py2 + px2;
    }
  }
}

/** Bresenham line drawn as square pixels. */
export function pixelLine(
  g: Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: number,
  size = 2,
): void {
  let x = Math.round(x0);
  let y = Math.round(y0);
  const ex = Math.round(x1);
  const ey = Math.round(y1);
  const dx = Math.abs(ex - x);
  const dy = Math.abs(ey - y);
  const sx = x < ex ? 1 : -1;
  const sy = y < ey ? 1 : -1;
  const s = Math.max(1, Math.round(size));
  let err = dx - dy;
  g.fillStyle(color, 1);

  for (;;) {
    g.fillRect(x, y, s, s);
    if (x === ex && y === ey) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}

/**
 * Two-colour dither fill. Intended for small panels and props; large surfaces
 * use a repeating texture instead (see `patternTexture` in sprites.ts).
 */
export function ditherFill(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  base: number,
  alt: number,
  pattern: DitherPattern = DITHER.check50,
  cell = 2,
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const w = Math.round(width);
  const h = Math.round(height);
  if (w <= 0 || h <= 0) return;
  g.fillStyle(base, 1);
  g.fillRect(px, py, w, h);

  const rows = pattern.length;
  const cols = pattern[0]?.length ?? 1;
  const tileW = Math.max(1, cols * cell);
  const tileH = Math.max(1, rows * cell);
  g.fillStyle(alt, 1);
  for (let ty = 0; ty < h; ty += tileH) {
    const rowSpan = Math.min(tileH, h - ty);
    for (let ry = 0; ry < rows; ry += 1) {
      const row = pattern[ry];
      if (!row) continue;
      const cellY = ty + ry * cell;
      if (cellY >= h) break;
      const cellH = Math.min(cell, h - cellY, rowSpan - ry * cell);
      if (cellH <= 0) continue;
      for (let tx = 0; tx < w; tx += tileW) {
        for (let rx = 0; rx < cols; rx += 1) {
          if (!row[rx]) continue;
          const cellX = tx + rx * cell;
          if (cellX >= w) break;
          g.fillRect(px + cellX, py + cellY, Math.min(cell, w - cellX), cellH);
        }
      }
    }
  }
}

/**
 * Dithered pixel ellipse: chunky cells on a checker phase instead of a solid
 * fill. Defaults (4x2 cells) match the smoke/glow look used by the games.
 */
export function ditherEllipse(
  g: Graphics,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: number,
  options: { cellX?: number; cellY?: number } = {},
): void {
  const px = Math.round(cx);
  const py = Math.round(cy);
  const a = Math.max(1, Math.round(rx));
  const b = Math.max(1, Math.round(ry));
  const cellX = Math.max(1, Math.round(options.cellX ?? 4));
  const cellY = Math.max(1, Math.round(options.cellY ?? 2));
  g.fillStyle(color, 1);
  for (let dy = -b; dy <= b; dy += cellY) {
    const span = Math.floor(a * Math.sqrt(Math.max(0, 1 - (dy * dy) / (b * b))));
    for (let dx = -span; dx <= span; dx += cellX) {
      if (((Math.floor(dx / cellX) + Math.floor(dy / cellY)) & 1) !== 0) continue;
      g.fillRect(px + dx, py + dy, Math.min(cellX, span - dx + 1), cellY);
    }
  }
}

export interface DitherPolygonOptions {
  /** Vertical distance between rasterised scanlines. */
  rowStep?: number;
  /** Horizontal repeat of the dither. */
  period?: number;
  /** Filled pixels per period. */
  duty?: number;
}

/** Solid polygon fill on integer rows; pairs with `ditherPolygon`. */
export function fillPolygon(
  g: Graphics,
  points: ReadonlyArray<readonly [number, number]>,
  color: number,
  alpha = 1,
): void {
  if (points.length < 3) return;
  const edges: Array<[number, number, number, number]> = [];
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < points.length; i += 1) {
    const from = points[i];
    const to = points[(i + 1) % points.length];
    if (!from || !to) continue;
    edges.push([from[0], from[1], to[0], to[1]]);
    minY = Math.min(minY, from[1]);
    maxY = Math.max(maxY, from[1]);
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) return;

  g.fillStyle(color, alpha);
  for (let yy = Math.floor(minY); yy <= Math.ceil(maxY); yy += 1) {
    const hits: number[] = [];
    for (const [x1, y1, x2, y2] of edges) {
      if ((y1 <= yy && y2 > yy) || (y2 <= yy && y1 > yy)) {
        hits.push(x1 + ((yy - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    hits.sort((left, right) => left - right);
    for (let i = 0; i + 1 < hits.length; i += 2) {
      const from = Math.round(hits[i] ?? 0);
      const to = Math.round(hits[i + 1] ?? 0);
      if (to > from) g.fillRect(from, yy, to - from, 1);
    }
  }
}

/**
 * Rasterises a closed polygon as scanline runs with a stepped dither. Used for
 * light cones, beams and other shapes that would otherwise need a gradient.
 */
export function ditherPolygon(
  g: Graphics,
  points: ReadonlyArray<readonly [number, number]>,
  color: number,
  options: DitherPolygonOptions = {},
): void {
  if (points.length < 3) return;
  const rowStep = Math.max(1, Math.round(options.rowStep ?? 4));
  const period = Math.max(1, Math.round(options.period ?? 8));
  const duty = Math.max(1, Math.min(period, Math.round(options.duty ?? 4)));
  const lineH = Math.max(1, Math.floor(rowStep / 2));

  const edges: Array<[number, number, number, number]> = [];
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < points.length; i += 1) {
    const from = points[i];
    const to = points[(i + 1) % points.length];
    if (!from || !to) continue;
    edges.push([from[0], from[1], to[0], to[1]]);
    minY = Math.min(minY, from[1]);
    maxY = Math.max(maxY, from[1]);
  }
  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) return;

  for (let yy = Math.floor(minY); yy <= Math.ceil(maxY); yy += rowStep) {
    const hits: number[] = [];
    for (const [x1, y1, x2, y2] of edges) {
      if ((y1 <= yy && y2 > yy) || (y2 <= yy && y1 > yy)) {
        hits.push(x1 + ((yy - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    hits.sort((left, right) => left - right);
    for (let i = 0; i + 1 < hits.length; i += 2) {
      const from = Math.round(hits[i] ?? 0);
      const to = Math.round(hits[i + 1] ?? 0);
      const phase = Math.floor(yy / rowStep) % 2 === 0 ? 0 : duty;
      const start = from + (((phase - from) % period) + period) % period;
      for (let xx = start; xx < to; xx += period) {
        pixelRect(g, xx, yy, Math.min(duty, to - xx), lineH, color);
      }
    }
  }
}
