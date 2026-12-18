import { describe, expect, it, vi } from "vitest";
import { ShapeMergeSession } from "./session";

function resolveDrop(session: ShapeMergeSession, x: number): void {
  expect(session.dropAt(x)).toBe(true);
  for (let step = 0; step < 900 && session.resolving; step += 1) session.tick(1 / 60);
  expect(session.resolving).toBe(false);
}

describe("shape-merge session", () => {
  it("merges two dropped Circle pieces into a Triangle and scores the merge", () => {
    const session = new ShapeMergeSession();
    session.start(1);
    resolveDrop(session, 260);
    resolveDrop(session, 260);
    expect(session.pieces.some((piece) => piece.shape === 1)).toBe(true);
    expect(session.score).toBeGreaterThan(0);
    expect(session.bestShape).toBeGreaterThanOrEqual(1);
    expect(session.phase).toBe("won");
  });

  it("cycles the drop queue and honours the shape override cheat", () => {
    const session = new ShapeMergeSession();
    session.start(2);
    expect(session.currentShape).toBe(0);
    session.setOverride(4);
    expect(session.currentShape).toBe(4);
    expect(session.cheated).toBe(true);
    resolveDrop(session, 260);
    expect(session.override).toBeNull();
    expect(session.currentShape).toBe(0);
  });

  it("clears the arena and wins on demand through cheats", () => {
    const session = new ShapeMergeSession();
    session.start(5);
    resolveDrop(session, 260);
    session.clearArena();
    expect(session.pieces).toHaveLength(0);
    session.winNow();
    expect(session.phase).toBe("won");
    expect(session.cheated).toBe(true);
  });

  it("does not accept drops while a resolution is in flight", () => {
    const session = new ShapeMergeSession();
    session.start(1);
    expect(session.dropAt(260)).toBe(true);
    expect(session.dropAt(260)).toBe(false);
    for (let step = 0; step < 900 && session.resolving; step += 1) session.tick(1 / 60);
    expect(session.dropAt(260)).toBe(true);
  });

  it("moves from the last handcrafted level into the endless generator", () => {
    const session = new ShapeMergeSession();
    session.start(100);
    expect(session.endless).toBe(false);
    session.next();
    expect(session.levelIndex).toBe(101);
    expect(session.endless).toBe(true);
  });

  it("migrates progress from the legacy atom-merge storage key", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
      key: () => null,
      get length() {
        return store.size;
      },
    });
    store.set("gamespace.v2.atom-merge", JSON.stringify({ schema: 1, unlocked: 12, best: { "3": 120 } }));

    const session = new ShapeMergeSession();
    expect(session.levelIndex).toBe(12);
    session.start(3);
    expect(session.bestScore).toBe(120);
    expect(store.has("gamespace.v2.shape-merge")).toBe(true);
    vi.unstubAllGlobals();
  });

  it("wipes saved progress and starts over at level 1 on new game", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
      clear: () => store.clear(),
      key: () => null,
      get length() {
        return store.size;
      },
    });
    store.set("gamespace.v2.shape-merge", JSON.stringify({ schema: 1, unlocked: 9, best: { "2": 50 } }));
    store.set("gamespace.v2.atom-merge", JSON.stringify({ schema: 1, unlocked: 4, best: {} }));

    const session = new ShapeMergeSession();
    expect(session.levelIndex).toBe(9);
    expect(session.bestScore).toBe(0);
    session.start(2);
    expect(session.bestScore).toBe(50);
    session.winNow();

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.score).toBe(0);
    expect(session.bestShape).toBe(-1);
    expect(session.phase).toBe("playing");
    expect(session.cheated).toBe(false);
    expect(store.has("gamespace.v2.atom-merge")).toBe(false);

    const stored = JSON.parse(store.get("gamespace.v2.shape-merge") ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
    vi.unstubAllGlobals();
  });
});
