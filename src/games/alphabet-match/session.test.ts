// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { letterForWord, wordFor } from "./logic";
import { AlphabetMatchSession } from "./session";

describe("alphabet-match session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("selects a letter and matches its picture", () => {
    const session = new AlphabetMatchSession();
    expect(session.levelIndex).toBe(1);
    const letter = session.letters[0];
    if (!letter) return;
    expect(session.pickLetter(letter)).toEqual({ kind: "selected", letter });
    expect(session.pickPicture(wordFor(letter)).kind).toBe("match");
    expect(session.score).toBe(1);
    expect(session.isMatched(wordFor(letter))).toBe(true);
    expect(session.selected).toBeNull();
  });

  it("deselects the same letter and counts a wrong picture as a miss", () => {
    const session = new AlphabetMatchSession();
    const letter = session.letters[0];
    if (!letter) return;
    expect(session.pickLetter(letter).kind).toBe("selected");
    expect(session.pickLetter(letter).kind).toBe("deselected");

    session.pickLetter(letter);
    const wrong = session.order.find((word) => letterForWord(word) !== letter);
    if (wrong) expect(session.pickPicture(wrong).kind).toBe("miss");
    expect(session.misses).toBe(1);
    expect(session.selected).toBeNull();
  });

  it("advances when the last pair is matched", () => {
    const session = new AlphabetMatchSession();
    const first = session.letters[0];
    if (!first) return;
    session.pickLetter(first);
    expect(session.pickPicture(wordFor(first)).kind).toBe("match");

    const second = session.letters.find((letter) => !session.isMatched(wordFor(letter)));
    if (!second) return;
    session.pickLetter(second);
    const outcome = session.pickPicture(wordFor(second));
    expect(outcome.kind).toBe("advanced");
    if (outcome.kind === "advanced") expect(outcome.cleared).toBe(1);
    expect(session.levelIndex).toBe(2);
    expect(session.matchedCount).toBe(0);
    expect(session.score).toBe(2);
  });

  it("clears a level with the cheat and keeps the score", () => {
    const session = new AlphabetMatchSession();
    const outcome = session.cheatClear();
    expect(outcome.kind).toBe("advanced");
    expect(session.score).toBe(2);
    expect(session.levelIndex).toBe(2);
  });

  it("matches one pair with the cheat", () => {
    const session = new AlphabetMatchSession();
    const outcome = session.cheatPair();
    expect(outcome.kind).toBe("match");
    expect(session.score).toBe(1);
    expect(session.matchedCount).toBe(1);
  });

  it("toggles the reveal cheat", () => {
    const session = new AlphabetMatchSession();
    expect(session.reveal).toBe(false);
    expect(session.toggleReveal()).toBe(true);
    expect(session.reveal).toBe(true);
    expect(session.toggleReveal()).toBe(false);
  });

  it("hints the selected letter first, then the first unmatched pair", () => {
    const session = new AlphabetMatchSession();
    const letter = session.letters[0];
    if (!letter) return;
    session.pickLetter(letter);
    expect(session.hintTarget()).toEqual({ letter, word: wordFor(letter) });
    expect(session.clearSelection()).toBe(true);
    expect(session.clearSelection()).toBe(false);
    expect(session.hintTarget()).toEqual({ letter, word: wordFor(letter) });
  });

  it("restarts the current level without losing the run", () => {
    const session = new AlphabetMatchSession();
    session.cheatClear();
    expect(session.levelIndex).toBe(2);
    session.restart();
    expect(session.levelIndex).toBe(2);
    expect(session.score).toBe(2);
    expect(session.matchedCount).toBe(0);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.alphabet-match",
      JSON.stringify({ schema: 1, bestLevel: 7, bestScore: 90, seenHelp: true }),
    );
    const session = new AlphabetMatchSession();
    expect(session.levelIndex).toBe(7);
    session.cheatClear();
    expect(session.score).toBeGreaterThan(0);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.score).toBe(0);
    expect(session.misses).toBe(0);
    expect(session.matchedCount).toBe(0);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.alphabet-match") ?? "{}") as {
      bestLevel?: number;
      bestScore?: number;
    };
    expect(stored.bestLevel).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
