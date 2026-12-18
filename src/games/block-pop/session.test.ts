import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { levelConfig } from "./levels";
import { BlockPopSession, levelLabel } from "./session";

const STORAGE_KEY = "gamespace.v2.block-pop";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length(): number {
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
  } as Storage;
}

function saveAt(unlocked: number, stars: Record<string, number> = {}): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ schema: 1, unlocked, bestScore: 4321, stars, seenHelp: true }),
  );
}

describe("block-pop session", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resumes at the saved level instead of level 1", () => {
    saveAt(100, { "100": 2 });
    const session = new BlockPopSession();
    expect(session.levelIndex).toBe(100);
    expect(session.level).toEqual(levelConfig(100));
    expect(levelLabel(session.levelIndex)).toBe("100/100");
    expect(session.levelStars).toBe(2);
    expect(session.bestScore).toBe(4321);
  });

  it("continues from a resumed campaign level into endless, not level 2", () => {
    saveAt(100);
    const session = new BlockPopSession();
    session.next();
    expect(session.levelIndex).toBe(101);
    expect(levelLabel(session.levelIndex)).toBe("101+");
    expect(session.level.endless).toBe(true);
  });

  it("resumes an endless save at 101 and advances to 102", () => {
    saveAt(101);
    const session = new BlockPopSession();
    expect(session.levelIndex).toBe(101);
    expect(levelLabel(session.levelIndex)).toBe("101+");
    session.next();
    expect(session.levelIndex).toBe(102);
  });

  it("keeps the resumed index on restart and explicit loads", () => {
    saveAt(101);
    const session = new BlockPopSession();
    session.restart();
    expect(session.levelIndex).toBe(101);
    session.load(5);
    expect(session.levelIndex).toBe(5);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    saveAt(12, { "12": 3 });
    const session = new BlockPopSession();
    expect(session.levelIndex).toBe(12);
    expect(session.levelStars).toBe(3);
    expect(session.seenHelp).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.levelStars).toBe(0);
    expect(session.seenHelp).toBe(false);
    expect(session.over).toBe(false);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      stars?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.stars).toEqual({});
  });
});
