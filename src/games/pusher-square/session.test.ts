import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CAMPAIGN_LEVELS } from "./levels";
import { PusherSession, levelLabel } from "./session";

const STORAGE_KEY = "gamespace.v2.pusher-square";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size;
    },
  };
}

function saveAt(unlocked: number, best: Record<string, { moves: number; stars: number }> = {}): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ schema: 1, unlocked, best }));
}

describe("pusher-square session resume", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resumes the saved campaign level for the HUD, best stars and next()", () => {
    saveAt(CAMPAIGN_LEVELS, { [String(CAMPAIGN_LEVELS)]: { moves: 12, stars: 3 } });
    const session = new PusherSession();

    expect(session.levelIndex).toBe(CAMPAIGN_LEVELS);
    expect(levelLabel(session.levelIndex)).toBe(`${CAMPAIGN_LEVELS}/${CAMPAIGN_LEVELS}`);
    expect(session.best).toEqual({ moves: 12, stars: 3 });
    expect(session.stars).toBe(3);

    session.next();
    expect(session.levelIndex).toBe(CAMPAIGN_LEVELS + 1);
    expect(levelLabel(session.levelIndex)).toBe(`${CAMPAIGN_LEVELS + 1}/∞`);

    session.restart();
    expect(session.levelIndex).toBe(CAMPAIGN_LEVELS + 1);
  });

  it("resumes endless progress and advances past it", () => {
    saveAt(CAMPAIGN_LEVELS + 1);
    const session = new PusherSession();

    expect(session.levelIndex).toBe(CAMPAIGN_LEVELS + 1);
    expect(levelLabel(session.levelIndex)).toBe(`${CAMPAIGN_LEVELS + 1}/∞`);

    session.next();
    expect(session.levelIndex).toBe(CAMPAIGN_LEVELS + 2);
    expect(levelLabel(session.levelIndex)).toBe(`${CAMPAIGN_LEVELS + 2}/∞`);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    saveAt(CAMPAIGN_LEVELS, { [String(CAMPAIGN_LEVELS)]: { moves: 12, stars: 3 } });
    const session = new PusherSession();
    expect(session.levelIndex).toBe(CAMPAIGN_LEVELS);
    expect(session.stars).toBe(3);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBeNull();
    expect(session.moves).toBe(0);
    expect(session.won).toBe(false);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });
});
