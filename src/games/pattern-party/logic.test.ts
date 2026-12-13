import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_LEVELS,
  LABELS,
  check,
  countPatternSolutions,
  expectedNext,
  generateEndlessLevel,
  isWellFormedPattern,
  makeRng,
  shuffle,
  tile,
  tileKey,
  type PatternKind,
  type PatternTile,
} from "./logic";

describe("pattern-party seeded RNG", () => {
  it("is deterministic per seed and stays in [0, 1)", () => {
    const a = makeRng(123);
    const b = makeRng(123);
    const c = makeRng(124);
    const first = [a(), a(), a()];
    const second = [b(), b(), b()];
    const other = [c(), c(), c()];
    expect(first).toEqual(second);
    expect(first).not.toEqual(other);
    for (const value of first) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("shuffles deterministically without mutating the input", () => {
    const input = ["a", "b", "c", "d", "e"];
    const one = shuffle(input, makeRng(7));
    const two = shuffle(input, makeRng(7));
    expect(one).toEqual(two);
    expect([...one].sort()).toEqual([...input].sort());
    expect(input).toEqual(["a", "b", "c", "d", "e"]);
  });
});

describe("pattern rules", () => {
  const [A, B, C, D] = [
    tile("circle", "red"),
    tile("square", "blue"),
    tile("triangle", "green"),
    tile("diamond", "yellow"),
  ] as const;

  const cases: ReadonlyArray<readonly [PatternKind, PatternTile[], PatternTile]> = [
    ["ab", [A, B, A, B], A],
    ["abColor", [A, B, A, B], A],
    ["abSync", [A, B, A, B], A],
    ["abc", [A, B, C, A], B],
    ["abcColor", [A, B, C, A], B],
    ["aab", [A, A, B, A], A],
    ["aabb", [A, A, B, B], A],
    ["abb", [A, B, B, A], B],
    ["wave", [A, B, C, B], A],
    ["abcd", [A, B, C, D], A],
  ];

  function expectNext(kind: PatternKind, shown: PatternTile[], expected: PatternTile): void {
    const next = expectedNext(kind, shown);
    expect(next).not.toBeNull();
    if (!next) throw new Error(`No next tile for ${kind}`);
    expect(tileKey(next)).toBe(tileKey(expected));
  }

  it.each(cases)("continues %s with the expected tile", (kind, shown, expected) => {
    expectNext(kind, shown, expected);
  });

  it("mixes shape and color cycles for the combined rules", () => {
    expectNext(
      "mix23",
      [tile("circle", "red"), tile("square", "blue"), tile("circle", "green"), tile("square", "red")],
      tile("circle", "blue"),
    );
    expectNext(
      "mix32",
      [tile("circle", "red"), tile("square", "blue"), tile("triangle", "red"), tile("circle", "blue")],
      tile("square", "red"),
    );
  });

  it("only accepts the answer index", () => {
    expect(check({ answerIdx: 1 }, 1)).toBe(true);
    expect(check({ answerIdx: 1 }, 0)).toBe(false);
    expect(check({ answerIdx: 1 }, 2)).toBe(false);
  });
});

describe("endless pattern generator", () => {
  it("is deterministic and well-formed from level 101", () => {
    for (const index of [101, 102, 110, 150, 200, 999]) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first).toEqual(second);
      expect(first.seq).toHaveLength(5);
      expect(first.options).toHaveLength(3);
      expect(isWellFormedPattern(first)).toBe(true);
      expect(countPatternSolutions(first)).toBe(1);
      expect(first.timer).toBeGreaterThanOrEqual(6);
      expect(first.label).toBe(LABELS[first.kind]);
    }
  });

  it("never generates below the campaign boundary", () => {
    const low = generateEndlessLevel(1);
    const atBoundary = generateEndlessLevel(CAMPAIGN_LEVELS + 1);
    expect(low).toEqual(atBoundary);
  });
});
