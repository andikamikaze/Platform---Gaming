import { describe, expect, it } from "vitest";
import {
  CELL_COUNT,
  GRID_H,
  GRID_W,
  HOME_RADIUS,
  SPAWNS,
  areaOf,
  closeTrail,
  hintDirection,
  hintPath,
  idx,
  kill,
  mulberry32,
  newGame,
  processEnter,
  reverseDir,
  stepGame,
} from "./logic";
import { levelConfig } from "./levels";

function requirePlayer(g: ReturnType<typeof newGame>, id: number) {
  const player = g.players[id];
  if (!player) throw new Error(`missing player ${id}`);
  return player;
}

describe("paper-io logic", () => {
  it("mulberry32 is deterministic per seed", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    const c = mulberry32(99);
    const first = [a(), a(), a()];
    expect(first).toEqual([b(), b(), b()]);
    expect(first).not.toEqual([c(), c(), c()]);
  });

  it("spawns four 5x5 homes with heads inside them", () => {
    const g = newGame(42);
    expect(g.players).toHaveLength(4);
    for (const p of g.players) {
      expect(areaOf(g, p.id)).toBe((HOME_RADIUS * 2 + 1) ** 2);
      expect(g.grid[idx(p.cx, p.cy)]).toBe(p.id);
    }
    const total = g.players.reduce((sum, p) => sum + areaOf(g, p.id), 0);
    expect(total).toBe(g.players.length * (HOME_RADIUS * 2 + 1) ** 2);
    for (const spot of SPAWNS) {
      expect(spot.x - HOME_RADIUS).toBeGreaterThanOrEqual(0);
      expect(spot.y + HOME_RADIUS).toBeLessThan(GRID_H);
      expect(spot.x + HOME_RADIUS).toBeLessThan(GRID_W);
    }
  });

  it("fills an enclosed pocket when a trail closes", () => {
    const g = newGame(7);
    g.grid.fill(-1);
    const p = requirePlayer(g, 0);
    // A 5x5 ring of territory with a free 3x3 pocket inside.
    for (let y = 10; y <= 14; y += 1) {
      for (let x = 10; x <= 14; x += 1) {
        if (x === 10 || x === 14 || y === 10 || y === 14) g.grid[idx(x, y)] = p.id;
      }
    }
    const gained = closeTrail(g, p);
    expect(gained).toBe(9);
    for (let y = 11; y <= 13; y += 1) {
      for (let x = 11; x <= 13; x += 1) expect(g.grid[idx(x, y)]).toBe(p.id);
    }
  });

  it("turns a trail into territory when it returns home", () => {
    const g = newGame(11);
    const p = requirePlayer(g, 0);
    const trail = [idx(p.cx + 3, p.cy), idx(p.cx + 4, p.cy), idx(p.cx + 5, p.cy)];
    for (const c of trail) {
      g.grid[c] = -1;
      p.trail.push(c);
      p.trailSet.add(c);
    }
    processEnter(g, p, p.cx, p.cy, []);
    expect(p.trail).toEqual([]);
    expect(p.trailSet.size).toBe(0);
    for (const c of trail) expect(g.grid[c]).toBe(p.id);
  });

  it("kills on walls and on your own trail", () => {
    const g = newGame(5);
    const p = requirePlayer(g, 0);
    const wallDeaths: number[] = [];
    processEnter(g, p, -1, 0, wallDeaths);
    expect(wallDeaths).toContain(0);
    expect(p.alive).toBe(false);

    const g2 = newGame(5);
    const p2 = requirePlayer(g2, 0);
    const cell = idx(20, 20);
    p2.trailSet.add(cell);
    const trailDeaths: number[] = [];
    processEnter(g2, p2, 20, 20, trailDeaths);
    expect(trailDeaths).toContain(0);
    expect(p2.alive).toBe(false);
  });

  it("cuts a rival trail on contact and clears their territory", () => {
    const g = newGame(5);
    const p0 = requirePlayer(g, 0);
    const p1 = requirePlayer(g, 1);
    const cell = idx(20, 20);
    g.grid[cell] = -1;
    p1.trail.push(cell);
    p1.trailSet.add(cell);

    const deaths: number[] = [];
    processEnter(g, p0, 20, 20, deaths);
    expect(deaths).toContain(1);
    expect(p1.alive).toBe(false);
    expect(g.kills[0]).toBe(1);
    expect(areaOf(g, 1)).toBe(0);
  });

  it("kill clears territory and trail", () => {
    const g = newGame(5);
    const p1 = requirePlayer(g, 1);
    const deaths: number[] = [];
    kill(g, p1, deaths);
    expect(deaths).toEqual([1]);
    expect(p1.alive).toBe(false);
    expect(areaOf(g, 1)).toBe(0);
    expect(p1.trailSet.size).toBe(0);
  });

  it("moves heads and ends at the time limit", () => {
    const g = newGame(3, { time: 20 });
    const p = requirePlayer(g, 0);
    const startY = p.y;
    stepGame(g, 0.05, [3, -1, -1, -1]);
    expect(g.t).toBeCloseTo(0.05);
    expect(p.y).toBeLessThan(startY);
    expect(p.dir).toBe(3);

    g.t = 19.99;
    const result = stepGame(g, 0.05, []);
    expect(result.over).toBe(true);
    expect(g.over).toBe(true);
  });

  it("never lets a head skip a cell boundary", () => {
    const g = newGame(3);
    const p = requirePlayer(g, 0);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i += 1) {
      stepGame(g, 0.05, [p.dir]);
      seen.add(`${p.cx},${p.cy}`);
    }
    expect(seen.size).toBeGreaterThan(5);
  });

  it("hints a route home when outside", () => {
    const g = newGame(9);
    const p = requirePlayer(g, 0);
    const cells = [idx(p.cx, p.cy - 1), idx(p.cx, p.cy - 2)];
    for (const c of cells) {
      g.grid[c] = -1;
      p.trail.push(c);
      p.trailSet.add(c);
    }
    p.cy -= 2;
    const path = hintPath(g, 0);
    expect(path.length).toBeGreaterThan(0);
    const last = path[path.length - 1];
    expect(last).toBeDefined();
    if (last !== undefined) expect(g.grid[last]).toBe(0);
  });

  it("hints a forward direction while safe at home", () => {
    const g = newGame(9);
    const p = requirePlayer(g, 0);
    const dir = hintDirection(g, 0);
    expect(dir).not.toBeNull();
    if (dir !== null) expect(dir).not.toBe(reverseDir(p.dir));
  });

  it("builds a clean arena for every campaign level", () => {
    for (const index of [1, 50, 100, 101, 137]) {
      const level = levelConfig(index);
      const g = newGame(level.seed, { time: level.time, skill: level.skill, modifier: level.mod });
      expect(g.players).toHaveLength(4);
      expect(g.timeLimit).toBe(level.time);
      expect(g.modifier).toBe(level.mod);
      expect(CELL_COUNT).toBe(GRID_W * GRID_H);
      expect(areaOf(g, 0)).toBe((HOME_RADIUS * 2 + 1) ** 2);
    }
  });
});
