import { describe, expect, it } from "vitest";
import {
  LIVES,
  MAX_CLUES,
  applyGuess,
  caseProblems,
  correctOptionIndex,
  countCorrectOptions,
  createSeededRandom,
  markAnswer,
  prepareRound,
  restoreLife,
  revealAllClues,
  revealNextClue,
  shuffle,
  solveRound,
  unlock,
  type GuessWhoCase,
} from "./logic";
import { CAMPAIGN_LEVELS, generateEndlessLevel, levelConfig } from "./levels";

const sample: GuessWhoCase = {
  answer: "Cat",
  clues: ["I am a pet.", "I say meow.", "I have whiskers."],
  options: ["Dog", "Cat", "Rabbit", "Duck"],
};

describe("guess-who rules", () => {
  it("prepares a deterministic round with a fair option order", () => {
    const first = prepareRound(7, sample);
    const second = prepareRound(7, sample);
    expect(first).toEqual(second);
    expect(first.options.slice().sort()).toEqual(sample.options.slice().sort());
    expect(first.lives).toBe(LIVES);
    expect(first.clueCount).toBe(1);
    expect(first.phase).toBe("playing");
    expect(first.locked).toBe(false);
  });

  it("keeps the answer among four unique options", () => {
    expect(caseProblems(sample)).toEqual([]);
    expect(countCorrectOptions(sample)).toBe(1);
    const round = prepareRound(1, sample);
    expect(round.options).toHaveLength(4);
    expect(new Set(round.options).size).toBe(4);
    expect(correctOptionIndex(round)).toBeGreaterThanOrEqual(0);
  });

  it("flags broken cases", () => {
    expect(caseProblems({ answer: "Cat", clues: ["only one"], options: ["Cat", "Cat"] }).length).toBeGreaterThan(0);
    expect(countCorrectOptions({ answer: "Cat", clues: [], options: ["Cat", "Cat"] })).toBe(2);
  });

  it("reveals clues up to the legacy maximum", () => {
    let round = prepareRound(1, sample);
    round = revealNextClue(round);
    round = revealNextClue(round);
    expect(round.clueCount).toBe(MAX_CLUES);
    expect(revealNextClue(round)).toBe(round);
    expect(revealAllClues(round).clueCount).toBe(MAX_CLUES);
  });

  it("costs a life and unlocks a clue on a wrong guess", () => {
    const round = prepareRound(1, sample);
    const wrong = (correctOptionIndex(round) + 1) % 4;
    const result = applyGuess(round, wrong);
    expect(result.outcome.kind).toBe("wrong");
    expect(result.state.lives).toBe(LIVES - 1);
    expect(result.state.clueCount).toBe(2);
    expect(result.state.locked).toBe(true);
    expect(result.state.feedbackTone).toBe("bad");
    expect(applyGuess(result.state, wrong).outcome.kind).toBe("locked");
    expect(unlock(result.state).locked).toBe(false);
  });

  it("wins on the right answer and ends after the last life", () => {
    const round = prepareRound(1, sample);
    const win = applyGuess(round, correctOptionIndex(round));
    expect(win.outcome.kind).toBe("correct");
    expect(win.state.phase).toBe("won");
    expect(win.state.feedbackTone).toBe("good");

    let state = round;
    let last = applyGuess(state, (correctOptionIndex(state) + 1) % 4);
    state = unlock(last.state);
    last = applyGuess(state, (correctOptionIndex(state) + 2) % 4);
    state = unlock(last.state);
    last = applyGuess(state, (correctOptionIndex(state) + 3) % 4);
    expect(last.outcome.kind).toBe("lost");
    expect(last.state.lives).toBe(0);
    expect(last.state.phase).toBe("lost");
  });

  it("solves a case through the cheats", () => {
    const round = prepareRound(3, sample);
    const marked = markAnswer(round);
    expect(marked.markedIndex).toBe(correctOptionIndex(round));
    const solved = solveRound(round);
    expect(solved.outcome.kind).toBe("correct");
    expect(solved.state.phase).toBe("won");
    expect(restoreLife(marked).lives).toBe(LIVES + 1);
  });

  it("keeps the seeded RNG reproducible", () => {
    const first = shuffle([1, 2, 3, 4, 5], createSeededRandom(42));
    const second = shuffle([1, 2, 3, 4, 5], createSeededRandom(42));
    expect(first).toEqual(second);
    expect(first.slice().sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("guess-who endless cases", () => {
  it("is deterministic and valid from 101", () => {
    for (const index of [101, 250, 999]) {
      const first = generateEndlessLevel(index);
      const second = generateEndlessLevel(index);
      expect(first).toEqual(second);
      expect(caseProblems(first), String(index)).toEqual([]);
      expect(countCorrectOptions(first)).toBe(1);
    }
  });

  it("keeps the legacy campaign boundary", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(levelConfig(100).answer).toBe("Tarsier");
    expect(levelConfig(101)).toEqual(generateEndlessLevel(101));
  });
});
