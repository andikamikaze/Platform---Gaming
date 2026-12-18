// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { PAD, VIEW_W } from "./logic";
import { StackTowerSession, updateProgress } from "./session";

beforeEach(() => {
  localStorage.clear();
});

function setup(randomValue = 0.1): { clock: { value: number }; session: StackTowerSession } {
  const clock = { value: 1000 };
  const session = new StackTowerSession({}, { now: () => clock.value, random: () => randomValue });
  return { clock, session };
}

describe("stack-tower session", () => {
  it("starts on the player when the toss says so", () => {
    const { session } = setup(0.1);
    expect(session.turn).toBe(0);
    expect(session.blocks).toHaveLength(1);
    expect(session.phase).toBe("playing");
    expect(session.drops).toBe(0);
  });

  it("scores a perfect drop and hands the turn over", () => {
    const { session } = setup(0.1);
    const outcome = session.playerDrop(session.previousBlock.x);
    expect(outcome).toBe("perfect");
    expect(session.blocks).toHaveLength(2);
    expect(session.drops).toBe(1);
    expect(session.turn).toBe(1);
    expect(session.perfects[0]).toBe(1);
    expect(session.scores[0]).toBe(81);
    // Not the player's turn any more.
    expect(session.playerDrop(session.previousBlock.x)).toBe("none");
  });

  it("cuts the overhang on a sloppy drop", () => {
    const { session } = setup(0.1);
    const outcome = session.playerDrop(session.previousBlock.x + 30);
    expect(outcome).toBe("cut");
    expect(session.previousBlock.w).toBe(180);
    expect(session.perfects[0]).toBe(0);
  });

  it("ends the round when the tower collapses", () => {
    const { clock, session } = setup(0.1);
    // Narrow tower near the middle: the wide moving block can fully miss it.
    session.blocks.push({ x: 100, w: 8, by: 1, perfect: false });
    const spawn = session.spawn;
    if (!spawn) throw new Error("expected a spawn");
    const maxX = VIEW_W - PAD - spawn.w;
    clock.value = session.turnStartedAt + ((maxX - PAD) / spawn.speed) * 1000;
    expect(session.playerDrop()).toBe("miss");
    expect(session.phase).toBe("over");
    expect(session.result).toEqual({ winner: 1, reason: "miss" });
  });

  it("wins at the target height and unlocks the next level", () => {
    const { session } = setup(0.1);
    session.drops = session.level.target - 1;
    const outcome = session.playerDrop(session.previousBlock.x);
    expect(outcome).toBe("perfect");
    expect(session.phase).toBe("over");
    expect(session.result).toEqual({ winner: 0, reason: "target" });
    expect(session.unlocked).toBe(2);
    expect(session.bestScore).toBeGreaterThan(0);
  });

  it("restores width after three perfect drops in a row", () => {
    const { session } = setup(0.1);
    session.playerDrop(session.previousBlock.x + 40);
    const narrow = session.previousBlock.w;
    for (let index = 0; index < 3; index += 1) {
      session.turn = 0;
      session.playerDrop(session.previousBlock.x);
    }
    expect(session.previousBlock.w).toBe(narrow + session.level.regen);
  });

  it("lets the bot drop on its turn", () => {
    const { clock, session } = setup(0.9);
    expect(session.turn).toBe(1);
    for (let frame = 0; frame < 600 && session.turn === 1; frame += 1) {
      clock.value += 16;
      session.botStep();
    }
    expect(session.turn).toBe(0);
    expect(session.blocks).toHaveLength(2);
  });

  it("freezes the block while paused or dialog-frozen", () => {
    const { clock, session } = setup(0.1);
    const before = session.movingX;
    session.setFrozen(true);
    clock.value += 1000;
    expect(session.movingX).toBe(before);
    session.setFrozen(false);
    clock.value += 100;
    expect(session.movingX).not.toBe(before);
  });

  it("keeps the position continuous when slow motion toggles", () => {
    const { session } = setup(0.1);
    const before = session.movingX;
    session.toggleCheat("slow");
    expect(session.cheated).toBe(true);
    expect(session.movingX).toBeCloseTo(before, 4);
  });

  it("freezes the block with the freeze cheat", () => {
    const { clock, session } = setup(0.1);
    const before = session.movingX;
    session.toggleCheat("freeze");
    clock.value += 500;
    expect(session.movingX).toBe(before);
    session.toggleCheat("freeze");
    expect(session.movingX).toBeCloseTo(before, 4);
  });

  it("wins instantly with the cheat and skips saving", () => {
    const { session } = setup(0.1);
    session.cheatWin();
    expect(session.phase).toBe("over");
    expect(session.result).toEqual({ winner: 0, reason: "cheat" });
    expect(session.cheated).toBe(true);
    expect(session.drops).toBe(session.level.target);
    expect(session.blocks).toHaveLength(session.level.target + 1);
    expect(session.unlocked).toBe(1);
  });

  it("navigates between levels", () => {
    const { session } = setup(0.1);
    expect(session.goTo(2)).toBe(true);
    expect(session.levelIndex).toBe(2);
    expect(session.goTo(0)).toBe(false);
    expect(session.goTo(101)).toBe(false);
    session.goTo(100);
    expect(session.levelIndex).toBe(100);
    session.next();
    expect(session.levelIndex).toBe(101);
  });
});

describe("stack-tower progress", () => {
  const base = { schema: 1, unlocked: 3, bestLevel: 2, bestScore: 100 };

  it("unlocks the next level on a target win", () => {
    const update = updateProgress(base, {
      level: 3,
      score: 150,
      won: true,
      reason: "target",
      cheated: false,
    });
    expect(update.progress.unlocked).toBe(4);
    expect(update.progress.bestLevel).toBe(3);
    expect(update.progress.bestScore).toBe(150);
    expect(update.best).toBe(true);
  });

  it("does not unlock on a loss but still records a best score", () => {
    const update = updateProgress(base, {
      level: 3,
      score: 120,
      won: false,
      reason: "miss",
      cheated: false,
    });
    expect(update.progress.unlocked).toBe(3);
    expect(update.progress.bestScore).toBe(120);
  });

  it("never saves a cheat run", () => {
    const update = updateProgress(base, {
      level: 3,
      score: 9999,
      won: true,
      reason: "target",
      cheated: true,
    });
    expect(update.progress).toEqual(base);
    expect(update.best).toBe(false);
  });
});

describe("stack-tower new game", () => {
  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      "gamespace.v2.stack-tower",
      JSON.stringify({ schema: 1, unlocked: 7, bestLevel: 6, bestScore: 500 }),
    );
    const { session } = setup(0.1);
    expect(session.levelIndex).toBe(7);
    expect(session.bestScore).toBe(500);
    session.toggleCheat("slow");
    expect(session.cheated).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.drops).toBe(0);
    expect(session.phase).toBe("playing");
    expect(session.cheats.slow).toBe(false);
    expect(session.cheated).toBe(false);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.stack-tower") ?? "{}") as {
      unlocked?: number;
      bestLevel?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestLevel).toBe(0);
    expect(stored.bestScore).toBe(0);
  });
});
