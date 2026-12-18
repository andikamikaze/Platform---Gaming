// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BlockPaintSession, type WinResult } from "./session";

const STORAGE_KEY = "gamespace.v2.block-paint";

describe("block-paint session", () => {
  beforeEach(() => localStorage.clear());

  it("never emits HUD or win events from the constructor", () => {
    const onWin = vi.fn();
    const onHud = vi.fn();
    new BlockPaintSession({ onWin, onHud });
    expect(onWin).not.toHaveBeenCalled();
    expect(onHud).not.toHaveBeenCalled();
  });

  it("clears level 1 by following the solver route and saves progress", () => {
    const results: WinResult[] = [];
    const session = new BlockPaintSession({ onWin: (result) => results.push(result) });
    const route = session.route();
    expect(route).not.toBeNull();
    for (const step of route ?? []) session.move(step.dir);

    expect(session.phase).toBe("won");
    expect(session.paintedTotal).toBe(session.level.free);
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.best).toBe(true);

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      best?: Record<string, { moves: number }>;
    };
    expect(saved.unlocked).toBe(2);
    expect(saved.best?.["1"]?.moves).toBe(route?.length);
  });

  it("unlocks the next level but saves no best after a paint-all cheat", () => {
    const results: WinResult[] = [];
    const session = new BlockPaintSession({ onWin: (result) => results.push(result) });
    session.paintAll();

    expect(session.phase).toBe("won");
    expect(results[0]?.cheated).toBe(true);
    expect(results[0]?.best).toBe(false);
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      best?: Record<string, unknown>;
    };
    expect(saved.unlocked).toBe(2);
    expect(saved.best?.["1"]).toBeUndefined();
  });

  it("restarts and advances levels without losing progress", () => {
    const session = new BlockPaintSession();
    session.paintAll();
    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.phase).toBe("playing");
    expect(session.moves).toBe(0);
    session.move("down");
    session.restart();
    expect(session.moves).toBe(0);
    expect(session.paintedTotal).toBe(1);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 6, best: { "6": { moves: 10, score: 80 } } }),
    );
    const session = new BlockPaintSession();
    expect(session.levelIndex).toBe(6);
    expect(session.best).not.toBeNull();

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.phase).toBe("playing");
    expect(session.moves).toBe(0);
    expect(session.paintedTotal).toBe(1);
    expect(session.best).toBeNull();

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });
});
