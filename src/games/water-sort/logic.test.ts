import { describe, expect, it } from "vitest";
import {
  applyPour,
  bottleDone,
  colorsForLevel,
  hasLegalMove,
  isSolved,
  legalMoves,
  makeDeal,
  pourAmount,
  solve,
  stateKey,
  topRun,
} from "./logic";

describe("water sort rules", () => {
  it("measures the top color run", () => {
    expect(topRun([])).toBe(0);
    expect(topRun([0, 1, 1])).toBe(2);
    expect(topRun([2, 2, 2, 2])).toBe(4);
  });

  it("only pours matching colors into bottles with room", () => {
    const bottles = [[0, 0, 1], [1], [2, 2], []];
    expect(pourAmount(bottles, 0, 1)).toBe(1); // 1 onto 1
    expect(pourAmount(bottles, 0, 2)).toBe(0); // 1 onto 2
    expect(pourAmount(bottles, 0, 3)).toBe(1); // only the top run moves
    expect(pourAmount(bottles, 1, 3)).toBe(1);
    expect(pourAmount(bottles, 2, 3)).toBe(2);
    expect(pourAmount(bottles, 2, 2)).toBe(0); // same bottle
    expect(pourAmount([[0], [0, 0, 0, 0]], 0, 1)).toBe(0); // destination full
  });

  it("applies pours immutably", () => {
    const bottles = [[0, 1], [1, 1]];
    const next = applyPour(bottles, 0, 1, 1);
    expect(next).toEqual([[0], [1, 1, 1]]);
    expect(bottles).toEqual([[0, 1], [1, 1]]);
  });

  it("recognizes finished bottles and solved boards", () => {
    expect(bottleDone([])).toBe(true);
    expect(bottleDone([0, 0, 0, 0])).toBe(true);
    expect(bottleDone([0, 0])).toBe(false);
    expect(bottleDone([0, 0, 0, 1])).toBe(false);
    expect(isSolved([[0, 0, 0, 0], [1, 1, 1, 1], []])).toBe(true);
    expect(isSolved([[0, 0, 0, 1], [1, 1, 1, 0], []])).toBe(false);
  });

  it("lists legal moves and detects dead ends", () => {
    expect(hasLegalMove([[0], []])).toBe(true);
    expect(hasLegalMove([[0], [1]])).toBe(false);
    expect(legalMoves([[0], []])).toEqual([{ s: 0, d: 1, n: 1 }]);
  });

  it("solves a board and rejects a dead end", () => {
    expect(solve([[0, 0, 1, 1], [1, 1, 0, 0], [2, 2, 2, 2], [], []])).not.toBeNull();
    expect(solve([[0, 1, 0, 1], [1, 0, 1, 0]])).toBeNull();
  });

  it("plays the returned solution to a solved board", () => {
    const start = [[0, 0, 1, 1], [1, 1, 0, 0], [2, 2, 2, 2], [], []];
    const path = solve(start);
    expect(path).not.toBeNull();
    let board = start.map((bottle) => bottle.slice());
    for (const move of path ?? []) board = applyPour(board, move.s, move.d, move.n);
    expect(isSolved(board)).toBe(true);
  });

  it("canonicalizes bottle order in state keys", () => {
    expect(stateKey([[0], [1]])).toBe(stateKey([[1], [0]]));
    expect(stateKey([[0], [1]])).not.toBe(stateKey([[0, 1], []]));
  });

  it("generates deterministic, solvable deals", () => {
    const first = makeDeal(120, 12345);
    const second = makeDeal(120, 12345);
    expect(first).toEqual(second);
    expect(first.colors).toBe(colorsForLevel(120));
    expect(solve(first.bottles)).not.toBeNull();
  });

  it("caps colors at seven", () => {
    expect(colorsForLevel(1)).toBe(3);
    expect(colorsForLevel(5)).toBe(5);
    expect(colorsForLevel(1000)).toBe(7);
  });
});
