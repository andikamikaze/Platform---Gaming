import { describe, expect, it } from "vitest";
import { levelConfig } from "./levels";
import { BlockFillSession, type WinResult } from "./session";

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
