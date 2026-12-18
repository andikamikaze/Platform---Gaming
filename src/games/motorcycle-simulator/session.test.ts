import { afterEach, describe, expect, it, vi } from "vitest";
import { MotorcycleSession } from "./session";

const STORAGE_KEY = "gamespace.v2.motorcycle-simulator";

/** Installs a localStorage stub holding one saved campaign. */
function withSavedProgress(unlocked: number, bestScore = 1234): void {
  const store = new Map<string, string>();
  store.set(
    STORAGE_KEY,
    JSON.stringify({ schema: 1, unlocked, bestLevel: unlocked, bestScore }),
  );
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("motorcycle-simulator session resume", () => {
  it("starts a fresh campaign at level 1", () => {
    vi.stubGlobal("localStorage", undefined);
    const session = new MotorcycleSession();
    expect(session.levelIndex).toBe(1);
    expect(session.levelLabel()).toBe("1/100");
    expect(session.endless).toBe(false);
  });

  it("resumes the level index and HUD label at the saved level 100", () => {
    withSavedProgress(100, 4321);
    const session = new MotorcycleSession();
    expect(session.levelIndex).toBe(100);
    expect(session.level.id).toBe(100);
    expect(session.level.name).toBe("The Long Road");
    expect(session.levelLabel()).toBe("100/100");
    expect(session.endless).toBe(false);
    expect(session.bestScore).toBe(4321);
  });

  it("resumes into endless at level 101", () => {
    withSavedProgress(101);
    const session = new MotorcycleSession();
    expect(session.levelIndex).toBe(101);
    expect(session.level.id).toBe(101);
    expect(session.level.endless).toBe(true);
    expect(session.levelLabel()).toBe("E1");
    expect(session.endless).toBe(true);
  });

  it("continues from the resumed level, not from level 1", () => {
    withSavedProgress(100);
    const session = new MotorcycleSession();
    session.next();
    expect(session.levelIndex).toBe(101);
    expect(session.endless).toBe(true);
    expect(session.level.endless).toBe(true);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    withSavedProgress(12, 900);
    const session = new MotorcycleSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(900);
    session.toggleCheat("auto");

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.run.score).toBe(0);
    expect(session.cheats.auto).toBe(false);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
