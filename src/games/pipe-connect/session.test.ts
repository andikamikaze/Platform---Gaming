// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { MOVE_LIMIT, SIZE, cellAt } from "./logic";
import { PipeConnectSession } from "./session";

function findCell(session: PipeConnectSession, wanted: (mask: number) => boolean): { r: number; c: number } | null {
  const level = session.level;
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const mask = cellAt(level.grid, r, c);
      const isEnd = (r === level.src[0] && c === level.src[1]) || (r === level.dst[0] && c === level.dst[1]);
      if (!isEnd && mask > 0 && wanted(mask)) return { r, c };
    }
  }
  return null;
}

describe("pipe-connect session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("draws the first turn from the injected rng", () => {
    expect(new PipeConnectSession({}, () => 0).turn).toBe(0);
    expect(new PipeConnectSession({}, () => 0.9).turn).toBe(1);
  });

  it("alternates turns and rejects locked cells and out-of-turn moves", () => {
    const session = new PipeConnectSession({}, () => 0);
    session.begin();
    const cell = findCell(session, () => true);
    expect(cell).not.toBeNull();
    if (!cell) return;

    expect(session.rotate(session.level.src[0], session.level.src[1])).toBe("locked");
    expect(session.rotate(cell.r, cell.c)).toBe("ok");
    expect(session.turn).toBe(1);
    expect(session.rotate(cell.r, cell.c, { actor: 0 })).toBe("not-turn");
    expect(session.rotate(cell.r, cell.c)).toBe("ok");
    expect(session.turn).toBe(0);
  });

  it("loses when the shared move budget runs out", () => {
    const session = new PipeConnectSession({}, () => 0);
    session.begin();
    const cross = findCell(session, (mask) => mask === 15);
    expect(cross).not.toBeNull();
    if (!cross) return;

    for (let move = 0; move < 60; move += 1) {
      expect(session.rotate(cross.r, cross.c), `move ${move + 1}`).toBe("ok");
    }
    expect(session.turns).toBe(0);
    expect(session.phase).toBe("lost");
  });

  it("keeps the legacy cheats and never records a cheated best", () => {
    const session = new PipeConnectSession({}, () => 0);
    session.begin();
    const cross = findCell(session, (mask) => mask === 15);
    expect(cross).not.toBeNull();
    if (!cross) return;

    expect(session.cheat("unlimited")).toContain("Unlimited");
    expect(session.rotate(cross.r, cross.c)).toBe("ok");
    expect(session.turns).toBe(60);
    expect(session.cheated).toBe(true);

    const cleared = session.bestLevel;
    expect(session.cheat("win")).toContain("connected");
    expect(session.phase).toBe("won");
    expect(session.winner).toBe(0);
    expect(session.bestLevel).toBe(cleared + 1);
    expect(session.best).toBeNull();
  });

  it("freezes the bot and hands the turn back", () => {
    const session = new PipeConnectSession({}, () => 0.9);
    session.begin();
    expect(session.isBotTurn).toBe(true);
    expect(session.cheat("freeze")).toContain("frozen");
    expect(session.botFrozen).toBe(true);
    session.skipBot();
    expect(session.turn).toBe(0);
    expect(session.isYourTurn).toBe(true);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.pipe-connect",
      JSON.stringify({ schema: 1, unlocked: 8, bestByLevel: { 8: 9 } }),
    );
    const session = new PipeConnectSession({}, () => 0);
    expect(session.levelIndex).toBe(8);
    expect(session.best).toBe(9);
    session.begin();

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.best).toBeNull();
    expect(session.moves).toBe(0);
    expect(session.turns).toBe(MOVE_LIMIT);
    expect(session.phase).toBe("ready");

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.pipe-connect") ?? "{}") as {
      unlocked?: number;
      bestByLevel?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestByLevel).toEqual({});
  });
});
