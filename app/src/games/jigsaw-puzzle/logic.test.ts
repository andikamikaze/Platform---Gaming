import { describe, expect, it } from "vitest";
import { ART_HEIGHT, ART_WIDTH } from "./art";
import {
  TAB_RATIO,
  createPieces,
  createSeededRandom,
  flattenPath,
  isAccepted,
  normRot,
  pieceEdges,
  piecePath,
  solutionCells,
  type JigsawSpec,
} from "./logic";

const spec: JigsawSpec = { cols: 4, rows: 3, rotation: true, artIdx: 0, edgeSeed: 123456 };

describe("jigsaw rules", () => {
  it("normalises rotation to quarter turns", () => {
    expect(normRot(-90)).toBe(270);
    expect(normRot(360)).toBe(0);
    expect(normRot(450)).toBe(90);
  });

  it("only accepts the home cell while upright", () => {
    const piece = { id: "p0", homeCol: 1, homeRow: 2, rot: 0, placed: false };
    expect(isAccepted(piece, 1, 2)).toBe(true);
    expect(isAccepted(piece, 0, 2)).toBe(false);
    expect(isAccepted({ ...piece, rot: 90 }, 1, 2)).toBe(false);
    expect(isAccepted({ ...piece, placed: true }, 1, 2)).toBe(false);
  });

  it("interlocks neighbouring piece edges", () => {
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        expect(pieceEdges(col, row, 4, 3, 98765).right).toBe(-pieceEdges(col + 1, row, 4, 3, 98765).left);
      }
    }
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        expect(pieceEdges(col, row, 4, 3, 98765).bottom).toBe(-pieceEdges(col, row + 1, 4, 3, 98765).top);
      }
    }
    expect(pieceEdges(0, 0, 4, 3, 1).top).toBe(0);
    expect(pieceEdges(0, 0, 4, 3, 1).left).toBe(0);
    expect(pieceEdges(3, 2, 4, 3, 1).right).toBe(0);
    expect(pieceEdges(3, 2, 4, 3, 1).bottom).toBe(0);
  });

  it("builds a closed piece path inside its padded cell", () => {
    const points = flattenPath(piecePath(2, 1, 4, 3, 424242), 8);
    expect(points.length).toBeGreaterThan(20);
    const first = points[0];
    const last = points[points.length - 1];
    if (!first || !last) throw new Error("empty path");
    expect(last.x).toBeCloseTo(first.x, 6);
    expect(last.y).toBeCloseTo(first.y, 6);

    const cellW = ART_WIDTH / 4;
    const cellH = ART_HEIGHT / 3;
    const tab = Math.min(cellW, cellH) * TAB_RATIO;
    for (const point of points) {
      expect(point.x).toBeGreaterThanOrEqual(2 * cellW - tab - 1e-6);
      expect(point.x).toBeLessThanOrEqual(3 * cellW + tab + 1e-6);
      expect(point.y).toBeGreaterThanOrEqual(1 * cellH - tab - 1e-6);
      expect(point.y).toBeLessThanOrEqual(2 * cellH + tab + 1e-6);
    }
  });

  it("changes the cut pattern with the edge seed", () => {
    const patterns = new Set(
      [1, 2, 3, 4, 5].map((seed) => JSON.stringify(pieceEdges(0, 0, 4, 3, seed))),
    );
    expect(patterns.size).toBeGreaterThan(1);
  });

  it("builds deterministic pieces with a shuffled tray", () => {
    const first = createPieces(spec, 7);
    const second = createPieces(spec, 7);
    expect(first.pieces).toEqual(second.pieces);
    expect(first.order).toEqual(second.order);
    expect(new Set(first.order).size).toBe(spec.cols * spec.rows);
    expect(first.pieces.some((piece) => piece.rot !== 0)).toBe(true);
  });

  it("never rotates pieces on a no-rotation level", () => {
    const setup = createPieces({ ...spec, rotation: false }, 3);
    expect(setup.pieces.every((piece) => piece.rot === 0)).toBe(true);
  });

  it("seeds the RNG deterministically", () => {
    const a = createSeededRandom(42);
    const b = createSeededRandom(42);
    for (let index = 0; index < 5; index += 1) expect(a()).toBe(b());
  });

  it("has exactly one solution covering every cell", () => {
    const solution = solutionCells(spec);
    expect(solution).not.toBeNull();
    expect(solution).toHaveLength(spec.cols * spec.rows);
    expect(new Set(solution?.map((cell) => `${cell.col},${cell.row}`)).size).toBe(spec.cols * spec.rows);
  });
});
