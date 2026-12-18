import { afterEach, describe, expect, it, vi } from "vitest";
import { RailwaySession } from "./session";

const KEY = "gamespace.v2.railway-empire-tycoon";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  const storage = {
    get length(): number {
      return data.size;
    },
    clear: (): void => {
      data.clear();
    },
    getItem: (key: string): string | null => data.get(key) ?? null,
    key: (index: number): string | null => Array.from(data.keys())[index] ?? null,
    removeItem: (key: string): void => {
      data.delete(key);
    },
    setItem: (key: string, value: string): void => {
      data.set(key, value);
    },
  };
  return storage as unknown as Storage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("railway-empire-tycoon session", () => {
  it("starts fresh and ignores the legacy campaign keys", () => {
    const storage = memoryStorage();
    storage.setItem("railwayEmpireCampaignV1", JSON.stringify({ schema: 1, unlocked: 42 }));
    vi.stubGlobal("localStorage", storage);
    const session = new RailwaySession();
    expect(session.levelIndex).toBe(1);
    expect(session.level.id).toBe(1);
  });

  it("resumes from the v2 progress namespace", () => {
    const storage = memoryStorage();
    storage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 7, bestLevel: 6, bestMoney: 1200, bestByLevel: { "6": 1200 } }),
    );
    vi.stubGlobal("localStorage", storage);
    const session = new RailwaySession();
    expect(session.levelIndex).toBe(7);
    expect(session.bestMoney).toBe(1200);
    expect(session.level.id).toBe(7);
  });

  it("marks cheats and never unlocks progress with them", () => {
    vi.stubGlobal("localStorage", memoryStorage());
    const session = new RailwaySession();
    const before = session.board.budget;
    session.cheatMoney();
    expect(session.board.budget).toBe(before + 500);
    expect(session.cheated).toBe(true);
    session.cheatWin();
    expect(session.board.status).toBe("won");
    expect(session.unlocked).toBe(1);
  });

  it("ignores an invalid build and keeps the board untouched", () => {
    vi.stubGlobal("localStorage", memoryStorage());
    const session = new RailwaySession();
    const budget = session.board.budget;
    expect(session.build(6, 6)).toBe("invalid");
    expect(session.board.budget).toBe(budget);
    expect(session.board.tracks).toBe(0);
  });

  it("wipes progress and returns to level 1 on a new game", () => {
    const storage = memoryStorage();
    storage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 7, bestLevel: 6, bestMoney: 1200, bestByLevel: { "6": 1200 } }),
    );
    vi.stubGlobal("localStorage", storage);
    const session = new RailwaySession();
    expect(session.levelIndex).toBe(7);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.level.id).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestMoney).toBe(0);

    const stored = JSON.parse(storage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestMoney?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
    expect(stored.bestMoney).toBe(0);
    expect(stored.bestByLevel).toEqual({});
  });
});
