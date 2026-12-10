import { describe, expect, it } from "vitest";
import {
  boundsOf,
  centroid,
  matchesSolution,
  normRot,
  pointInPoly,
  polyArea,
  polysOverlap,
  rasterCheck,
  rotatePoint,
  solutionFits,
  transformPoly,
  type Polygon,
} from "./logic";
import { generateEndlessLevel, levelConfig } from "./levels";

const square: Polygon = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];

describe("tangram geometry", () => {
  it("normalises rotations to 45-degree steps", () => {
    expect(normRot(0)).toBe(0);
    expect(normRot(8)).toBe(0);
    expect(normRot(-1)).toBe(7);
    expect(normRot(9)).toBe(1);
  });

  it("rotates points around the origin", () => {
    const [x, y] = rotatePoint([1, 0], Math.PI / 2);
    expect(x).toBeCloseTo(0, 6);
    expect(y).toBeCloseTo(1, 6);
  });

  it("measures centroids, bounds and areas", () => {
    expect(centroid(square)).toEqual([5, 5]);
    expect(boundsOf(square)).toMatchObject({ minX: 0, minY: 0, maxX: 10, maxY: 10, w: 10, h: 10 });
    expect(polyArea(square)).toBe(100);
  });

  it("hit-tests points inside a polygon", () => {
    expect(pointInPoly(5, 5, square)).toBe(true);
    expect(pointInPoly(15, 5, square)).toBe(false);
    expect(pointInPoly(-1, -1, square)).toBe(false);
  });

  it("detects overlapping polygons but not edge-touching ones", () => {
    const overlapping: Polygon = [
      [5, 5],
      [15, 5],
      [15, 15],
      [5, 15],
    ];
    const touching: Polygon = [
      [10, 0],
      [20, 0],
      [20, 10],
      [10, 10],
    ];
    expect(polysOverlap(square, overlapping)).toBe(true);
    expect(polysOverlap(square, touching)).toBe(false);
  });

  it("keeps piece shapes centred and puts them back on their solution", () => {
    const level = levelConfig(1);
    for (const piece of level.pieces) {
      const [cx, cy] = centroid(piece.shape);
      expect(Math.abs(cx)).toBeLessThan(0.01);
      expect(Math.abs(cy)).toBeLessThan(0.01);
    }
    const first = level.pieces[0];
    expect(first).toBeDefined();
    if (!first) return;
    const placed = transformPoly(first.shape, first.solution);
    expect(polyArea(placed)).toBeCloseTo(polyArea(first.shape), 4);
  });

  it("accepts the intended solution and rejects a displaced piece", () => {
    const level = levelConfig(1);
    expect(solutionFits(level, 180)).toBe(true);
    const displaced = {
      ...level,
      pieces: level.pieces.map((piece, index) =>
        index === 0 ? { ...piece, solution: { ...piece.solution, x: piece.solution.x + 60 } } : piece,
      ),
    };
    expect(solutionFits(displaced, 180)).toBe(false);
  });

  it("reports gaps and overlaps from the raster win check", () => {
    const level = levelConfig(1);
    const placed = level.pieces.map((piece) => transformPoly(piece.shape, piece.solution));
    expect(rasterCheck(level.silhouette, placed, 180).ok).toBe(true);
    expect(rasterCheck(level.silhouette, placed.slice(0, -1), 180).ok).toBe(false);
  });

  it("snaps only when rotation, flip and position all match", () => {
    const solution = { x: 10, y: 20, rot: 3, flip: false };
    expect(matchesSolution({ x: 12, y: 20, rot: 3, flip: false }, solution)).toBe(true);
    expect(matchesSolution({ x: 12, y: 20, rot: 4, flip: false }, solution)).toBe(false);
    expect(matchesSolution({ x: 12, y: 20, rot: 3, flip: true }, solution)).toBe(false);
    expect(matchesSolution({ x: 60, y: 20, rot: 3, flip: false }, solution)).toBe(false);
  });

  it("generates deterministic, solvable endless levels", () => {
    const first = generateEndlessLevel(101);
    expect(first).toEqual(generateEndlessLevel(101));
    expect(first).not.toEqual(generateEndlessLevel(102));
    expect(first.pieces.length).toBeGreaterThanOrEqual(4);
    expect(solutionFits(first, 180)).toBe(true);
  });
});
