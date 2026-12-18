import { describe, expect, it } from "vitest";
import { PROGRESS_KEY, WordGuessSession } from "./session";

class MemoryStorage {
  private data = new Map<string, string>();

  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe("word-guess session new game", () => {
  it("wipes saved progress and returns to level 1", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        schema: 2,
        unlocked: 9,
        bestScore: 120,
        bestLevel: 9,
        solved: { "1": true, "8": true },
        seenHelp: true,
      }),
    );
    const session = new WordGuessSession({ storage, random: () => 0 });
    session.start();
    expect(session.state?.levelNum).toBe(9);
    expect(session.bestScore).toBe(120);
    expect(session.clearedCount()).toBe(2);

    session.newGame();
    expect(session.state?.levelNum).toBe(1);
    expect(session.state?.score).toBe(0);
    expect(session.state?.phase).toBe("playing");
    expect(session.state?.guessed).toEqual([]);
    expect(session.state?.wrongs).toEqual([]);
    expect(session.progress.unlocked).toBe(1);
    expect(session.progress.bestScore).toBe(0);
    expect(session.progress.bestLevel).toBe(1);
    expect(session.progress.solved).toEqual({});
    expect(session.clearedCount()).toBe(0);

    const stored = JSON.parse(storage.getItem(PROGRESS_KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      solved?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.solved).toEqual({});
  });
});
