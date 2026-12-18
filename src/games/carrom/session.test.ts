import { afterEach, describe, expect, it, vi } from "vitest";
import { createSeededRandom } from "./logic";
import { CarromSession, freshProgress, loadProgress, type CarromRoundResult } from "./session";

function memoryStorage(): Storage {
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
  } as Storage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("carrom session", () => {
  it("saves progress and best score when a level is won", () => {
    const storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    const results: CarromRoundResult[] = [];
    const session = new CarromSession({ onEnd: (result) => results.push(result) }, createSeededRandom(5));

    expect(session.levelIndex).toBe(1);
    expect(session.pocketWhiteCheat()).toBe(true);
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.campaignComplete).toBe(false);
    expect(session.unlocked).toBe(2);
    expect(session.bestScore).toBe(100);

    const saved = JSON.parse(storage.getItem("gamespace.v2.carrom") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(saved.unlocked).toBe(2);
    expect(saved.bestScore).toBe(100);
  });

  it("loads versioned progress and starts at the unlocked level", () => {
    const storage = memoryStorage();
    storage.setItem(
      "gamespace.v2.carrom",
      JSON.stringify({ schema: 1, unlocked: 41, bestScore: 700, seenHelp: true }),
    );
    vi.stubGlobal("localStorage", storage);
    const session = new CarromSession({}, createSeededRandom(1));
    expect(session.levelIndex).toBe(41);
    expect(session.level.mode).toBe("duel");
    expect(session.bestScore).toBe(700);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const storage = memoryStorage();
    storage.setItem(
      "gamespace.v2.carrom",
      JSON.stringify({ schema: 1, unlocked: 12, bestScore: 800, seenHelp: true }),
    );
    vi.stubGlobal("localStorage", storage);
    const session = new CarromSession({}, createSeededRandom(1));
    expect(session.levelIndex).toBe(12);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.ended).toBe(false);

    const saved = JSON.parse(storage.getItem("gamespace.v2.carrom") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(saved.unlocked).toBe(1);
    expect(saved.bestScore).toBe(0);
  });

  it("ignores legacy carrom keys", () => {
    const storage = memoryStorage();
    storage.setItem("carromCampaign_v2", JSON.stringify({ schema: 2, unlocked: 90, bestScore: 9999 }));
    storage.setItem("carromBest", "9999");
    vi.stubGlobal("localStorage", storage);
    const session = new CarromSession({}, createSeededRandom(1));
    expect(session.levelIndex).toBe(1);
    expect(session.bestScore).toBe(0);
  });

  it("skips the AI turn as a cheat", () => {
    const storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    const session = new CarromSession({}, createSeededRandom(2));
    session.start(41);
    session.state.turn = "b";
    session.state.phase = "aim";
    expect(session.needsAi()).toBe(true);
    expect(session.skipAiTurn()).toBe(true);
    expect(session.state.turn).toBe("w");
  });

  it("falls back to fresh progress without storage", () => {
    expect(freshProgress()).toEqual({ schema: 1, unlocked: 1, bestScore: 0, seenHelp: false });
    vi.stubGlobal("localStorage", undefined);
    expect(loadProgress()).toEqual(freshProgress());
  });
});
