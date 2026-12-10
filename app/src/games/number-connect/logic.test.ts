import { describe, expect, it } from "vitest";
import {
  SIZE,
  applyMerge,
  findSolution,
  generateBoard,
  hasAnyMove,
  isSolvable,
  listPairs,
  makeRng,
  maxOf,
  pathValid,
  replayWitness,
  seedForLevel,
  spawnVal,
  targetForLevel,
} from "./logic";
import { numberConnectCampaign } from "./levels";

describe("number-connect rules", () => {
  const grid = [
    [2, 2, 4],
    [4, 2, 4],
    [2, 2, 2],
  ];

  it("accepts orthogonal equal chains and rejects diagonals", () => {
    expect(pathValid(grid, [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 1, c: 1 }])).toBe(true);
    expect(pathValid(grid, [{ r: 0, c: 0 }, { r: 1, c: 1 }])).toBe(false);
    expect(pathValid(grid, [{ r: 0, c: 0 }, { r: 0, c: 2 }])).toBe(false);
    expect(pathValid(grid, [{ r: 0, c: 0 }])).toBe(false);
  });

  it("rejects repeated cells and unequal neighbours", () => {
    expect(pathValid(grid, [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 0, c: 0 }])).toBe(false);
    expect(pathValid(grid, [{ r: 0, c: 0 }, { r: 1, c: 0 }])).toBe(false);
  });

  it("doubles only the last tile of the chain, exactly once", () => {
    const result = applyMerge(grid, [{ r: 0, c: 0 }, { r: 0, c: 1 }, { r: 1, c: 1 }]);
    expect(result.at).toEqual({ r: 1, c: 1 });
    expect(result.gained).toBe(4);
    expect(result.grid[0]?.[0]).toBe(2);
    expect(result.grid[0]?.[1]).toBe(2);
    expect(result.grid[1]?.[1]).toBe(4);
  });

  it("leaves the board untouched for an invalid chain", () => {
    const result = applyMerge(grid, [{ r: 0, c: 0 }, { r: 2, c: 0 }]);
    expect(result.at).toBeNull();
    expect(result.gained).toBe(0);
    expect(result.grid).toEqual(grid);
  });

  it("detects remaining moves and lists both pair directions", () => {
    expect(hasAnyMove(grid)).toBe(true);
    const pairs = listPairs(grid);
    expect(pairs.length).toBeGreaterThan(0);
    expect(pairs.some((pair) => pair.a.r === 0 && pair.a.c === 0 && pair.b.c === 1)).toBe(true);
    expect(pairs.some((pair) => pair.a.r === 0 && pair.a.c === 1 && pair.b.c === 0)).toBe(true);

    const frozen = [
      [2, 4],
      [8, 16],
    ];
    expect(hasAnyMove(frozen)).toBe(false);
    expect(listPairs(frozen)).toHaveLength(0);
  });

  it("keeps the legacy target ladder", () => {
    expect(targetForLevel(100)).toBe(64);
    expect(targetForLevel(101)).toBe(512);
    expect(targetForLevel(150)).toBe(512);
    expect(targetForLevel(151)).toBe(1024);
    expect(targetForLevel(220)).toBe(1024);
    expect(targetForLevel(221)).toBe(2048);
  });

  it("keeps the legacy spawn distribution and seeded rng", () => {
    const low = makeRng(1);
    const high = makeRng(1);
    expect(spawnVal(64, low)).toBe(spawnVal(64, high));
    expect(makeRng(7)()).toBe(makeRng(7)());
    expect(makeRng(7)()).not.toBe(makeRng(8)());
  });

  it("finds and replays a solution for the legacy level 1", () => {
    const level = numberConnectCampaign.levels[0];
    expect(level).toBeDefined();
    if (!level) return;
    const solution = findSolution(level.data.grid, level.data.target, makeRng(1));
    expect(solution).not.toBeNull();
    expect(replayWitness(level.data.grid, level.data.target, solution ?? [])).toBe(true);
  });

  it("generates deterministic, solvable endless levels", () => {
    const first = numberConnectCampaign.generate(101);
    const second = numberConnectCampaign.generate(101);
    expect(first).toEqual(second);
    expect(first.index).toBe(101);
    expect(first.data.target).toBe(512);
    expect(replayWitness(first.data.grid, first.data.target, first.data.witness)).toBe(true);
    expect(isSolvable(first.data.grid, first.data.target, seedForLevel(101))).toBe(true);

    const generated = generateBoard(200, targetForLevel(200), makeRng(seedForLevel(200)));
    expect(generated.grid).toHaveLength(SIZE);
    expect(replayWitness(generated.grid, targetForLevel(200), generated.solution ?? [])).toBe(true);
    expect(maxOf(generated.grid)).toBeLessThan(targetForLevel(200));
  });

  it("solves every handcrafted campaign level", () => {
    for (const level of numberConnectCampaign.levels) {
      expect(
        isSolvable(level.data.grid, level.data.target, 1, { rollouts: 60, cap: 500 }),
        level.id,
      ).toBe(true);
    }
  }, 120_000);
});
