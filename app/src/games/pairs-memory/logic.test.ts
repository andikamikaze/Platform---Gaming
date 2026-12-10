import { describe, expect, it } from "vitest";
import {
  type MemoryRound,
  SHAPES,
  closeMiss,
  createSeededRandom,
  deckIsComplete,
  findHintPair,
  findMatchPair,
  flipCard,
  isLose,
  isWin,
  levelPairs,
  makeDeck,
  newRound,
  shapeAt,
} from "./logic";

function round(deck: number[]): MemoryRound {
  return { deck, open: [], matched: [], moves: 0, time: 0 };
}

describe("pairs memory rules", () => {
  it("builds a deterministic deck with every shape twice", () => {
    const first = makeDeck(9, createSeededRandom(601));
    const second = makeDeck(9, createSeededRandom(601));
    expect(first).toEqual(second);
    expect(first).toHaveLength(18);
    expect(deckIsComplete(first)).toBe(true);
  });

  it("derives pairs from the grid and shuffles per level seed", () => {
    expect(levelPairs(4, 4)).toBe(8);
    const a = newRound(4, 4, 601);
    const b = newRound(4, 4, 601);
    const c = newRound(4, 4, 701);
    expect(a.deck).toEqual(b.deck);
    expect(a.deck).not.toEqual(c.deck);
    expect(deckIsComplete(a.deck)).toBe(true);
  });

  it("keeps a match open and counts one move per pair", () => {
    const first = flipCard(round([0, 1, 0, 1]), 0);
    expect(first.event.type).toBe("flip");
    expect(first.round.moves).toBe(0);

    const second = flipCard(first.round, 2);
    expect(second.event.type).toBe("match");
    expect(second.round.matched).toEqual([0, 2]);
    expect(second.round.open).toEqual([]);
    expect(second.round.moves).toBe(1);
  });

  it("keeps a miss open until it is closed", () => {
    const first = flipCard(round([0, 1, 0, 1]), 0);
    const miss = flipCard(first.round, 1);
    expect(miss.event.type).toBe("miss");
    expect(miss.round.open).toEqual([0, 1]);
    expect(miss.round.moves).toBe(1);
    expect(closeMiss(miss.round).open).toEqual([]);
  });

  it("rejects repeated cards and a third flip while a pair is open", () => {
    const first = flipCard(round([0, 1, 0, 1]), 0);
    expect(flipCard(first.round, 0).event.type).toBe("already");
    const miss = flipCard(first.round, 1);
    expect(flipCard(miss.round, 2).event.type).toBe("locked");
    expect(flipCard(miss.round, 99).event.type).toBe("locked");
  });

  it("wins when every pair is matched and loses on a budget", () => {
    let state = round([0, 0]);
    state = flipCard(state, 0).round;
    const win = flipCard(state, 1);
    expect(win.event.type).toBe("win");
    expect(isWin(win.round)).toBe(true);
    expect(isLose(win.round, 1, 10)).toBe(false);

    const miss = flipCard(flipCard(round([0, 1]), 0).round, 1).round;
    expect(isLose(miss, 1, 10)).toBe(true);
    expect(isLose(miss, 5, 10)).toBe(false);
    const timed: MemoryRound = { ...miss, time: 10 };
    expect(isLose(timed, 5, 10)).toBe(true);
  });

  it("finds a match pair and hints the partner of an open card", () => {
    expect(findMatchPair(round([0, 1, 0, 1]))).toEqual([0, 2]);
    expect(findMatchPair(round([0, 0, 1, 1]))).toEqual([0, 1]);
    expect(findHintPair(round([0, 1, 0, 1]))).toEqual([0, 2]);
    const opened = flipCard(round([0, 1, 0, 1]), 1).round;
    expect(findHintPair(opened)).toEqual([1, 3]);
  });

  it("cycles the 18 legacy shapes", () => {
    expect(SHAPES).toHaveLength(18);
    expect(shapeAt(0).id).toBe("sun");
    expect(shapeAt(18).id).toBe("sun");
    expect(shapeAt(17).id).toBe("flame");
    expect(shapeAt(-1).id).toBe("flame");
  });
});
