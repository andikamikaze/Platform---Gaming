/*
 * Pure tangram geometry and rules. No Phaser, no DOM: shared by the scene,
 * the level validator and the unit tests.
 *
 * Ported from Gaming/tangram.js (geometry helpers + raster win check).
 */

export type Vec2 = readonly [number, number];
export type Polygon = readonly Vec2[];

export interface PieceTransform {
  x: number;
  y: number;
  /** Rotation in 45-degree steps, 0-7. */
  rot: number;
  flip: boolean;
}

export interface TangramPiece {
  id: number;
  /** Piece polygon centred on its own centroid. */
  shape: Polygon;
  color: string;
  flippable: boolean;
  /** Where the piece belongs to fill the silhouette. */
  solution: PieceTransform;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  w: number;
  h: number;
}

export const ROT_STEPS = 8;
export const DEG45 = Math.PI / 4;
/** World units a piece may be off before it snaps to a solution slot. */
export const SNAP_DIST = 30;
/** Raster resolution used by the win check. */
export const RASTER = 360;

export function rotatePoint([x, y]: Vec2, radians: number): Vec2 {
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [x * cos - y * sin, x * sin + y * cos];
}

export function normRot(rot: number): number {
  return ((Math.round(rot) % ROT_STEPS) + ROT_STEPS) % ROT_STEPS;
}

/** Applies flip, then rotation, then translation. */
export function transformPoly(poly: Polygon, transform: PieceTransform): Vec2[] {
  const radians = normRot(transform.rot) * DEG45;
  return poly.map((point) => {
    const flipped: Vec2 = [transform.flip ? -point[0] : point[0], point[1]];
    const [x, y] = rotatePoint(flipped, radians);
    return [x + transform.x, y + transform.y];
  });
}

export function centroid(poly: Polygon): Vec2 {
  let x = 0;
  let y = 0;
  for (const point of poly) {
    x += point[0];
    y += point[1];
  }
  const count = Math.max(1, poly.length);
  return [x / count, y / count];
}

export function boundsOf(points: readonly Vec2[]): Bounds {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: 0, maxY: 0, w: 0, h: 0 };
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
}

export function polyArea(poly: Polygon): number {
  let area = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const current = poly[i];
    const previous = poly[j];
    if (!current || !previous) continue;
    area += (previous[0] + current[0]) * (previous[1] - current[1]);
  }
  return Math.abs(area / 2);
}

export function pointInPoly(x: number, y: number, poly: Polygon): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const current = poly[i];
    const previous = poly[j];
    if (!current || !previous) continue;
    const xi = current[0];
    const yi = current[1];
    const xj = previous[0];
    const yj = previous[1];
    const hit = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi || 1e-12) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

/** Separating-axis overlap test with the legacy 0.7-unit tolerance. */
export function polysOverlap(a: Polygon, b: Polygon): boolean {
  const axes: Vec2[] = [];
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i += 1) {
      const p1 = poly[i];
      const p2 = poly[(i + 1) % poly.length];
      if (!p1 || !p2) continue;
      axes.push([-(p2[1] - p1[1]), p2[0] - p1[0]]);
    }
  }
  for (const [ax, ay] of axes) {
    let aMin = Infinity;
    let aMax = -Infinity;
    let bMin = Infinity;
    let bMax = -Infinity;
    for (const [x, y] of a) {
      const projection = x * ax + y * ay;
      if (projection < aMin) aMin = projection;
      if (projection > aMax) aMax = projection;
    }
    for (const [x, y] of b) {
      const projection = x * ax + y * ay;
      if (projection < bMin) bMin = projection;
      if (projection > bMax) bMax = projection;
    }
    if (aMax <= bMin + 0.7 || bMax <= aMin + 0.7) return false;
  }
  return true;
}

export function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

/** True when a piece state matches a solution slot (legacy SNAP_DIST). */
export function matchesSolution(state: PieceTransform, solution: PieceTransform, tolerance = SNAP_DIST): boolean {
  return (
    normRot(state.rot) === normRot(solution.rot) &&
    state.flip === solution.flip &&
    distance(state.x, state.y, solution.x, solution.y) < tolerance
  );
}

