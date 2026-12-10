import { describe, expect, it } from "vitest";
import {
  type GhostState,
  bfs,
  createSeededRandom,
  directionBetween,
  isSolvable,
  parseMaze,
  shortestPath,
  stepGhost,
  stepPoint,
  validateMaze,
} from "./logic";

const MAP = [
  "#######",
  "#P....#",
  "#.###1#",
  "#...#.#",
  "#K#*#E#",
  "#######",
];

describe("maze parsing", () => {
  it("reads entities and grid cells", () => {
    const maze = parseMaze({ name: "Test", time: 60, ghostMs: 400, map: MAP });
    expect(maze.rows).toBe(6);
    expect(maze.cols).toBe(7);
    expect(maze.start).toEqual({ x: 1, y: 1 });
    expect(maze.key).toEqual({ x: 1, y: 4 });
    expect(maze.exit).toEqual({ x: 5, y: 4 });
    expect(maze.gems).toEqual([{ x: 3, y: 4 }]);
    expect(maze.ghosts).toEqual([{ x: 5, y: 2 }]);
    expect(maze.grid[1]?.[1]).toBe(0);
    expect(maze.grid[0]?.[0]).toBe(1);
  });

  it("rejects ragged maps, missing entities and unreachable exits", () => {
    expect(() => parseMaze({ name: "Ragged", time: 60, ghostMs: 400, map: ["###", "#P#", "#"] })).toThrow(
      /ragged/,
    );
    expect(() =>
      parseMaze({ name: "No key", time: 60, ghostMs: 400, map: MAP.map((row) => row.replace("K", ".")) }),
    ).toThrow(/missing entities/);
    const sealed = MAP.map((row, y) => (y === 3 ? "#...###" : row));
    expect(() => parseMaze({ name: "Sealed", time: 60, ghostMs: 400, map: sealed })).toThrow(
      /unreachable/,
    );
  });

  it("reports structural problems without throwing", () => {
    expect(validateMaze({ name: "Test", time: 60, ghostMs: 400, map: MAP })).toEqual([]);
    expect(validateMaze({ name: "", time: 0, ghostMs: 0, map: ["#"] }).length).toBeGreaterThan(0);
  });
});

describe("maze navigation", () => {
  it("finds shortest distances with BFS", () => {
    const maze = parseMaze({ name: "Test", time: 60, ghostMs: 400, map: MAP });
    const { dist } = bfs(maze.grid, maze.start.x, maze.start.y);
    expect(dist[1]?.[1]).toBe(0);
    expect(dist[4]?.[5]).toBe(7);
    expect(dist[4]?.[1]).toBe(3);
  });

  it("traces shortest paths between points", () => {
    const maze = parseMaze({ name: "Test", time: 60, ghostMs: 400, map: MAP });
    const path = shortestPath(maze.grid, maze.start, maze.exit);
    expect(path).not.toBeNull();
    expect(path?.[0]).toEqual(maze.start);
    expect(path?.[path.length - 1]).toEqual(maze.exit);
    expect(path).toHaveLength(8);
    expect(shortestPath(maze.grid, maze.start, { x: 0, y: 0 })).toBeNull();
  });

  it("is solvable only when key, gems and exit connect", () => {
    const maze = parseMaze({ name: "Test", time: 60, ghostMs: 400, map: MAP });
    expect(isSolvable(maze)).toBe(true);
    const broken = parseMaze({ name: "Test", time: 60, ghostMs: 400, map: MAP });
    const exitRow = broken.grid[4];
    if (exitRow) exitRow[5] = 1;
    expect(isSolvable(broken)).toBe(false);
  });

  it("maps points to directions and steps", () => {
    expect(directionBetween({ x: 1, y: 1 }, { x: 1, y: 0 })).toBe("up");
    expect(directionBetween({ x: 1, y: 1 }, { x: 2, y: 1 })).toBe("right");
    expect(directionBetween({ x: 1, y: 1 }, { x: 2, y: 2 })).toBeNull();
    expect(stepPoint({ x: 2, y: 3 }, "left")).toEqual({ x: 1, y: 3 });
  });
});

describe("ghosts and randomness", () => {
  it("seeds a deterministic RNG", () => {
    const first = createSeededRandom(42);
    const second = createSeededRandom(42);
    const third = createSeededRandom(43);
    expect([first(), first(), first()]).toEqual([second(), second(), second()]);
    expect(createSeededRandom(42)()).not.toBe(third());
  });

  it("only steps ghosts onto floor cells", () => {
    const maze = parseMaze({ name: "Test", time: 60, ghostMs: 400, map: MAP });
    const random = createSeededRandom(7);
    const ghost: GhostState = { x: 5, y: 2, dir: null, acc: 0, stepMs: 400 };
    const seen = new Set<string>();
    for (let step = 0; step < 60; step += 1) {
      stepGhost(ghost, maze.grid, random);
      expect(maze.grid[ghost.y]?.[ghost.x]).toBe(0);
      seen.add(`${ghost.x},${ghost.y}`);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it("is deterministic for the same seed", () => {
    const maze = parseMaze({ name: "Test", time: 60, ghostMs: 400, map: MAP });
    const run = (): string[] => {
      const random = createSeededRandom(99);
      const ghost: GhostState = { x: 5, y: 2, dir: null, acc: 0, stepMs: 400 };
      const trail: string[] = [];
      for (let step = 0; step < 30; step += 1) {
        stepGhost(ghost, maze.grid, random);
        trail.push(`${ghost.x},${ghost.y}`);
      }
      return trail;
    };
    expect(run()).toEqual(run());
  });
});
