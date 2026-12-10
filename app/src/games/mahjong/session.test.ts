import { describe, expect, it } from "vitest";
import { allPairs } from "./logic";
import { MahjongSession, type WinResult } from "./session";

describe("mahjong session", () => {
  it("does not emit HUD or win events while constructing", () => {
    let hud = 0;
    let wins = 0;
    const session = new MahjongSession(
      {
        onHud: () => {
          hud += 1;
        },
        onWin: () => {
          wins += 1;
        },
      },
      () => 0,
    );
    expect(hud).toBe(0);
    expect(wins).toBe(0);
    expect(session.tiles).toHaveLength(2);
    expect(session.over).toBe(false);
  });

  it("clears the first level by matching its only pair", () => {
    const wins: WinResult[] = [];
    const session = new MahjongSession({ onWin: (result) => wins.push(result) }, () => 0);
    const [a, b] = session.tiles.map((tile) => tile.id);
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    if (!a || !b) return;

    expect(session.pick(a)).toEqual({ type: "select", id: a });
    expect(session.selectedId).toBe(a);
    expect(session.pick(b).type).toBe("match");
    expect(session.score).toBe(1);
    expect(session.over).toBe(true);
    expect(session.won).toBe(true);
    expect(wins).toHaveLength(1);
    expect(wins[0]?.won).toBe(true);
    expect(wins[0]?.score).toBe(1);
  });

  it("spends hints and shuffles, and the infinite cheat lifts the limit", () => {
    const session = new MahjongSession({}, () => 0);
    session.load(20); // a multi-tile layout
    expect(session.hint()).not.toBeNull();
    expect(session.hintsLeft).toBe(2);
    expect(session.shuffle()).toBe(true);
    expect(session.shufflesLeft).toBe(1);
    session.toggleInfinite();
    expect(session.hint()).not.toBeNull();
    expect(session.hintsLeft).toBe(2);
    expect(session.shuffle()).toBe(true);
    expect(session.shufflesLeft).toBe(1);
  });

  it("flags cheated sweeps and skips saving progress", () => {
    const session = new MahjongSession({}, () => 0);
    session.load(6);
    const previousBest = session.best;
    expect(session.sweep()).toBe(true);
    expect(session.over).toBe(true);
    expect(session.won).toBe(true);
    expect(session.cheated).toBe(true);
    expect(session.best).toBe(previousBest);
  });

  it("restarts with a fresh deterministic deal of the same level", () => {
    const session = new MahjongSession({}, () => 0);
    session.load(25);
    const before = session.tiles.map((tile) => `${tile.col},${tile.row},${tile.layer},${tile.sym}`);
    session.restart();
    const after = session.tiles.map((tile) => `${tile.col},${tile.row},${tile.layer},${tile.sym}`);
    expect(session.levelIndex).toBe(25);
    expect(after).not.toEqual(before);
    expect(session.score).toBe(0);
    expect(session.moves).toBe(0);
    expect(session.over).toBe(false);
  });

  it("plays a full multi-layer level to a win", () => {
    const wins: WinResult[] = [];
    const session = new MahjongSession({ onWin: (result) => wins.push(result) }, () => 0);
    session.load(50);
    let guard = 0;
    while (!session.over && guard < 200) {
      guard += 1;
      const pair = allPairs(session.tiles)[0];
      if (!pair) break;
      const first = session.tiles[pair[0]]?.id;
      const second = session.tiles[pair[1]]?.id;
      if (!first || !second) break;
      session.pick(first);
      session.pick(second);
    }
    expect(session.over).toBe(true);
    expect(session.won).toBe(true);
    expect(session.tiles).toHaveLength(0);
    expect(session.score).toBeGreaterThan(0);
    expect(wins.at(-1)?.won).toBe(true);
  });
});
