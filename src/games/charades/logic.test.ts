import { describe, expect, it } from "vitest";
import {
  ALL_WORDS,
  CATEGORY_IDS,
  buildRound,
  buildSession,
  createSeededRandom,
  generateEndlessConfig,
  levelLabel,
  normalizeAnswer,
  sessionReport,
  shuffleSeeded,
  solveFromClues,
  type CharadesConfig,
  type CharadesWord,
} from "./logic";

function word(answer: string): CharadesWord {
  const found = ALL_WORDS.find((entry) => entry.w === answer);
  if (!found) throw new Error(`missing word ${answer}`);
  return found;
}

const EASY_CONFIG: CharadesConfig = {
  name: "Test",
  categoryPool: ["animals"],
  difficulty: 1,
  timerSec: 90,
  targetCorrect: 3,
  passLimit: 3,
  bot: { clueQuality: 3, hintsPerWord: 3 },
};

describe("charades logic", () => {
  it("keeps the legacy word bank: 11 categories, 89 words", () => {
    expect(CATEGORY_IDS).toHaveLength(11);
    expect(ALL_WORDS).toHaveLength(89);
    expect(new Set(ALL_WORDS.map((entry) => entry.w)).size).toBe(89);
  });

  it("normalizes answers like the legacy input", () => {
    expect(normalizeAnswer("  Ice-Cream! ")).toBe("icecream");
    expect(normalizeAnswer(null)).toBe("");
  });

  it("creates the same seeded sequence for the same seed", () => {
    const first = createSeededRandom(123);
    const second = createSeededRandom(123);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
  });

  it("shuffles deterministically and preserves items", () => {
    const items = ["a", "b", "c", "d", "e"];
    const first = shuffleSeeded(items, 7);
    const second = shuffleSeeded(items, 7);
    expect(first).toEqual(second);
    expect([...first].sort()).toEqual(items);
  });

  it("builds a round whose clues point at the answer", () => {
    const round = buildRound(word("ELEPHANT"), EASY_CONFIG, 7);
    expect(round.clues).toHaveLength(3);
    expect(round.options).toHaveLength(4);
    expect(new Set(round.options.map((option) => option.w)).size).toBe(4);
    expect(round.options.map((option) => option.w)).toContain("ELEPHANT");
    expect(solveFromClues(round.clues, round.options)?.w).toBe("ELEPHANT");
  });

  it("builds the same session twice for the same level", () => {
    expect(buildSession(EASY_CONFIG, 1)).toEqual(buildSession(EASY_CONFIG, 1));
    expect(buildSession(EASY_CONFIG, 2)).not.toEqual(buildSession(EASY_CONFIG, 1));
  });

  it("caps endless targets below the reference solver score", () => {
    for (const index of [101, 150, 300, 9999]) {
      const config = generateEndlessConfig(index);
      const report = sessionReport(config, index);
      expect(config.endless, String(index)).toBe(true);
      expect(report.score, String(index)).toBeGreaterThan(config.targetCorrect);
    }
  });

  it("generates endless levels deterministically", () => {
    expect(generateEndlessConfig(101)).toEqual(generateEndlessConfig(101));
    expect(generateEndlessConfig(101)).not.toEqual(generateEndlessConfig(102));
  });

  it("labels campaign and endless levels like the legacy HUD", () => {
    expect(levelLabel(1)).toBe("1/100");
    expect(levelLabel(100)).toBe("100/100");
    expect(levelLabel(101)).toBe("Endless 1");
  });
});
