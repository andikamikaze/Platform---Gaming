import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRIES } from "./logic";
import { EmojiGuessSession, type LoseResult, type WinResult } from "./session";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

function type(session: EmojiGuessSession, value: string): void {
  for (const char of value) session.typeChar(char);
}

describe("emoji-guess session", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts on level 1 with full tries and hints", () => {
    const session = new EmojiGuessSession();
    expect(session.levelIndex).toBe(1);
    expect(session.tries).toBe(TRIES);
    expect(session.hints).toBe(2);
    expect(session.typed).toBe("");
    expect(session.phase).toBe("play");
  });

  it("clears a card on the right guess and records progress", () => {
    const wins: WinResult[] = [];
    const session = new EmojiGuessSession({ onWin: (result) => wins.push(result) });
    type(session, session.level.word);
    expect(session.guess()).toBe("correct");
    expect(session.over).toBe(true);
    expect([...session.revealed].sort()).toEqual([...new Set(session.level.word)].sort());
    expect(wins).toHaveLength(1);
    expect(session.cleared).toBe(1);
    expect(new EmojiGuessSession().levelIndex).toBe(2);
  });

  it("fails after the last wrong guess and reveals the answer", () => {
    const loses: LoseResult[] = [];
    const session = new EmojiGuessSession({ onLose: (result) => loses.push(result) });
    for (let attempt = 0; attempt < TRIES; attempt += 1) {
      type(session, "zzzz");
      session.guess();
    }
    expect(session.over).toBe(true);
    expect(session.overKind).toBe("failed");
    expect(session.tries).toBe(0);
    expect(loses[0]?.answer).toBe(session.level.word);
  });

  it("spends hints and never reveals a letter twice", () => {
    const session = new EmojiGuessSession();
    expect(session.hint()).toBe(true);
    expect(session.hints).toBe(1);
    expect(session.hint()).toBe(true);
    expect(session.hints).toBe(0);
    expect(session.revealed).toHaveLength(2);
    expect(new Set(session.revealed).size).toBe(2);
    expect(session.hint()).toBe(false);
  });

  it("marks cheat runs and skips saved progress", () => {
    const wins: WinResult[] = [];
    const session = new EmojiGuessSession({ onWin: (result) => wins.push(result) });
    expect(session.cheat("solve")).toBe(true);
    expect(session.cheated).toBe(true);
    expect(wins[0]?.cheated).toBe(true);
    expect(session.cleared).toBe(0);
    expect(new EmojiGuessSession().levelIndex).toBe(1);
  });

  it("restarts the same level with a clean card", () => {
    const session = new EmojiGuessSession();
    type(session, "abc");
    session.hint();
    session.restart();
    expect(session.levelIndex).toBe(1);
    expect(session.typed).toBe("");
    expect(session.tries).toBe(TRIES);
    expect(session.hints).toBe(2);
    expect(session.revealed).toEqual([]);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const session = new EmojiGuessSession();
    type(session, session.level.word);
    expect(session.guess()).toBe("correct");
    expect(session.cleared).toBe(1);
    expect(new EmojiGuessSession().levelIndex).toBe(2);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.cleared).toBe(0);
    expect(session.tries).toBe(TRIES);
    expect(session.hints).toBe(2);
    expect(session.phase).toBe("play");

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.emoji-guess") ?? "{}") as {
      highestCleared?: number;
    };
    expect(stored.highestCleared).toBe(0);
    expect(new EmojiGuessSession().levelIndex).toBe(1);
  });
});
