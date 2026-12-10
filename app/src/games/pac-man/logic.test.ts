import { describe, expect, it } from "vitest";
import {
  COLS,
  type Actor,
  type PacLevel,
  ROWS,
  advance,
  bfsField,
  countDots,
  eyesDir,
  floatPos,
  genMaze,
  ghostOptions,
  ghostTarget,
  hintPath,
  isLevelSolvable,
  levelProblems,
  mazeRows,
  mulberry32,
  passTile,
  pickGhostDir,
  reachable,
  reverseNow,
} from "./logic";
import { levelConfig } from "./levels";

/** Border walls, everything else open. */
function openMaze(): string[] {
  return Array.from({ length: ROWS }, (_, y) =>
    Array.from({ length: COLS }, (_, x) =>
      x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1 ? "#" : " ",
    ).join(""),
  );
}

/** Writes single cells without breaking the row width. */
function setCells(tiles: string[], y: number, cells: ReadonlyArray<readonly [number, string]>): void {
  const row = (tiles[y] ?? "").split("");
  for (const [x, value] of cells) row[x] = value;
  tiles[y] = row.join("");
}

function actorAt(x: number, y: number, dir: Actor["dir"] = "right"): Actor {
  return { x, y, fx: x, fy: y, prog: 1, dir };
}

