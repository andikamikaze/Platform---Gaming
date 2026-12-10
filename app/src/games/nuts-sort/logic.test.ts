import { describe, expect, it } from "vitest";
import {
  CAP,
  applyMove,
  applySolution,
  endlessColors,
  hasLegalMove,
  isDoneBolt,
  isSolved,
  legalMoves,
  makeStart,
  mulberry32,
  solve,
  starsFor,
  stateKey,
  type NutLevelSpec,
} from "./logic";

const SPEC: NutLevelSpec = {
  id: 1,
  name: "Test Bolt",
  colors: 4,
  nutsPerColor: 4,
  bolts: 6,
  emptyBolts: 2,
  moveLimit: 40,
  timeLimitSec: 0,
  seed: 123456789,
  par: 12,
};

describe("nuts sort rules", () => {
  it("moves only the top nut and leaves the board untouched", () => {
    const bolts = [
      [0, 1],
      [2],
      [],
    ];
    expect(applyMove(bolts, 0, 1)).toEqual([[0], [2, 1], []]);
    expect(applyMove(bolts, 0, 2)).toEqual([[0], [2], [1]]);
    expect(bolts).toEqual([
      [0, 1],
      [2],
      [],
    ]);
  });

  it("lists legal moves and detects dead ends", () => {
    expect(legalMoves([[0], []])).toEqual([[0, 1]]);
    expect(hasLegalMove([[0], []])).toBe(true);
    const dead = [
      [0, 1, 0, 1],
      [1, 0, 1, 0],
    ];
    expect(hasLegalMove(dead)).toBe(false);
  });

  it("recognizes finished bolts and solved boards", () => {
    expect(isDoneBolt([])).toBe(false);
    expect(isDoneBolt([0, 0, 0, 0])).toBe(true);
    expect(isDoneBolt([0, 0])).toBe(false);
    expect(isDoneBolt([0, 0, 0, 1])).toBe(false);
    expect(isSolved([[0, 0, 0, 0], [1, 1, 1, 1], []])).toBe(true);
    expect(isSolved([[0, 0, 0, 1], [1, 1, 1, 0], []])).toBe(false);
    expect(isSolved([[0, 0], [1, 1, 1, 1]])).toBe(false);
  });

  it("canonicalizes bolt order in state keys", () => {
    expect(stateKey([[0], [1]])).toBe(stateKey([[1], [0]]));
    expect(stateKey([[0], [1]])).not.toBe(stateKey([[0, 1], []]));
  });

  it("solves a board and the returned path reaches the goal", () => {
    const start = [
      [0, 0, 1, 1],
      [1, 1, 0, 0],
      [2, 2, 2, 2],
      [],
      [],
    ];
    const path = solve(start);
    expect(path).not.toBeNull();
    expect(isSolved(applySolution(start, path ?? []))).toBe(true);
  });

  it("returns no path for a dead end and an empty path when solved", () => {
    expect(solve([[0, 1, 0, 1], [1, 0, 1, 0]])).toBeNull();
    expect(solve([[0, 0, 0, 0], []])).toEqual([]);
  });

  it("generates deterministic starting layouts with the right nut counts", () => {
    const first = makeStart(SPEC);
    const second = makeStart(SPEC);
    expect(first).toEqual(second);
    expect(first.length).toBe(SPEC.bolts);
    expect(first.filter((bolt) => bolt.length === 0)).toHaveLength(SPEC.emptyBolts);
    expect(isSolved(first)).toBe(false);
    expect(first.some((bolt) => isDoneBolt(bolt))).toBe(false);

    const counts = new Map<number, number>();
    for (const bolt of first) {
      expect(bolt.length).toBeLessThanOrEqual(CAP);
      for (const value of bolt) counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    for (let color = 0; color < SPEC.colors; color += 1) expect(counts.get(color)).toBe(SPEC.nutsPerColor);
  });

  it("is reproducible from the seeded RNG", () => {
    const first = mulberry32(42);
    const second = mulberry32(42);
    const values = [first(), first(), first()];
    expect(values).toEqual([second(), second(), second()]);
    expect(values.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(mulberry32(43)()).not.toBe(mulberry32(42)());
  });

  it("scores stars against par and the move limit", () => {
    expect(starsFor(12, 10, 20)).toBe(3);
    expect(starsFor(13, 10, 20)).toBe(2);
    expect(starsFor(16, 10, 20)).toBe(1);
    expect(starsFor(21, 10, 20)).toBe(0);
  });

  it("grows endless colors up to the palette size", () => {
    expect(endlessColors(101)).toBe(6);
    expect(endlessColors(107)).toBe(7);
    expect(endlessColors(1000)).toBe(16);
  });
});
