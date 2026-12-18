// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { GRID_SIZE, createSeededRandom, maxArmy } from "./logic";
import { ClashQuestSession } from "./session";

const KEY = "gamespace.v2.clash-quest";

function newSession(): { session: ClashQuestSession; advance: (ms: number) => void } {
  let now = 0;
  const session = new ClashQuestSession(
    {},
    { now: () => now, random: createSeededRandom(7) },
  );
  return { session, advance: (ms) => { now += ms; } };
}

describe("clash quest session", () => {
  it("starts on the map without emitting a result", () => {
    const results: unknown[] = [];
    const session = new ClashQuestSession({ onResult: (result) => results.push(result) });
    expect(session.screen).toBe("map");
    expect(session.lastResult).toBeNull();
    expect(results).toHaveLength(0);
  });

  it("seeds a level from its legacy start troops", () => {
    const { session } = newSession();
    session.startLevel(1);
    expect(session.screen).toBe("play");
    expect(session.phase).toBe("deploy");
    const expected = session.level.startTroops.length;
    expect(session.grid.filter((card) => card !== null)).toHaveLength(expected);
    expect(session.grid[0]).toEqual(session.level.startTroops[0]);
  });

  it("recruits into empty slots", () => {
    const { session } = newSession();
    session.startLevel(1);
    const before = session.grid.filter(Boolean).length;
    const added = session.recruit();
    expect(added).toBeGreaterThan(0);
    expect(session.grid.filter(Boolean).length).toBe(before + added);
  });

  it("merges matching troops and builds combo inside the window", () => {
    const { session, advance } = newSession();
    session.startLevel(1);
    session.grid = [
      { type: "barbarian", tier: 1 },
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 1 },
      { type: "archer", tier: 1 },
      ...Array.from({ length: GRID_SIZE - 4 }, () => null),
    ];
    session.selected = 0;
    expect(session.tapCell(1).action).toBe("merge");
    expect(session.grid[1]).toEqual({ type: "barbarian", tier: 2 });
    expect(session.combo).toBe(1);
    advance(1000);
    session.selected = 2;
    expect(session.tapCell(3).action).toBe("merge");
    expect(session.combo).toBe(2);
  });

  it("swaps when troops do not match", () => {
    const { session } = newSession();
    session.startLevel(1);
    session.grid = [
      { type: "barbarian", tier: 1 },
      { type: "archer", tier: 2 },
      ...Array.from({ length: GRID_SIZE - 2 }, () => null),
    ];
    session.selected = 0;
    expect(session.tapCell(1).action).toBe("move");
    expect(session.grid[0]).toEqual({ type: "archer", tier: 2 });
    expect(session.grid[1]).toEqual({ type: "barbarian", tier: 1 });
  });

  it("resolves a battle and records the win", () => {
    const { session } = newSession();
    session.startLevel(1);
    session.grid = maxArmy();
    expect(session.beginBattle()).toBe(true);
    expect(session.phase).toBe("battle");
    for (let i = 0; i < 200 && session.phase === "battle"; i += 1) session.tick(1);
    expect(session.phase).toBe("win");
    expect(session.lastResult?.win).toBe(true);
    expect(session.unlocked).toBeGreaterThan(1);
    expect(session.starCount(1)).toBeGreaterThan(0);
  });

  it("grants coins from the legacy cheat", () => {
    const { session } = newSession();
    const before = session.coins;
    expect(session.cheat("coins")).toBe("+500 coins");
    expect(session.coins).toBe(before + 500);
  });
});

describe("clash quest new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and starts over at level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        coins: 900,
        unlocked: 12,
        stars: { "4": 3 },
        best: 500,
        tutorialSeen: true,
      }),
    );
    const { session } = newSession();
    expect(session.screen).toBe("map");
    expect(session.unlocked).toBe(12);
    expect(session.coins).toBe(900);

    session.newGame();
    expect(session.screen).toBe("play");
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.coins).toBe(0);
    expect(session.best).toBe(0);
    expect(session.starCount(4)).toBe(0);
    expect(session.tutorialSeen).toBe(false);
    expect(session.phase).toBe("deploy");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      stars?: object;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.stars).toEqual({});
  });
});
