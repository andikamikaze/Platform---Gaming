// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { levelConfig } from "./levels";
import { BlockFillSession, type WinResult } from "./session";

const STORAGE_KEY = "gamespace.v2.block-fill";

describe("block-fill session", () => {
  it("does not emit HUD events from its constructor", () => {
    let hud = 0;
    new BlockFillSession({ onHud: () => (hud += 1) }, () => 0);
    expect(hud).toBe(0);
  });

  it("completes a level by following the stored solution", () => {
    const wins: WinResult[] = [];
    let hud = 0;
    const session = new BlockFillSession(
      { onWin: (result) => wins.push(result), onHud: () => (hud += 1) },
      () => 0,
    );
    const level = levelConfig(1);
    for (const cell of level.solution) expect(session.extend(cell)).toBe(true);
    expect(session.phase).toBe("won");
    expect(session.path).toEqual(level.solution);
    expect(wins).toHaveLength(1);
    expect(wins[0]?.level).toBe(1);
    expect(hud).toBeGreaterThan(0);
  });

  it("supports undo, rewind and hint", () => {
    const session = new BlockFillSession({}, () => 0);
    const level = levelConfig(1);
    const [first, second, third] = level.solution;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(third).toBeDefined();
    session.extend(first as number);
    session.extend(second as number);
    expect(session.path).toHaveLength(2);
    expect(session.hint()).toBe(third);
    expect(session.undo()).toBe(true);
    expect(session.path).toEqual([first]);
    session.extend(second as number);
    session.extend(third as number);
    expect(session.rewind(0)).toBe(true);
    expect(session.path).toEqual([first]);
  });

  it("auto-finish marks the run as cheated and skips the best score", () => {
    const wins: WinResult[] = [];
    const session = new BlockFillSession({ onWin: (result) => wins.push(result) }, () => 0);
    expect(session.solve()).toBe(true);
    expect(session.phase).toBe("won");
    expect(wins[0]?.cheated).toBe(true);
    expect(wins[0]?.best).toBe(false);
  });

  it("rejects illegal moves", () => {
    const session = new BlockFillSession({}, () => 0);
    expect(session.extend(1)).toBe(false); // must start on START
    expect(session.path).toHaveLength(0);
  });
});

describe("block-fill new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 9, best: { "3": { score: 120, timeSec: 30 } } }),
    );
    const session = new BlockFillSession({}, () => 0);
    expect(session.levelIndex).toBe(9);
    expect(session.best).toBeNull();

    expect(session.solve()).toBe(true);
    expect(session.path.length).toBeGreaterThan(0);
    expect(session.phase).toBe("won");

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.phase).toBe("playing");
    expect(session.path).toEqual([]);
    expect(session.timeSec).toBe(0);
    expect(session.best).toBeNull();

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      best?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toEqual({});
  });
});