export interface RasterResult {
  ok: boolean;
  uncovered: number;
  outside: number;
  overlap: number;
  silTotal: number;
}

/**
 * Legacy raster win check: paint the silhouette, then every placed piece.
 * A level is solved when the silhouette is covered, nothing sticks outside
 * and no two pieces overlap (2.5% pixel tolerance for edges).
 */
export function rasterCheck(
  solPolys: readonly Polygon[],
  placedPolys: readonly Polygon[],
  raster = RASTER,
): RasterResult {
  const all = solPolys.flatMap((poly) => poly);
  const bb = boundsOf(all);
  const pad = 20;
  const scale = Math.min(
    (raster - pad * 2) / Math.max(1, bb.w),
    (raster - pad * 2) / Math.max(1, bb.h),
  );
  const ox = pad - bb.minX * scale + (raster - pad * 2 - bb.w * scale) / 2;
  const oy = pad - bb.minY * scale + (raster - pad * 2 - bb.h * scale) / 2;
  const width = raster;
  const height = raster;
  const silhouette = new Uint8Array(width * height);
  const fill = new Int16Array(width * height);
  fill.fill(-1);

  function paint(poly: Polygon, target: "sil" | "fill", value: number): void {
    const b = boundsOf(poly);
    const x0 = Math.max(0, Math.floor(b.minX * scale + ox));
    const x1 = Math.min(width - 1, Math.ceil(b.maxX * scale + ox));
    const y0 = Math.max(0, Math.floor(b.minY * scale + oy));
    const y1 = Math.min(height - 1, Math.ceil(b.maxY * scale + oy));
    const scaled = poly.map(([x, y]) => [x * scale + ox, y * scale + oy] as Vec2);
    for (let yy = y0; yy <= y1; yy += 1) {
      for (let xx = x0; xx <= x1; xx += 1) {
        if (!pointInPoly(xx + 0.5, yy + 0.5, scaled)) continue;
        const index = yy * width + xx;
        if (target === "sil") {
          silhouette[index] = 1;
          continue;
        }
        const current = fill[index] ?? -1;
        if (current === -1) {
          fill[index] = value;
        } else if (current !== value && current !== -2) {
          const previousPoly = placedPolys[current];
          const nextPoly = placedPolys[value];
          if (previousPoly && nextPoly && polysOverlap(previousPoly, nextPoly)) fill[index] = -2;
          // Otherwise this is an edge-touching boundary pixel: keep the first owner.
        }
      }
    }
  }

  for (const poly of solPolys) paint(poly, "sil", 1);
  for (let i = 0; i < placedPolys.length; i += 1) {
    const poly = placedPolys[i];
    if (poly) paint(poly, "fill", i);
  }

  let silTotal = 0;
  let covered = 0;
  let outside = 0;
  let overlap = 0;
  for (let i = 0; i < width * height; i += 1) {
    const inSilhouette = (silhouette[i] ?? 0) !== 0;
    const owner = fill[i] ?? -1;
    if (inSilhouette) {
      silTotal += 1;
      if (owner >= 0) covered += 1;
    }
    if (owner >= 0 && !inSilhouette) outside += 1;
    if (owner === -2) overlap += 1;
  }
  const uncovered = silTotal - covered;
  const ok = silTotal > 0 && uncovered <= silTotal * 0.025 && outside <= silTotal * 0.025 && overlap === 0;
  return { ok, uncovered, outside, overlap, silTotal };
}

/**
 * True when every piece sits on its solution slot without overlaps and the
 * resulting arrangement passes the raster win check. Used by level validation.
 */
export function solutionFits(
  level: { pieces: readonly TangramPiece[]; silhouette: readonly Polygon[] },
  raster = RASTER,
): boolean {
  const placed = level.pieces.map((piece) => transformPoly(piece.shape, piece.solution));
  for (let i = 0; i < placed.length; i += 1) {
    for (let j = i + 1; j < placed.length; j += 1) {
      const a = placed[i];
      const b = placed[j];
      if (a && b && polysOverlap(a, b)) return false;
    }
  }
  return rasterCheck(level.silhouette, placed, raster).ok;
}
