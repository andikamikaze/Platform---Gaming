import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PaperIoSession } from "./session";

let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() {
      return store.size;
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function claim(session: PaperIoSession, cells: number): void {
  const g = session.game;
  if (!g) throw new Error("no game");
  for (let c = 0; c < cells; c += 1) g.grid[c] = 0;
}

describe("paper-io session", () => {
  it("starts at level 1 with the legacy HUD values", () => {
    const session = new PaperIoSession();
    expect(session.levelIndex).toBe(1);
    expect(session.targetArea).toBe(6);
    expect(session.timeLeft).toBe(120);
    expect(session.phase).toBe("playing");
    expect(session.landShare).toBeGreaterThan(0);
  });

  it("keeps only the level's bots alive", () => {
    const session = new PaperIoSession();
    const g = session.game;
    expect(g).not.toBeNull();
    const alive = g?.players.filter((p) => p.alive) ?? [];
    expect(alive).toHaveLength(2);
    expect(g?.players[2]?.hidden).toBe(true);
    expect(g?.players[3]?.hidden).toBe(true);
  });

  it("unlocks the next level on a win and saves progress", () => {
    const session = new PaperIoSession();
    session.targetArea = 5;
    claim(session, 100);
    session.update(0.016);
    expect(session.phase).toBe("over");
    expect(session.lastResult?.won).toBe(true);
    expect(session.unlocked).toBe(2);
    expect(session.bestScore).toBeGreaterThan(0);
    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("playing");
  });

  it("does not save cheated wins", () => {
    const session = new PaperIoSession();
    session.toggleCheat("slow");
    session.targetArea = 5;
    claim(session, 100);
    session.update(0.016);
    expect(session.lastResult?.won).toBe(true);
    expect(session.lastResult?.cheated).toBe(true);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
  });

  it("applies the cheat actions to the arena", () => {
    const session = new PaperIoSession();
    const g = session.game;
    if (!g) throw new Error("no game");
    g.t = 40;
    session.cheatAction("time");
    expect(g.t).toBe(10);
    const before = session.landShare;
    session.cheatAction("land");
    expect(session.landShare).toBeGreaterThan(before);
    session.cheatAction("clear");
    expect(g.players.slice(1).every((p) => !p.alive)).toBe(true);
    expect(session.phase).toBe("over");
  });

  it("never navigates past the unlocked level", () => {
    const session = new PaperIoSession();
    session.previous();
    expect(session.levelIndex).toBe(1);
    session.next();
    expect(session.levelIndex).toBe(1);
  });

  it("produces a hint path", () => {
    const session = new PaperIoSession();
    expect(Array.isArray(session.hint())).toBe(true);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    const session = new PaperIoSession();
    session.targetArea = 5;
    claim(session, 100);
    session.update(0.016);
    expect(session.unlocked).toBe(2);
    session.next();
    expect(session.levelIndex).toBe(2);
    session.toggleCheat("slow");

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.cheatState.slow).toBe(false);
    expect(session.phase).toBe("playing");

    const stored = JSON.parse(store.get("gamespace.v2.paper-io") ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
      current?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
    expect(stored.current).toBe(1);
  });
});
