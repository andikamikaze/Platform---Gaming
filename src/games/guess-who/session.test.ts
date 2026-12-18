// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { LIVES } from "./logic";
import { GuessWhoSession } from "./session";

const STORAGE_KEY = "gamespace.v2.guess-who";

beforeEach(() => {
  localStorage.clear();
});

describe("guess-who session", () => {
  it("starts a fresh campaign at level 1", () => {
    const session = new GuessWhoSession();
    expect(session.levelIndex).toBe(1);
    expect(session.round.lives).toBe(LIVES);
    expect(session.round.clueCount).toBe(1);
    expect(session.bestLabel).toBe("\u2014");
  });

  it("never emits HUD events from its constructor", () => {
    let calls = 0;
    new GuessWhoSession({ onHud: () => (calls += 1) });
    expect(calls).toBe(0);
  });

  it("saves the cleared level and advances the resume point", () => {
    const session = new GuessWhoSession();
    const correct = session.round.options.indexOf(session.round.answer);
    expect(session.guess(correct).kind).toBe("correct");

    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
      highestCleared: number;
      currentLevel: number;
    };
    expect(raw.highestCleared).toBe(1);
    expect(raw.currentLevel).toBe(2);
    expect(session.bestLabel).toBe("1/100");

    session.next();
    expect(session.levelIndex).toBe(2);
  });

  it("costs a life and reveals a clue on a wrong pick", () => {
    const session = new GuessWhoSession();
    const correct = session.round.options.indexOf(session.round.answer);
    expect(session.guess((correct + 1) % 4).kind).toBe("wrong");
    expect(session.round.lives).toBe(LIVES - 1);
    expect(session.round.clueCount).toBe(2);
    expect(session.round.locked).toBe(true);
    session.unlock();
    expect(session.round.locked).toBe(false);
  });

  it("keeps the endless best score past the campaign", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, highestCleared: 100, currentLevel: 101, endlessBest: 100 }),
    );
    const session = new GuessWhoSession();
    expect(session.levelIndex).toBe(101);
    const correct = session.round.options.indexOf(session.round.answer);
    expect(session.guess(correct).kind).toBe("correct");
    expect(session.endlessBest).toBe(101);
    expect(session.bestLabel).toBe("E101");
  });

  it("resets progress written with another schema", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schema: 0, currentLevel: 55 }));
    const session = new GuessWhoSession();
    expect(session.levelIndex).toBe(1);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, highestCleared: 12, currentLevel: 13, endlessBest: 100 }),
    );
    const session = new GuessWhoSession();
    expect(session.levelIndex).toBe(13);
    expect(session.highestCleared).toBe(12);
    const correct = session.round.options.indexOf(session.round.answer);
    expect(session.guess(correct).kind).toBe("correct");
    expect(session.highestCleared).toBe(13);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.highestCleared).toBe(0);
    expect(session.endlessBest).toBe(100);
    expect(session.bestLabel).toBe("\u2014");
    expect(session.round.lives).toBe(LIVES);

    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      highestCleared?: number;
      currentLevel?: number;
    };
    expect(raw.highestCleared).toBe(0);
    expect(raw.currentLevel).toBe(1);
  });
});
