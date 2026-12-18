// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { START_LEN } from "./logic";
import { type SnakeEnd, type SnakeResult, SnakeSession } from "./session";

const KEY = "gamespace.v2.snake";

describe("snake session", () => {
  it("does not emit HUD events from the constructor", () => {
    let hud = 0;
    new SnakeSession({ onHud: () => (hud += 1) });
    expect(hud).toBe(0);
  });

  it("counts down, plays and finishes a solo run", () => {
    const results: SnakeResult[] = [];
    const session = new SnakeSession({ onResult: (result) => results.push(result) });
    session.update(2300);
    expect(session.phase).toBe("playing");
    expect(session.snakes[0]).toHaveLength(START_LEN);
    expect(session.hintPath().length).toBeGreaterThan(1);

    for (let frame = 0; frame < 2000 && session.phase !== "over"; frame += 1) {
      session.update(16);
    }

    expect(session.phase).toBe("over");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(false);
    expect(session.winner).toBe(-1);
  });

  it("toggles a duel and gives the bot a snake", () => {
    const session = new SnakeSession();
    session.setMode("duel");
    expect(session.twoPlayers).toBe(true);
    expect(session.snakes[1]).toHaveLength(START_LEN);
    expect(session.alive[1]).toBe(true);
  });

  it("tracks cheats and flags the run as cheated", () => {
    const session = new SnakeSession();
    expect(session.toggleCheat("ghost")).toBe(true);
    expect(session.cheated).toBe(true);
    expect(session.cheatState.ghost).toBe(true);
    session.disableCheats();
    expect(session.cheatState.ghost).toBe(false);
  });
});

describe("SnakeSession endless shortcut", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("jumps to the endless generator at level 101 without marking the run cheated", () => {
    const session = new SnakeSession();
    session.startEndless();
    expect(session.levelIndex).toBe(101);
    expect(session.level.name).toBe("Endless 1");
    expect(session.cheated).toBe(false);
    expect(session.phase).toBe("count");
    expect(session.snakes[0]).toHaveLength(START_LEN);
    expect(session.arena.size).toBeGreaterThan(0);
  });

  it("does not move campaign progress when a shortcut run is won", () => {
    const session = new SnakeSession();
    session.startEndless();
    (session as unknown as { finish(end: SnakeEnd, winner: number): void }).finish(
      { type: "race", slot: 0 },
      0,
    );
    expect(session.unlocked).toBe(1);
    expect(session.bestLevel).toBe(0);
  });

  it("still extends endless progression once endless was reached through the campaign", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 101, bestLevel: 100, bestScore: 500 }),
    );
    const session = new SnakeSession();
    expect(session.levelIndex).toBe(101);
    (session as unknown as { finish(end: SnakeEnd, winner: number): void }).finish(
      { type: "race", slot: 0 },
      0,
    );
    expect(session.unlocked).toBe(102);
    expect(session.bestLevel).toBe(101);
  });
});

describe("SnakeSession new game", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("wipes saved progress and returns to level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ schema: 1, unlocked: 12, bestLevel: 11, bestScore: 300 }),
    );
    const session = new SnakeSession();
    expect(session.levelIndex).toBe(12);
    expect(session.bestScore).toBe(300);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestScore).toBe(0);
    expect(session.scores).toEqual([0, 0]);
    expect(session.phase).toBe("count");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      bestScore?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});
