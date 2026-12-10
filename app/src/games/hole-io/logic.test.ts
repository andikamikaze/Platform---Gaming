import { describe, expect, it } from "vitest";
import {
  type HoleIoState,
  canSwallow,
  cityForLevel,
  citySolvable,
  ensureSolvable,
  newGame,
  radiusFor,
  rankHoles,
  rng,
  seedForLevel,
  stepGame,
  waveCounts,
  waveSeed,
} from "./logic";
import { levelConfig } from "./levels";

function requireHole(g: HoleIoState, index = 0) {
  const hole = g.holes[index];
  if (!hole) throw new Error(`missing hole ${index}`);
  return hole;
}

describe("hole-io logic", () => {
  it("rng is deterministic per seed", () => {
    const a = rng(1234);
    const b = rng(1234);
    const c = rng(99);
    const first = [a(), a(), a()];
    expect(first).toEqual([b(), b(), b()]);
    expect(first).not.toEqual([c(), c(), c()]);
  });

  it("grows the hole with the legacy radius curve", () => {
    expect(radiusFor(0)).toBe(16);
    expect(radiusFor(100)).toBeCloseTo(38);
    expect(radiusFor(-5)).toBe(16);
  });

  it("only swallows objects the hole is 1.5x bigger than", () => {
    expect(canSwallow(16, 8)).toBe(true);
    expect(canSwallow(14, 8)).toBe(true);
    expect(canSwallow(13.9, 8)).toBe(false);
    expect(canSwallow(radiusFor(0), 7)).toBe(true);
    expect(canSwallow(radiusFor(0), 13)).toBe(false);
  });

  it("seeds each level deterministically", () => {
    expect(seedForLevel(1)).toBe(seedForLevel(1));
    expect(seedForLevel(1)).not.toBe(seedForLevel(2));
    expect(waveSeed(7, 1)).not.toBe(waveSeed(7, 2));
  });

  it("spawns four start holes inside the arena", () => {
    const level = levelConfig(1);
    const g = newGame(level.seed, { level });
    expect(g.holes).toHaveLength(4);
    for (const hole of g.holes) {
      expect(hole.x).toBeGreaterThanOrEqual(24);
      expect(hole.x).toBeLessThanOrEqual(g.worldW - 24);
      expect(hole.y).toBeGreaterThanOrEqual(24);
      expect(hole.y).toBeLessThanOrEqual(g.worldH - 24);
      expect(hole.r).toBe(16);
      expect(hole.score).toBe(0);
    }
  });

  it("guarantees a solvable city: the smallest tier always fits the start hole", () => {
    for (const index of [1, 25, 50, 75, 100, 101]) {
      const level = levelConfig(index);
      const tiers = ensureSolvable(waveCounts(1, level.density, level.theme, level.mods.includes("rush")));
      expect(citySolvable(tiers), level.name).toBe(true);
      const smallest = [...tiers].sort((a, b) => a.r - b.r)[0];
      expect(smallest).toBeDefined();
      if (smallest) expect(canSwallow(radiusFor(0), smallest.r)).toBe(true);
    }
  });

  it("builds a complete city inside the arena", () => {
    const level = levelConfig(1);
    const city = cityForLevel(level, 1);
    expect(city.length).toBeGreaterThan(50);
    for (const obj of city) {
      expect(obj.x).toBeGreaterThanOrEqual(0);
      expect(obj.x).toBeLessThanOrEqual(level.arena[0]);
      expect(obj.y).toBeGreaterThanOrEqual(0);
      expect(obj.y).toBeLessThanOrEqual(level.arena[1]);
    }
  });

  it("eats nearby objects and grows the hole", () => {
    const level = levelConfig(1);
    const g = newGame(level.seed, { level });
    g.headStart = { first: 0, ms: 1000 };
    const me = requireHole(g);
    g.objs = [
      { x: me.x, y: me.y, r: 8, score: 10, type: "hydrant" },
      { x: me.x + 500, y: me.y, r: 42, score: 150, type: "house" },
    ];
    g.taken = [0, 0];

    const events = stepGame(g, 0.016);
    expect(events.ate).toBe(1);
    expect(events.waveUp).toBe(false);
    expect(me.score).toBe(10);
    expect(me.r).toBeCloseTo(radiusFor(10));
  });

  it("does not eat objects the hole cannot swallow yet", () => {
    const level = levelConfig(1);
    const g = newGame(level.seed, { level });
    g.headStart = { first: 0, ms: 1000 };
    const me = requireHole(g);
    g.objs = [{ x: me.x, y: me.y, r: 42, score: 150, type: "house" }];
    g.taken = [0];

    const events = stepGame(g, 0.016);
    expect(events.ate).toBe(0);
    expect(me.score).toBe(0);
  });

  it("moves the player with direction input", () => {
    const g = newGame(1, { level: levelConfig(1) });
    g.headStart.ms = 0;
    const me = requireHole(g);
    const x = me.x;
    const y = me.y;
    stepGame(g, 0.1, { dx: 1, dy: 0, tx: 0, ty: 0, hasTarget: false });
    expect(me.x).toBeGreaterThan(x);
    expect(me.y).toBe(y);
  });

  it("freezes every hole except the first one during head start", () => {
    const g = newGame(1, { level: levelConfig(1) });
    g.headStart = { first: 0, ms: 1000 };
    const me = requireHole(g);
    const bot = requireHole(g, 1);
    const meX = me.x;
    const botX = bot.x;
    const botY = bot.y;

    stepGame(g, 0.1, { dx: 1, dy: 0, tx: 0, ty: 0, hasTarget: false });
    expect(me.x).toBeGreaterThan(meX);
    expect(bot.x).toBe(botX);
    expect(bot.y).toBe(botY);
  });

  it("advances the wave when the city is cleared and grants bonus time", () => {
    const g = newGame(1, { level: levelConfig(1) });
    g.headStart.ms = 0;
    g.taken = g.taken.map(() => 1);
    const before = g.timeLeft;

    const events = stepGame(g, 0.016);
    expect(events.waveUp).toBe(true);
    expect(g.wave).toBe(2);
    expect(g.taken.every((value) => value === 0)).toBe(true);
    expect(g.timeLeft).toBeGreaterThan(before);
  });

  it("ends the level at the time limit", () => {
    const g = newGame(1, { level: levelConfig(1) });
    g.timeLeft = 10;

    const events = stepGame(g, 0.05);
    expect(events.over).toBe(true);
    expect(g.phase).toBe("over");
    expect(g.cleared).toBe(false);
  });

  it("clears the level when the target score is reached", () => {
    const level = levelConfig(1);
    const g = newGame(level.seed, { level });
    g.headStart = { first: 0, ms: 1000 };
    const me = requireHole(g);
    me.score = level.target - 5;
    me.r = radiusFor(me.score);
    g.objs = [
      { x: me.x, y: me.y, r: 8, score: 10, type: "hydrant" },
      { x: me.x + 500, y: me.y, r: 42, score: 150, type: "house" },
    ];
    g.taken = [0, 0];

    const events = stepGame(g, 0.016);
    expect(events.cleared).toBe(true);
    expect(g.phase).toBe("over");
    expect(g.cleared).toBe(true);
  });

  it("ranks holes by score with stable ties", () => {
    const holes = [
      { x: 0, y: 0, r: 16, score: 10 },
      { x: 0, y: 0, r: 16, score: 40 },
      { x: 0, y: 0, r: 16, score: 40 },
      { x: 0, y: 0, r: 16, score: 5 },
    ];
    expect(rankHoles(holes)).toEqual([1, 2, 0, 3]);
  });

  it("keeps bots deterministic for a fixed seed", () => {
    const run = (): number[] => {
      const g = newGame(42, { level: levelConfig(1) });
      g.headStart.ms = 0;
      for (let i = 0; i < 120; i += 1) stepGame(g, 0.05);
      return g.holes.flatMap((hole) => [Math.round(hole.x), Math.round(hole.y), Math.round(hole.score)]);
    };
    expect(run()).toEqual(run());
  });

  it("builds a clean arena for sampled campaign levels", () => {
    for (const index of [1, 50, 100, 101, 137]) {
      const level = levelConfig(index);
      const g = newGame(level.seed, { level, levelNumber: index });
      expect(g.level).toBe(index);
      expect(g.target).toBe(level.target);
      expect(g.worldW).toBe(level.arena[0]);
      expect(g.worldH).toBe(level.arena[1]);
      expect(g.holes).toHaveLength(4);
      expect(g.objs.length).toBeGreaterThan(0);
      expect(g.taken).toHaveLength(g.objs.length);
    }
  });
});
