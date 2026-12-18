// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { PacSession, type PacResult } from "./session";

const STORAGE_KEY = "gamespace.v2.pac-man";

describe("pac-man session", () => {
  it("starts at the unlocked level with a full maze and lives", () => {
    const session = new PacSession();
    expect(session.levelIndex).toBe(session.unlocked);
    expect(session.dotsLeft).toBe(session.level.target);
    expect(session.pac.lives).toBe(session.level.mods.lives);
    expect(session.phase).toBe("ready");
  });

  it("moves and eats dots once the ready countdown ends", () => {
    const session = new PacSession();
    session.toggleCheat("god");
    const startDots = session.dotsLeft;
    session.update(2.3);
    expect(session.phase).toBe("playing");
    for (let i = 0; i < 240; i += 1) session.update(1 / 60);
    expect(session.dotsLeft).toBeLessThan(startDots);
    expect(session.pac.score).toBeGreaterThan(0);
  });

  it("reverses mid-tile when the opposite direction is queued", () => {
    const session = new PacSession();
    session.update(2.3);
    session.pac.dir = "left";
    session.pac.next = "left";
    session.pac.fx = 5;
    session.pac.x = 6;
    session.pac.prog = 0.5;
    session.queueDir("right");
    expect(session.pac.dir).toBe("right");
    expect(session.pac.prog).toBeCloseTo(0.5);
    expect(session.pac.x).toBe(5);
  });

  it("applies cheat toggles and actions", () => {
    const session = new PacSession();
    expect(session.toggleCheat("god")).toBe(true);
    expect(session.cheats.god).toBe(true);
    const before = session.pac.score;
    session.addScoreCheat();
    expect(session.pac.score).toBe(before + 1000);
    const lives = session.pac.lives;
    session.addLifeCheat();
    expect(session.pac.lives).toBe(Math.min(6, lives + 1));
    session.disableCheats();
    expect(session.cheats.god).toBe(false);
  });

  it("clears the level with the skip cheat and reports the result", () => {
    const results: PacResult[] = [];
    const session = new PacSession({ onResult: (result) => results.push(result) });
    session.skipLevelCheat();
    expect(session.phase).toBe("clear");
    expect(session.dotsLeft).toBe(0);
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
  });

  it("restarts with a fresh score and the same level", () => {
    const session = new PacSession();
    const level = session.levelIndex;
    session.addScoreCheat();
    session.restart();
    expect(session.levelIndex).toBe(level);
    expect(session.pac.score).toBe(0);
  });

  it("hints a path from the spawn to a dot", () => {
    const session = new PacSession();
    const path = session.hintPath();
    expect(path.length).toBeGreaterThan(1);
    const [x, y] = path[path.length - 1] ?? [0, 0];
    expect([".", "o"]).toContain(session.tiles[y]?.[x]);
  });
});

describe("pac-man new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ schema: 1, unlocked: 12, bestLevel: 11, bestScore: 4000 }),
    );
    const session = new PacSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(4000);
    session.toggleCheat("god");
    session.addScoreCheat();

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.pac.score).toBe(0);
    expect(session.cheats.god).toBe(false);
    expect(session.cheated).toBe(false);

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
