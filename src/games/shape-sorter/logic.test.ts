import { describe, expect, it } from "vitest";
import {
  BOT_ACCURACY,
  BOT_ACCURACY_DIZZY,
  HEARTS,
  SHAPES,
  TARGET,
  botChoice,
  createMatch,
  createSeededRandom,
  makeColorPuzzle,
  makeCountPuzzle,
  makeOddPuzzle,
  makePatternPuzzle,
  makeShapePuzzle,
  makeWordPuzzle,
  matchingBins,
  oddShape,
  patternNext,
  resolvePick,
  shuffleWith,
  validatePuzzle,
} from "./logic";

describe("shape sorter puzzles", () => {
  it("matches the item against exactly one bin of every kind", () => {
    const puzzles = [
      makeShapePuzzle("triangle", "GREEN"),
      makeColorPuzzle(11, "circle", "RED"),
      makeWordPuzzle("star", "BLUE"),
      makeCountPuzzle(4, "square", "RED"),
      makePatternPuzzle(["circle", "triangle", "square", "circle", "triangle"], "square"),
      makeOddPuzzle(["circle", "circle", "circle", "square"], "square", "RED"),
    ];
    for (const puzzle of puzzles) {
      expect(matchingBins(puzzle), puzzle.kind).toEqual([puzzle.answer]);
      expect(validatePuzzle(puzzle), puzzle.kind).toEqual([]);
    }
  });

  it("keeps the legacy shape order and answer indexes", () => {
    expect(SHAPES).toEqual(["circle", "square", "triangle", "star"]);
    expect(makeShapePuzzle("triangle", "GREEN").answer).toBe(2);
    expect(makeWordPuzzle("star", "RED").answer).toBe(3);
  });

  it("always includes the answer color in color bins", () => {
    for (let id = 1; id <= 100; id += 1) {
      const puzzle = makeColorPuzzle(id, "circle", "PURPLE");
      expect(puzzle.bins, String(id)).toHaveLength(4);
      expect(matchingBins(puzzle), String(id)).toEqual([puzzle.answer]);
    }
  });

  it("derives the next pattern shape and the odd cell", () => {
    expect(patternNext(["circle", "square", "circle", "square", "circle"])).toBe("square");
    expect(patternNext(["triangle", "circle", "square", "triangle", "circle"])).toBe("square");
    expect(patternNext(["star", "star", "star", "star", "star"])).toBe("star");
    expect(patternNext([])).toBeNull();
    expect(oddShape(["star", "circle", "star", "star"])).toBe("circle");
    expect(oddShape(["circle", "circle"])).toBeNull();
  });

  it("flags a puzzle whose answer points at the wrong bin", () => {
    const broken = { ...makeShapePuzzle("circle", "RED"), answer: 1 };
    expect(validatePuzzle(broken).length).toBeGreaterThan(0);
  });
});

describe("shape sorter match", () => {
  it("scores a correct pick and passes the turn", () => {
    const match = createMatch(0);
    const outcome = resolvePick(match, 0, 2, 2);
    expect(outcome.accepted).toBe(true);
    expect(outcome.ok).toBe(true);
    expect(match.scores[0]).toBe(1);
    expect(match.hits[0]).toBe(1);
    expect(match.turn).toBe(1);
  });

  it("costs a heart on a wrong pick and rejects out-of-turn picks", () => {
    const match = createMatch(0);
    expect(resolvePick(match, 1, 0, 1).accepted).toBe(false);
    const outcome = resolvePick(match, 0, 0, 1);
    expect(outcome.ok).toBe(false);
    expect(match.hearts[0]).toBe(HEARTS - 1);
    expect(match.turn).toBe(1);
  });

  it("lets the heart shield absorb a wrong pick", () => {
    const match = createMatch(0);
    const outcome = resolvePick(match, 0, 0, 1, true);
    expect(outcome.shielded).toBe(true);
    expect(match.hearts[0]).toBe(HEARTS);
    expect(match.turn).toBe(1);
  });

  it("ends the match when a seat reaches the target", () => {
    const match = createMatch(0);
    for (let round = 0; round < TARGET; round += 1) {
      match.turn = 0;
      resolvePick(match, 0, 1, 1);
    }
    expect(match.phase).toBe("over");
    expect(match.winner).toBe(0);
    expect(match.reason).toBe("target");
  });

  it("ends the match when a seat runs out of hearts", () => {
    const match = createMatch(0);
    for (let round = 0; round < HEARTS; round += 1) {
      match.turn = 0;
      resolvePick(match, 0, 0, 1);
    }
    expect(match.phase).toBe("over");
    expect(match.winner).toBe(1);
    expect(match.reason).toBe("hearts");
  });

  it("gives the bot the answer at its configured accuracy", () => {
    expect(botChoice(3, BOT_ACCURACY, () => 0)).toBe(3);
    expect(botChoice(3, 0, () => 0.5)).not.toBe(3);
    expect(botChoice(3, BOT_ACCURACY_DIZZY, () => 0.5)).not.toBe(3);
  });
});

describe("shape sorter randomness", () => {
  it("replays the legacy mulberry32 sequence deterministically", () => {
    const first = createSeededRandom(42);
    const second = createSeededRandom(42);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("shuffles deterministically per seed", () => {
    const first = shuffleWith(SHAPES, createSeededRandom(7));
    const second = shuffleWith(SHAPES, createSeededRandom(7));
    expect(first).toEqual(second);
    expect([...first].sort()).toEqual([...SHAPES].sort());
  });
});
