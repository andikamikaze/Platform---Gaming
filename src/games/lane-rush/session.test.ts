// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CAMPAIGN_LEVELS } from "./levels";
import { LaneRushSession } from "./session";

const STORAGE_KEY = "gamespace.v2.lane-rush";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key) {
      return data.get(key) ?? null;
    },
    key(index) {
      return [...data.keys()][index] ?? null;
    },
    removeItem(key) {
      data.delete(key);
    },
    setItem(key, value) {
      data.set(key, value);
    },
  };
}

/** Stubs localStorage with a valid save at `unlocked` and opens a session. */
function resumeAt(unlocked: number): LaneRushSession {
  const storage = memoryStorage();
  storage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      schema: 1,
      unlocked,
      bestTimes: { [String(unlocked)]: 12.5 },
      bestOverall: 11.1,
    }),
  );
  vi.stubGlobal("localStorage", storage);
  return new LaneRushSession();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("lane-rush resume", () => {
  it.each([100, 101])("resumes at the saved level %i instead of level 1", (unlocked) => {
    const session = resumeAt(unlocked);

    expect(session.levelIndex).toBe(unlocked);
    expect(session.level.id).toBe(unlocked);
    expect(session.hudLevelText()).toBe(
      unlocked > CAMPAIGN_LEVELS
        ? `E${unlocked - CAMPAIGN_LEVELS}`
        : `${unlocked}/${CAMPAIGN_LEVELS}`,
    );
    expect(session.levelLabel()).toBe(
      unlocked > CAMPAIGN_LEVELS
        ? `Endless ${unlocked}`
        : `Level ${unlocked}/${CAMPAIGN_LEVELS}`,
    );
    expect(session.endless).toBe(unlocked > CAMPAIGN_LEVELS);
    expect(session.bestForLevel()).toBe(12.5);
    expect(session.bestOverall).toBe(11.1);
  });

  it.each([100, 101])("advances past resumed level %i instead of back to level 2", (unlocked) => {
    const session = resumeAt(unlocked);

    session.next();

    expect(session.levelIndex).toBe(unlocked + 1);
    expect(session.level.id).toBe(unlocked + 1);
  });

  it.each([100, 101])("restarts the resumed level %i, not level 1", (unlocked) => {
    const session = resumeAt(unlocked);

    session.restart();

    expect(session.levelIndex).toBe(unlocked);
    expect(session.level.id).toBe(unlocked);
  });
});

describe("lane-rush new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 12,
        bestTimes: { "7": 9.9 },
        bestOverall: 9.1,
      }),
    );
    const session = new LaneRushSession();
    expect(session.levelIndex).toBe(12);
    expect(session.unlocked).toBe(12);
    expect(session.bestOverall).toBe(9.1);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestOverall).toBeNull();
    expect(session.bestForLevel(7)).toBeNull();

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as { unlocked?: number };
    expect(stored.unlocked).toBe(1);
  });
});
