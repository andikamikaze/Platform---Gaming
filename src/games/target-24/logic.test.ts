import { describe, expect, it } from "vitest";
import {
  EPS,
  TARGET,
  applyOp,
  fmt,
  generateEndlessPuzzle,
  solvable,
  solveExpr,
  solveSteps,
} from "./logic";
import { target24Campaign } from "./levels";

describe("target-24 rules", () => {
  it("applies the four operations and blocks division by zero", () => {
    expect(applyOp(2, 3, "+")).toBe(5);
    expect(applyOp(9, 4, "-")).toBe(5);
    expect(applyOp(6, 4, "x")).toBe(24);
    expect(applyOp(8, 2, "/")).toBe(4);
    expect(Number.isNaN(applyOp(4, 0, "/"))).toBe(true);
  });

  it("formats whole numbers and rounds fractions", () => {
    expect(fmt(24)).toBe("24");
    expect(fmt(8 / 3)).toBe("2.67");
    expect(fmt(-0.0000001)).toBe("0");
  });

  it("accepts solvable sets and rejects impossible ones", () => {
    expect(solvable([3, 3, 8, 8])).toBe(true);
    expect(solvable([2, 3, 9, 3])).toBe(true);
    expect(solvable([1, 1, 1, 1])).toBe(false);
    expect(solvable([24])).toBe(true);
  });

  it("returns merge steps that replay to the target", () => {
    for (const numbers of [
      [3, 3, 8, 8],
      [2, 3, 9, 3],
      [13, 2, 7, 2],
    ]) {
      const steps = solveSteps(numbers, TARGET);
      expect(steps, String(numbers)).not.toBeNull();
      let tiles = [...numbers];
      for (const step of steps ?? []) {
        const a = tiles[step.a];
        const b = tiles[step.b];
        expect(a, String(numbers)).toBeDefined();
        expect(b, String(numbers)).toBeDefined();
        if (a === undefined || b === undefined) break;
        const rest = tiles.filter((_, index) => index !== step.a && index !== step.b);
        tiles = [...rest, applyOp(a, b, step.op)];
      }
      expect(tiles, String(numbers)).toHaveLength(1);
      expect(Math.abs((tiles[0] ?? 0) - TARGET), String(numbers)).toBeLessThan(EPS);
    }
  });

  it("writes a readable expression for solvable sets only", () => {
    expect(solveExpr([3, 3, 8, 8])).not.toBe("");
    expect(solveExpr([2, 3, 9, 3])).not.toBe("");
    expect(solveExpr([1, 1, 1, 1])).toBe("");
  });

  it("keeps the endless generator deterministic and solvable", () => {
    for (const level of [101, 102, 150, 400]) {
      const first = generateEndlessPuzzle(level);
      const second = generateEndlessPuzzle(level);
      expect(first).toEqual(second);
      expect(first).toHaveLength(4);
      expect(solvable(first, TARGET), String(level)).toBe(true);
    }
  });

  it("solves every handcrafted campaign level", () => {
    for (const level of target24Campaign.levels) {
      expect(solveSteps(level.data.numbers, TARGET), level.id).not.toBeNull();
    }
  });
});
