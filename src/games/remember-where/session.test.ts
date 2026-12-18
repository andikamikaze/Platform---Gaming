import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PREDEFINED_LEVELS } from "./logic";
import { RememberSession } from "./session";

const STORAGE_KEY = "gamespace.v2.remember-where";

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

function saveProgress(level: number): void {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ schema: 1, best: 500, bestLevel: level, unlocked: level }),
  );
}

function expectResumedAt(level: number): void {
  saveProgress(level);
  let clock = 0;
  const session = new RememberSession({}, () => clock);

  expect(session.levelIndex).toBe(level);
  expect(session.levelCap).toBe(
    level > PREDEFINED_LEVELS ? `${level}/\u221e` : `${level}/${PREDEFINED_LEVELS}`,
  );

  session.startRun("solo");
  expect(session.levelIndex).toBe(level);
  clock += session.memMs;
  session.tick();
  expect(session.phase).toBe("pick");
  for (const object of session.round?.objects ?? []) {
    expect(session.place(object.id, object.cell)).toBe(true);
  }
  expect(session.phase).toBe("clear");
  clock += 1200;
  session.tick();

  expect(session.levelIndex).toBe(level + 1);
  expect(session.levelIndex).not.toBe(2);
}

describe("remember-where resume", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", memoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("resumes a save at level 100 with the HUD at 100/100", () => {
    expectResumedAt(100);
  });

  it("resumes a save at level 101 with the endless HUD label", () => {
    expectResumedAt(101);
  });

  it("starts a run at level 1 without a save and advances to level 2", () => {
    let clock = 0;
    const session = new RememberSession({}, () => clock);
    expect(session.levelIndex).toBe(1);
    expect(session.levelCap).toBe(`1/${PREDEFINED_LEVELS}`);

    session.startRun("solo");
    clock += session.memMs;
    session.tick();
    for (const object of session.round?.objects ?? []) session.place(object.id, object.cell);
    clock += 1200;
    session.tick();
    expect(session.levelIndex).toBe(2);
  });

  it("clamps an out-of-range saved level into the campaign range", () => {
    saveProgress(-7);
    const session = new RememberSession({}, () => 0);
    expect(session.levelIndex).toBe(1);
  });

  it("returns to the lobby on reset without losing the saved level", () => {
    saveProgress(100);
    const session = new RememberSession({}, () => 0);
    session.startRun("solo");
    session.resetToLobby();
    expect(session.phase).toBe("lobby");
    expect(session.lives).toBe(3);
    expect(session.levelIndex).toBe(100);
  });

  it("wipes saved progress and starts over at level 1 on new game", () => {
    saveProgress(100);
    let clock = 0;
    const session = new RememberSession({}, () => clock);
    expect(session.levelIndex).toBe(100);
    expect(session.best).toBe(500);
    session.startRun("solo");
    session.setCheat("god");
    expect(session.cheats.god).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.best).toBe(0);
    expect(session.lives).toBe(3);
    expect(session.scores).toEqual([0, 0]);
    expect(session.cheats.god).toBe(false);
    expect(session.phase).toBe("memorize");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      best?: number;
      bestLevel?: number;
    };
    expect(stored.best).toBe(0);
    expect(stored.bestLevel).toBe(1);
  });
});
