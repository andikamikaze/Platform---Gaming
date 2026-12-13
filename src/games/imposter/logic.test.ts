import { describe, expect, it } from "vitest";
import {
  addClue,
  classifyClue,
  clueOptions,
  clueProblem,
  createGame,
  fillBotClues,
  humanPlayer,
  humanWon,
  mulberry32,
  resolveEjection,
  seededShuffle,
  submitHumanGuess,
  suspicionScores,
  tallyVotes,
  type ImposterGame,
  type ImposterPlayer,
} from "./logic";
import { levelConfig } from "./levels";

function sampleGame(level = 1): ImposterGame {
  return createGame(levelConfig(level), level);
}

function seat(id: number): ImposterPlayer {
  return { id, name: `P${id}`, human: id === 0, imposter: false, alive: true };
}

describe("imposter rules", () => {
  it("builds the same table for the same seed", () => {
    const first = sampleGame(5);
    const second = sampleGame(5);
    expect(first.category).toBe(second.category);
    expect(first.word).toBe(second.word);
    expect(first.players.map((player) => player.name)).toEqual(
      second.players.map((player) => player.name),
    );
    expect(first.rng()).toBe(second.rng());
  });

  it("assigns the configured number of imposters", () => {
    for (const level of [1, 46, 100]) {
      const game = sampleGame(level);
      expect(game.players.filter((player) => player.imposter)).toHaveLength(game.imposterCount);
    }
  });

  it("makes the human the imposter when the level asks for it", () => {
    for (const level of [8, 17, 26]) {
      const game = sampleGame(level);
      expect(humanPlayer(game).imposter, `level ${level}`).toBe(true);
    }
  });

  it("gives every alive bot exactly one clue per fill", () => {
    const game = sampleGame(12);
    fillBotClues(game);
    const bots = game.players.filter((player) => !player.human && player.alive);
    expect(game.clues).toHaveLength(bots.length);
    for (const bot of bots) {
      expect(game.clues.filter((clue) => clue.playerId === bot.id)).toHaveLength(1);
    }
  });

  it("validates clue text", () => {
    const game = sampleGame(1);
    expect(clueProblem("", game)).toBe("Write a clue first.");
    expect(clueProblem("one two three four", game)).toBe("Keep it to 3 words or fewer.");
    expect(clueProblem(game.word, game)).toContain("secret word");
    expect(clueProblem("alpha beta", game)).toBe("");
    addClue(game, { playerId: 0, kind: "neutral", text: "alpha beta" });
    expect(clueProblem("Alpha Beta", game)).toContain("already used");
  });

  it("classifies clues as specific, generic or neutral", () => {
    const game = sampleGame(1);
    game.category = "Animals";
    game.word = "Lion";
    game.wordClues = ["mane and a roar"];
    game.usedTexts = [];
    expect(classifyClue("mane", game)).toBe("specific");
    expect(classifyClue("zoo", game)).toBe("generic");
    expect(classifyClue("banana", game)).toBe("neutral");
  });

  it("offers only unused clue suggestions", () => {
    const game = sampleGame(1);
    const options = clueOptions(game);
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) {
      expect(game.usedTexts).not.toContain(option.text);
      expect(option.text.length).toBeGreaterThan(0);
    }
  });

  it("counts votes and reports ties", () => {
    const players = [seat(0), seat(1), seat(2)];
    expect(tallyVotes({ 0: 1, 1: 1, 2: 2 }, players)).toMatchObject({ max: 2, tied: [1] });
    expect(tallyVotes({ 0: 1, 1: 2 }, players).tied.sort()).toEqual([1, 2]);
  });

  it("ends the match when an innocent is ejected", () => {
    const game = sampleGame(1);
    const innocent = game.players.find((player) => !player.human && !player.imposter);
    expect(innocent).toBeDefined();
    const result = resolveEjection(game, innocent?.id ?? 1);
    expect(result?.needsGuess).toBe(false);
    expect(game.outcome).toBe("imposters");
  });

  it("gives a caught human imposter one last guess", () => {
    const game = sampleGame(8);
    expect(humanPlayer(game).imposter).toBe(true);
    const result = resolveEjection(game, 0);
    expect(result?.needsGuess).toBe(true);
    expect(submitHumanGuess(game, game.word)).toBe(true);
    expect(game.outcome).toBe("imposters");
    expect(humanWon(game)).toBe(true);
  });

  it("keeps playing after a wrong last guess when another imposter remains", () => {
    const level = { ...levelConfig(46), mods: ["humanImposter" as const] };
    const game = createGame(level, 46);
    expect(game.imposterCount).toBe(2);
    resolveEjection(game, 0);
    expect(game.outcome).toBeNull();
    expect(submitHumanGuess(game, "definitely not the word")).toBe(false);
    expect(game.outcome).toBeNull();
    expect(game.round).toBe(2);
  });

  it("adds duplicate-clue suspicion", () => {
    const game = sampleGame(1);
    addClue(game, { playerId: 1, kind: "generic", text: "same clue" });
    addClue(game, { playerId: 1, kind: "generic", text: "same clue" });
    expect(suspicionScores(game)[1]).toBeCloseTo(5.5);
  });

  it("shuffles deterministically with the seeded RNG", () => {
    const items = [1, 2, 3, 4, 5, 6];
    expect(seededShuffle(items, mulberry32(42))).toEqual(seededShuffle(items, mulberry32(42)));
  });
});
