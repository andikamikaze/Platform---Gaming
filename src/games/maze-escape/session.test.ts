// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { type Direction, directionBetween, shortestPath } from "./logic";
import { START_LIVES, MazeSession } from "./session";

const KEY = "gamespace.v2.maze-escape";

/** Steps along a BFS path, ticking the cooldown and keeping ghosts harmless. */
function walkPath(session: MazeSession, target: { x: number; y: number }): void {
  const path = shortestPath(session.maze.grid, session.player, target);
  expect(path, `path to ${target.x},${target.y}`).not.toBeNull();
  for (const next of path ?? []) {
    if (next.x === session.player.x && next.y === session.player.y) continue;
    const direction: Direction | null = directionBetween(session.player, next);
    expect(direction, "adjacent step").not.toBeNull();
    if (!direction) return;
    expect(session.move(direction)).toBe(true);
    session.tick(64);
    session.tick(64);
  }
}

describe("maze-escape session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts on the first level with three lives", () => {
    const session = new MazeSession();
    expect(session.levelIndex).toBe(1);
    expect(session.level.name).toBe("The Hallway");
    expect(session.lives).toBe(START_LIVES);
    expect(session.status).toBe("playing");
    expect(session.gemsTotal).toBeGreaterThan(0);
  });

  it("collects gems and the key while walking", () => {
    const session = new MazeSession();
    session.cheats.shield = true;
    const gem = session.gems[0];
    expect(gem).toBeDefined();
    if (gem) walkPath(session, gem);
    expect(session.gemsTaken).toBeGreaterThan(0);
    expect(session.score).toBeGreaterThanOrEqual(50);

    walkPath(session, session.maze.key);
    expect(session.keyTaken).toBe(true);
    expect(session.hintPath().at(-1)).toEqual(session.maze.exit);
  });

  it("clears the level when reaching the exit with the key", () => {
    let wins = 0;
    const session = new MazeSession({ onWin: () => { wins += 1; } });
    session.cheats.shield = true;
    walkPath(session, session.maze.key);
    walkPath(session, session.maze.exit);
    expect(session.status).toBe("won");
    expect(wins).toBe(1);
    expect(session.score).toBeGreaterThan(0);
    expect(session.unlocked).toBe(2);

    session.next();
    expect(session.levelIndex).toBe(2);
    expect(session.status).toBe("playing");
  });

  it("ends the run when the clock runs out", () => {
    let reason = "";
    const session = new MazeSession({ onLose: (result) => { reason = result.reason; } });
    for (let step = 0; step < 3000 && session.status === "playing"; step += 1) session.tick(64);
    expect(session.status).toBe("lost");
    expect(reason).toBe("time");
  });

  it("freezes the clock with the freeze-time cheat", () => {
    const session = new MazeSession();
    session.toggleCheat("freezetime");
    const before = session.timeLeft;
    for (let step = 0; step < 100; step += 1) session.tick(64);
    expect(session.timeLeft).toBe(before);
  });

  it("auto-walks to a tapped cell", () => {
    const session = new MazeSession();
    session.cheats.shield = true;
    session.cheats.map = true;
    expect(session.walkTo(session.maze.key)).toBe(true);
    for (let step = 0; step < 200 && !session.keyTaken; step += 1) session.tick(64);
    expect(session.keyTaken).toBe(true);
    expect(session.autoPath).toHaveLength(0);
  });

  it("restarts the level with fresh lives", () => {
    const session = new MazeSession();
    session.cheats.shield = true;
    walkPath(session, session.maze.key);
    session.restart();
    expect(session.lives).toBe(START_LIVES);
    expect(session.keyTaken).toBe(false);
    expect(session.status).toBe("playing");
  });

  it("warps to the exit with the cheat and clears the level", () => {
    const session = new MazeSession();
    session.warpToExit();
    expect(session.keyTaken).toBe(true);
    expect(session.player).toEqual(session.maze.exit);
    expect(session.status).toBe("won");
    expect(session.cheated).toBe(true);
  });

  it("wipes saved progress and starts over at level 1 on new game", () => {
    localStorage.setItem(KEY, JSON.stringify({ schema: 1, unlocked: 6, best: 900 }));
    const session = new MazeSession();
    expect(session.levelIndex).toBe(6);
    expect(session.unlocked).toBe(6);
    expect(session.best).toBe(900);
    session.toggleCheat("shield");
    expect(session.cheats.shield).toBe(true);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.best).toBe(0);
    expect(session.score).toBe(0);
    expect(session.lives).toBe(START_LIVES);
    expect(session.cheats.shield).toBe(false);
    expect(session.status).toBe("playing");

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      unlocked?: number;
      best?: number;
    };
    expect(stored.unlocked).toBe(1);
    expect(stored.best).toBe(0);
  });
});