describe("pac-man logic", () => {
  it("mulberry32 is deterministic per seed", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    const c = mulberry32(99);
    const first = [a(), a(), a()];
    expect(first).toEqual([b(), b(), b()]);
    expect(first).not.toEqual([c(), c(), c()]);
  });

  it("splits every maze into 15 rows of 19 tiles", () => {
    const level = levelConfig(1);
    const rows = mazeRows(level.maze);
    expect(rows).toHaveLength(ROWS);
    for (const row of rows) expect(row).toHaveLength(COLS);
    expect(rows.join("")).toBe(level.maze);
    expect(rows.some((row) => row.includes("GGG"))).toBe(true);
    expect(rows.some((row) => row.includes("-"))).toBe(true);
  });

  it("lets only the right actors through house tiles", () => {
    const tiles = openMaze();
    setCells(tiles, 7, [
      [8, "G"],
      [9, "G"],
      [10, "G"],
    ]);
    setCells(tiles, 6, [[9, "-"]]);
    expect(passTile(tiles, 1, 1, "pac")).toBe(true);
    expect(passTile(tiles, 9, 7, "pac")).toBe(false);
    expect(passTile(tiles, 9, 7, "out")).toBe(false);
    expect(passTile(tiles, 9, 7, "house")).toBe(true);
    expect(passTile(tiles, 9, 7, "eyes")).toBe(true);
    expect(passTile(tiles, 9, 6, "house")).toBe(true);
    expect(passTile(tiles, 9, 6, "out")).toBe(false);
    expect(passTile(tiles, 0, 1, "pac")).toBe(false);
    expect(passTile(tiles, -1, 1, "pac")).toBe(false);
  });

  it("flood fills the open board and builds BFS distance fields", () => {
    const tiles = openMaze();
    const reach = reachable(tiles, 1, 1, "pac");
    expect(reach.size).toBe((COLS - 2) * (ROWS - 2));

    const field = bfsField(tiles, [[1, 1]], "pac");
    expect(field[1 * COLS + 1]).toBe(0);
    expect(field[1 * COLS + 2]).toBe(1);
    expect(field[2 * COLS + 1]).toBe(1);
    expect(field[1 * COLS + 3]).toBe(2);
    expect(field[0]).toBe(-1);
  });

  it("generates deterministic, connected endless mazes", () => {
    const first = genMaze(777);
    const second = genMaze(777);
    expect(first).toEqual(second);
    expect(first.tiles).toHaveLength(ROWS);
    for (const row of first.tiles) expect(row).toHaveLength(COLS);

    const tiles = first.tiles;
    expect(countDots(tiles)).toBe(first.dots);
    const [sx, sy] = first.spawns[0];
    expect(passTile(tiles, sx, sy, "pac")).toBe(true);
    const reach = reachable(tiles, sx, sy, "pac");
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const content = tiles[y]?.[x];
        if (content === "." || content === "o") expect(reach.has(y * COLS + x)).toBe(true);
      }
    }
    expect(first.spawns[0]).not.toEqual(first.spawns[1]);
    expect(tiles.join("").split("o").length - 1).toBe(4);
  });

  it("accepts legacy levels and reports broken ones", () => {
    const good = levelConfig(1);
    expect(levelProblems(good)).toEqual([]);
    expect(isLevelSolvable(good)).toBe(true);

    const shortMaze: PacLevel = { ...good, maze: good.maze.slice(0, 20) };
    expect(levelProblems(shortMaze).length).toBeGreaterThan(0);
    expect(isLevelSolvable(shortMaze)).toBe(false);

    const wrongTarget: PacLevel = { ...good, target: good.target + 1 };
    expect(levelProblems(wrongTarget).some((problem) => problem.includes("Target"))).toBe(true);
    expect(isLevelSolvable(wrongTarget)).toBe(false);

    const badGhosts: PacLevel = { ...good, mods: { ...good.mods, ghosts: 9 } };
    expect(levelProblems(badGhosts).length).toBeGreaterThan(0);

    const wallSpawn: PacLevel = {
      ...good,
      spawns: [
        [0, 0],
        good.spawns[1],
      ],
    };
    expect(levelProblems(wallSpawn).length).toBeGreaterThan(0);
  });

  it("interpolates actors and reverses them mid-tile", () => {
    const actor = actorAt(5, 5);
    actor.fx = 4;
    actor.prog = 0.5;
    expect(floatPos(actor)).toEqual({ x: 4.5, y: 5 });

    reverseNow(actor);
    expect(actor.dir).toBe("left");
    expect(actor.x).toBe(4);
    expect(actor.fx).toBe(5);
    expect(actor.prog).toBe(0.5);
    expect(floatPos(actor)).toEqual({ x: 4.5, y: 5 });
  });

  it("advances one tile per arrival and stops at walls", () => {
    const tiles = openMaze();
    const mover = actorAt(5, 5);
    mover.prog = 0.5;
    let arrived = 0;
    advance(mover, 160, 0.08, {
      tiles,
      who: "pac",
      decide: () => "right",
      arrive: () => {
        arrived += 1;
      },
      isPlaying: () => true,
    });
    expect(mover.x).toBe(6);
    expect(mover.fx).toBe(5);
    expect(arrived).toBe(1);

    const blocked = openMaze();
    setCells(blocked, 5, [[6, "#"]]);
    const stuck = actorAt(5, 5);
    advance(stuck, 160, 0.16, {
      tiles: blocked,
      who: "pac",
      decide: () => "right",
      isPlaying: () => true,
    });
    expect(stuck.x).toBe(5);
    expect(stuck.prog).toBe(1);
  });

  it("stops advancing when the match phase ends", () => {
    const tiles = openMaze();
    const actor = actorAt(5, 5);
    let playing = true;
    advance(actor, 160, 0.16, {
      tiles,
      who: "pac",
      decide: () => "right",
      arrive: () => {
        playing = false;
      },
      isPlaying: () => playing,
    });
    expect(actor.x).toBe(5);
    expect(actor.prog).toBe(1);
  });

  it("targets like the classic ghost personalities", () => {
    const anchor = { x: 8, y: 8, dir: "right" as const };
    expect(ghostTarget(0, 1, 1, "scatter", 0, anchor)).toEqual([COLS - 2, 1]);
    expect(ghostTarget(0, 1, 1, "chase", 0, anchor)).toEqual([8, 8]);
    expect(ghostTarget(1, 1, 1, "chase", 0, anchor)).toEqual([12, 8]);
    expect(ghostTarget(2, 1, 1, "scatter", 0, anchor)).toEqual([COLS - 2, 1]);
    expect(ghostTarget(2, 1, 1, "scatter", 4, anchor)).toEqual([COLS - 2, ROWS - 2]);
    expect(ghostTarget(3, 20, 20, "chase", 0, anchor)).toEqual([8, 8]);
    expect(ghostTarget(3, 8, 8, "chase", 0, anchor)).toEqual([1, ROWS - 2]);
  });

  it("never reverses a ghost unless it is the only way out", () => {
    const tiles = openMaze();
    expect(ghostOptions(tiles, 5, 5, "right")).toEqual(["up", "down", "right"]);

    const corridor = openMaze();
    setCells(corridor, 5, [[6, "#"]]);
    setCells(corridor, 4, [[5, "#"]]);
    setCells(corridor, 6, [[5, "#"]]);
    expect(ghostOptions(corridor, 5, 5, "right")).toEqual(["left"]);
  });

  it("chases the target greedily and wanders randomly when frightened", () => {
    const tiles = openMaze();
    const ghost = { x: 5, y: 5, dir: "right" as const, fright: false };
    const anchor = { x: 9, y: 5, dir: "right" as const };
    expect(pickGhostDir(tiles, ghost, 0, "chase", 0, anchor, () => 0.5)).toBe("right");

    const frightened = { ...ghost, fright: true };
    const options = ghostOptions(tiles, 5, 5, "right");
    const pick = pickGhostDir(tiles, frightened, 0, "chase", 0, anchor, () => 0);
    expect(options).toContain(pick);
  });

  it("sends eyes back toward the house", () => {
    const tiles = openMaze();
    setCells(tiles, 7, [
      [8, "G"],
      [9, "G"],
      [10, "G"],
    ]);
    setCells(tiles, 6, [[9, "-"]]);
    expect(eyesDir(tiles, 9, 5, "up")).toBe("down");
    expect(eyesDir(tiles, 9, 6, "up")).toBe("down");
    expect(eyesDir(tiles, 5, 5, "right")).not.toBeNull();
  });

  it("hints the shortest path to the nearest remaining dot", () => {
    const tiles = openMaze();
    setCells(tiles, 5, [[10, "."]]);
    const path = hintPath(tiles, [5, 5]);
    expect(path[0]).toEqual([5, 5]);
    expect(path[path.length - 1]).toEqual([10, 5]);
    expect(path).toHaveLength(6);
    for (let i = 1; i < path.length; i += 1) {
      const [px, py] = path[i - 1] ?? [0, 0];
      const [x, y] = path[i] ?? [0, 0];
      expect(Math.abs(px - x) + Math.abs(py - y)).toBe(1);
    }

    expect(hintPath(openMaze(), [5, 5])).toEqual([]);
  });
});
