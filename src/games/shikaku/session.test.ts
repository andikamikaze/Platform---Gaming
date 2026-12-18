import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { levelConfig } from "./levels";
import { ShikakuSession, levelLabel } from "./session";

function useStorage(): Map<string, string> {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  });
  return store;
}

describe("shikaku session", () => {
  let clock = 0;
  const now = (): number => clock;

  beforeEach(() => {
    clock = 0;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("places legal boxes, rejects illegal ones and supports undo/remove/clear", () => {
    useStorage();
    const session = new ShikakuSession({}, now);
    const first = levelConfig(1).solution[0];
    expect(first).toBeDefined();
    if (!first) return;

    expect(session.place(first)).toBe(true);
    expect(session.placed).toHaveLength(1);
    expect(session.moves).toBe(1);

    expect(session.place(first)).toBe(false);
    expect(session.placed).toHaveLength(1);

    expect(session.place({ x: -1, y: 0, w: 1, h: 1 })).toBe(false);

    expect(session.undo()).toBe(true);
    expect(session.placed).toHaveLength(0);
    expect(session.moves).toBe(0);

    expect(session.place(first)).toBe(true);
    const cell = { r: first.y, c: first.x };
    expect(session.removeAt(cell)).toBe(true);
    expect(session.placed).toHaveLength(0);

    expect(session.place(first)).toBe(true);
    expect(session.clear()).toBe(true);
    expect(session.placed).toHaveLength(0);
    expect(session.moves).toBe(0);
  });

  it("finishes level 1, saves the best score and unlocks level 2", () => {
    useStorage();
    const wins: number[] = [];
    const session = new ShikakuSession({ onWin: (result) => wins.push(result.level) }, now);
    for (const rect of levelConfig(1).solution) expect(session.place(rect)).toBe(true);

    expect(session.over).toBe(true);
    expect(session.won).toBe(true);
    expect(session.cheated).toBe(false);
    expect(session.best).not.toBeNull();
    expect(session.best?.score).toBeGreaterThan(0);
    expect(wins).toEqual([1]);

    const next = new ShikakuSession({}, now);
    expect(next.levelIndex).toBe(2);
    expect(levelLabel(2)).toBe("2/100");
    expect(levelLabel(101)).toBe("101+");
  });

  it("counts hints against the score without ending the level", () => {
    useStorage();
    const session = new ShikakuSession({}, now);
    const before = session.score;
    const hint = session.hint();
    expect(hint).not.toBeNull();
    expect(session.hintsUsed).toBe(1);
    expect(session.score).toBeLessThan(before);
    expect(session.over).toBe(false);
  });

  it("cheats finish the board without saving progress", () => {
    useStorage();
    const session = new ShikakuSession({}, now);
    expect(session.stepCheat()).not.toBeNull();
    expect(session.cheated).toBe(true);
    expect(session.placed).toHaveLength(1);

    session.solveCheat();
    expect(session.over).toBe(true);
    expect(session.cheated).toBe(true);
    expect(session.best).toBeNull();

    const next = new ShikakuSession({}, now);
    expect(next.levelIndex).toBe(1);
  });

  it("freezes the clock while paused and skips levels on demand", () => {
    useStorage();
    const session = new ShikakuSession({}, now);
    session.pause(true);
    clock = 5_000;
    session.tick();
    expect(session.timeSec).toBe(0);
    session.pause(false);
    clock = 8_000;
    session.tick();
    expect(session.timeSec).toBe(3);

    session.skip();
    expect(session.levelIndex).toBe(2);
    expect(session.placed).toHaveLength(0);
  });

  it("can be driven from the stored solution without hints", () => {
    useStorage();
    const level = levelConfig(3);
    const session = new ShikakuSession({}, now);
    session.load(3);
    for (const rect of levelConfig(3).solution) expect(session.place(rect)).toBe(true);
    expect(session.over).toBe(true);
    expect(session.levelIndex).toBe(3);
    expect(level.clues.length).toBeGreaterThan(0);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const store = useStorage();
    const session = new ShikakuSession({}, now);
    for (const rect of levelConfig(1).solution) expect(session.place(rect)).toBe(true);
    expect(session.over).toBe(true);
    session.next();
    expect(session.levelIndex).toBe(2);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.over).toBe(false);
    expect(session.won).toBe(false);
    expect(session.placed).toHaveLength(0);
    expect(session.moves).toBe(0);
    expect(session.hintsUsed).toBe(0);
    expect(session.best).toBeNull();

    const stored = JSON.parse(store.get("gamespace.v2.shikaku") ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });
});
