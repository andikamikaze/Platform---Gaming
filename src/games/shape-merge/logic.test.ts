import { describe, expect, it } from "vitest";
import {
  AGE_GATE,
  ARENA,
  DANGER_TIME,
  SHAPES,
  GRAVITY,
  MAX_SHAPE,
  SEQ,
  type Piece,
  clampAim,
  clampWall,
  clampY,
  dangerPass,
  shapeAt,
  maxReachableShape,
  mergePass,
  mulberry32,
  queueShape,
  stepPhysics,
} from "./logic";

function makePiece(id: number, shape: number, x: number, y: number, overrides: Partial<Piece> = {}): Piece {
  return { id, shape, x, y, vx: 0, vy: 0, age: 1, aboveT: 0, pop: false, ...overrides };
}

describe("shape-merge rules", () => {
  it("keeps the shape ladder ordered", () => {
    expect(SHAPES).toHaveLength(6);
    for (let index = 1; index < SHAPES.length; index += 1) {
      expect(shapeAt(index).radius).toBeGreaterThan(shapeAt(index - 1).radius);
      expect(shapeAt(index).score).toBeGreaterThan(shapeAt(index - 1).score);
    }
    expect(MAX_SHAPE).toBe(5);
    expect(shapeAt(99).short).toBe("CIR");
  });

  it("clamps drops between the walls and the floor", () => {
    expect(clampAim(-100, 14)).toBe(ARENA.left + 16);
    expect(clampAim(9999, 14)).toBe(ARENA.right - 16);
    expect(clampAim(260, 14)).toBe(260);
    expect(clampAim(Number.NaN, 14)).toBeGreaterThan(ARENA.left);
    expect(clampY(-10, 14)).toBe(16);
    expect(clampY(9999, 14)).toBe(ARENA.floor - 14);
  });

  it("bounces pieces off the arena walls", () => {
    const piece = makePiece(1, 0, 0, 200, { vx: -50 });
    clampWall(piece);
    expect(piece.x).toBe(ARENA.left + shapeAt(0).radius);
    expect(piece.vx).toBeGreaterThan(0);
  });

  it("cycles the drop queue deterministically", () => {
    expect(queueShape(SEQ, 0)).toBe(0);
    expect(queueShape(SEQ, 5)).toBe(2);
    expect(queueShape(SEQ, 6)).toBe(0);
    expect(queueShape(SEQ, -1)).toBe(2);
    expect(queueShape([], 3)).toBe(0);
  });

  it("simulates gravity deterministically and rests pieces on the floor", () => {
    const pieces = [makePiece(1, 0, 260, 60, { age: 0 })];
    const clone = pieces.map((piece) => ({ ...piece }));
    for (let step = 0; step < 240; step += 1) stepPhysics(pieces, 1 / 60, GRAVITY);
    for (let step = 0; step < 240; step += 1) stepPhysics(clone, 1 / 60, GRAVITY);
    expect(pieces).toEqual(clone);
    expect(pieces[0]?.y).toBeCloseTo(ARENA.floor - shapeAt(0).radius, 0);
  });

  it("merges touching same-shape pieces once they are old enough", () => {
    const pieces = [makePiece(1, 0, 250, 400), makePiece(2, 0, 268, 400)];
    const outcome = mergePass(pieces, 3);
    expect(outcome.pieces).toHaveLength(1);
    expect(outcome.pieces[0]?.shape).toBe(1);
    expect(outcome.pieces[0]?.id).toBe(3);
    expect(outcome.scoreGain).toBe(20);
    expect(outcome.produced).toEqual([1]);
    expect(outcome.nextId).toBe(4);
  });

  it("does not merge pieces younger than the age gate", () => {
    const pieces = [makePiece(1, 0, 250, 400, { age: AGE_GATE / 2 }), makePiece(2, 0, 260, 400, { age: 0.1 })];
    expect(mergePass(pieces, 3).pieces).toHaveLength(2);
  });

  it("annihilates two Pentagram pieces for the legacy bonus", () => {
    const pieces = [makePiece(1, 5, 250, 380), makePiece(2, 5, 260, 380)];
    const outcome = mergePass(pieces, 3);
    expect(outcome.pieces).toHaveLength(0);
    expect(outcome.scoreGain).toBe(150);
    expect(outcome.produced).toEqual([]);
  });

  it("stacks and merges two dropped Circle pieces in a full physics pass", () => {
    const pieces: Piece[] = [makePiece(1, 0, 260, ARENA.dropY, { age: 0, vy: 60 })];
    let nextId = 2;
    for (let step = 0; step < 90; step += 1) stepPhysics(pieces, 1 / 60, GRAVITY);
    pieces.push(makePiece(nextId, 0, 260, ARENA.dropY, { age: 0, vy: 60 }));
    nextId += 1;

    let merged = false;
    for (let step = 0; step < 600 && !merged; step += 1) {
      stepPhysics(pieces, 1 / 60, GRAVITY);
      const outcome = mergePass(pieces, nextId);
      pieces.splice(0, pieces.length, ...outcome.pieces);
      nextId = outcome.nextId;
      merged = outcome.produced.length > 0;
    }
    expect(merged).toBe(true);
    expect(pieces.some((piece) => piece.shape === 1)).toBe(true);
  });

  it("accumulates danger time only for settled pieces above the line", () => {
    const resting = makePiece(1, 0, 260, 60);
    let overflow = false;
    for (let step = 0; step < Math.ceil(DANGER_TIME / 0.1) + 2; step += 1) {
      overflow = dangerPass([resting], 0.1, false) || overflow;
    }
    expect(overflow).toBe(true);

    const shielded = makePiece(2, 0, 260, 60);
    for (let step = 0; step < Math.ceil(DANGER_TIME / 0.1) + 2; step += 1) {
      expect(dangerPass([shielded], 0.1, true)).toBe(false);
    }

    const falling = makePiece(3, 0, 260, 60, { vy: 400 });
    for (let step = 0; step < 40; step += 1) dangerPass([falling], 0.1, false);
    expect(falling.aboveT).toBe(0);
  });

  it("solves reachable shapes from the queue resources", () => {
    expect(maxReachableShape([], [0, 0], 1)).toBe(1);
    expect(maxReachableShape([], SEQ, 3)).toBe(MAX_SHAPE);
    expect(maxReachableShape([5], [])).toBe(5);
    expect(maxReachableShape([], [])).toBe(0);
  });

  it("uses a deterministic seeded RNG", () => {
    const first = mulberry32(12345);
    const second = mulberry32(12345);
    for (let index = 0; index < 6; index += 1) expect(first()).toBe(second());
    expect(first()).not.toBe(mulberry32(54321)());
  });
});
