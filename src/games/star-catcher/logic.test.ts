import { describe, expect, it } from "vitest";
import {
  ACCEL,
  ARENA_H,
  ARENA_W,
  FIRE_COOLDOWN_MS,
  HEALTH,
  MAX_SPEED,
  NO_INPUT,
  type LevelConfig,
  createMatch,
  createSeededRandom,
  freshShip,
  levelProblems,
  levelSolvable,
  makeLevel,
  physics,
  spawnAsteroid,
  spawnInterval,
  spawnStar,
  stepMatch,
} from "./logic";
import { endlessSeed, levelConfig } from "./levels";

const mission: LevelConfig = {
  target: 10,
  timeMs: 40000,
  spawnStart: 1200,
  spawnFloor: 600,
  ramp: 20,
  speedMul: 1,
  maxAsts: 8,
  mix: [25, 25, 25, 25],
};

describe("star-catcher rules", () => {
  it("keeps the legacy spawn cadence inside its floor", () => {
    expect(spawnInterval(mission, 0)).toBe(1200);
    expect(spawnInterval(mission, 10_000)).toBe(1000);
    expect(spawnInterval(mission, 60_000)).toBe(600);
  });

  it("rejects missions outside the safety envelope", () => {
    expect(levelSolvable(mission)).toBe(true);
    expect(levelSolvable({ ...mission, target: 21 })).toBe(false);
    expect(levelSolvable({ ...mission, timeMs: 1000 })).toBe(false);
    expect(levelSolvable({ ...mission, spawnFloor: 400 })).toBe(false);
    expect(levelSolvable({ ...mission, maxAsts: 15 })).toBe(false);
    expect(levelSolvable({ ...mission, speedMul: 1.2 })).toBe(false);
  });

  it("generates the endless campaign deterministically inside the envelope", () => {
    for (const index of [101, 102, 150, 500, 9999]) {
      const first = makeLevel(index, endlessSeed(index));
      const second = makeLevel(index, endlessSeed(index));
      expect(first).toEqual(second);
      expect(levelSolvable(first), `level ${index}`).toBe(true);
    }
  });

  it("spawns stars away from ships, stars and asteroids", () => {
    const avoid = [{ x: 400, y: 260 }];
    for (let seed = 0; seed < 12; seed += 1) {
      const point = spawnStar(createSeededRandom(seed), ARENA_W, ARENA_H, avoid);
      expect(point.x).toBeGreaterThanOrEqual(50);
      expect(point.x).toBeLessThanOrEqual(ARENA_W - 50);
      expect(point.y).toBeGreaterThanOrEqual(50);
      expect(point.y).toBeLessThanOrEqual(ARENA_H - 50);
      expect(Math.hypot(point.x - 400, point.y - 260)).toBeGreaterThanOrEqual(130);
    }
  });

  it("spawns every asteroid kind deterministically", () => {
    const kinds = new Set<string>();
    for (let seed = 0; seed < 40; seed += 1) {
      const first = spawnAsteroid(createSeededRandom(seed), ARENA_W, ARENA_H, mission);
      const second = spawnAsteroid(createSeededRandom(seed), ARENA_W, ARENA_H, mission);
      expect(first).toEqual(second);
      kinds.add(first.kind);
      if (first.kind === "comet") expect(first.pts).toHaveLength(0);
      else expect(first.pts.length).toBeGreaterThan(0);
    }
    expect(kinds).toEqual(new Set(["rock", "ice", "iron", "comet"]));
  });

  it("steers the rocket with the legacy physics and clamps it to the arena", () => {
    const ship = freshShip(ARENA_W / 2, ARENA_H / 2);
    physics(ship, 1, 0, 0.1, ACCEL, MAX_SPEED);
    expect(ship.vx).toBeGreaterThan(0);
    expect(ship.vy).toBe(0);
    expect(ship.tAng).toBeCloseTo(0);
    expect(ship.x).toBeGreaterThan(ARENA_W / 2);

    const edge = freshShip(ARENA_W - 16, ARENA_H / 2);
    edge.vx = 1000;
    physics(edge, 0, 0, 0.1, ACCEL, MAX_SPEED);
    expect(edge.x).toBe(ARENA_W - 16);
  });

  it("starts the mission after the countdown", () => {
    const st = createMatch({ levelIndex: 1, level: levelConfig(1), mode: "solo", seed: 7 });
    expect(st.phase).toBe("count");
    stepMatch(st, 1.5, NO_INPUT);
    expect(st.phase).toBe("play");
    expect(st.gt).toBe(0);
  });

  it("boosts acceleration, drains energy and refills when released", () => {
    const run = (boost: boolean) => {
      const st = createMatch({ levelIndex: 1, level: levelConfig(1), mode: "solo", seed: 7 });
      st.phase = "play";
      const ship = st.ships[0]!;
      const input = { ...NO_INPUT, aim: { x: ARENA_W, y: ship.y }, boost };
      for (let i = 0; i < 20; i += 1) stepMatch(st, 1 / 60, input);
      return { st, ship };
    };
    const plain = run(false).ship;
    const { st, ship: boosted } = run(true);
    expect(boosted.boost).toBeLessThan(1);
    expect(boosted.vx).toBeGreaterThan(plain.vx);

    const drained = boosted.boost;
    for (let i = 0; i < 20; i += 1) stepMatch(st, 1 / 60, NO_INPUT);
    expect(boosted.boost).toBeGreaterThan(drained);
  });

  it("fires on cooldown from the rocket nose", () => {
    const st = createMatch({ levelIndex: 1, level: levelConfig(1), mode: "solo", seed: 7 });
    st.phase = "play";
    stepMatch(st, 1 / 60, { ...NO_INPUT, fire: true });
    expect(st.bullets).toHaveLength(1);
    stepMatch(st, 1 / 60, { ...NO_INPUT, fire: true });
    expect(st.bullets).toHaveLength(1);

    const steps = Math.ceil(FIRE_COOLDOWN_MS / (1000 / 60)) + 1;
    for (let i = 0; i < steps; i += 1) stepMatch(st, 1 / 60, { ...NO_INPUT, fire: true });
    expect(st.bullets.length).toBeGreaterThan(1);
  });

  it("aims bullets at the pointer instead of the ship facing", () => {
    const st = createMatch({ levelIndex: 1, level: levelConfig(1), mode: "solo", seed: 7 });
    st.phase = "play";
    const ship = st.ships[0]!;
    // The rocket starts facing up; aiming right must win over the facing.
    expect(ship.ang).toBeCloseTo(-Math.PI / 2);
    stepMatch(st, 1 / 60, { ...NO_INPUT, aim: { x: ship.x + 200, y: ship.y }, fire: true });
    const bullet = st.bullets[0]!;
    expect(bullet.vx).toBeGreaterThan(0);
    expect(Math.abs(bullet.vy)).toBeLessThan(1e-6);
  });

  it("breaks asteroids with bullets without scoring, iron takes two hits", () => {
    const st = createMatch({ levelIndex: 1, level: levelConfig(1), mode: "solo", seed: 7 });
    st.phase = "play";
    const ship = st.ships[0]!;
    const ast = spawnAsteroid(createSeededRandom(3), ARENA_W, ARENA_H, mission);
    ast.id = st.nextId++;
    ast.kind = "iron";
    ast.hp = 2;
    ast.r = 16;
    ast.vx = 0;
    ast.vy = 0;
    ast.x = ship.x;
    ast.y = ship.y - 60;
    st.asts.push(ast);
    const score = st.score;

    for (let i = 0; i < 10; i += 1) stepMatch(st, 1 / 60, { ...NO_INPUT, fire: true });
    expect(st.asts).toHaveLength(1);
    expect(ast.hp).toBe(1);

    for (let i = 0; i < 25; i += 1) stepMatch(st, 1 / 60, { ...NO_INPUT, fire: true });
    expect(st.asts).toHaveLength(0);
    expect(st.score).toBe(score);
  });

  it("sets up a two-ship race with a longer countdown", () => {
    const st = createMatch({ levelIndex: 1, level: levelConfig(1), mode: "duel", seed: 11 });
    expect(st.race).toBe(true);
    expect(st.ships).toHaveLength(2);
    expect(st.countT).toBe(3200);
    expect([0, 1]).toContain(st.first);
  });

  it("ends the solo round when the timer runs out", () => {
    const st = createMatch({ levelIndex: 1, level: levelConfig(1), mode: "solo", seed: 7 });
    st.phase = "play";
    st.cfg.timeMs = 100;
    stepMatch(st, 0.2, NO_INPUT);
    expect(st.phase).toBe("over");
    expect(st.result?.kind).toBe("over");
    if (st.result?.kind === "over") expect(st.result.reason).toContain("Time ran out");
  });

  it("collects a star on contact and respawns it", () => {
    const st = createMatch({ levelIndex: 1, level: levelConfig(1), mode: "solo", seed: 7 });
    st.phase = "play";
    st.gt = 0;
    st.nextSpawn = 1e9;
    const ship = st.ships[0];
    if (!ship) throw new Error("missing ship");
    ship.x = 200;
    ship.y = 200;
    st.stars[0] = { id: 99, x: 200, y: 200 };
    stepMatch(st, 1 / 60, NO_INPUT);
    expect(ship.stars).toBe(1);
    expect(st.stars[0]?.id).not.toBe(99);
  });

  it("clears the mission when the star target is reached", () => {
    const st = createMatch({ levelIndex: 1, level: levelConfig(1), mode: "solo", seed: 7 });
    st.phase = "play";
    st.gt = 0;
    st.nextSpawn = 1e9;
    const ship = st.ships[0];
    if (!ship) throw new Error("missing ship");
    ship.x = 300;
    ship.y = 300;
    ship.stars = st.cfg.target - 1;
    st.stars[0] = { id: 5, x: 300, y: 300 };
    stepMatch(st, 1 / 60, NO_INPUT);
    expect(st.phase).toBe("clear");
    expect(st.result?.kind).toBe("clear");
    if (st.result?.kind === "clear") expect(st.result.gained).toBeGreaterThan(0);
  });

  it("damages the hull on asteroid contact, then grants invulnerability", () => {
    const st = createMatch({ levelIndex: 1, level: levelConfig(1), mode: "solo", seed: 7 });
    st.phase = "play";
    st.gt = 1000;
    st.nextSpawn = 1e9;
    const ship = st.ships[0];
    if (!ship) throw new Error("missing ship");

    const first = spawnAsteroid(createSeededRandom(1), ARENA_W, ARENA_H, st.cfg);
    first.id = 900;
    first.x = ship.x;
    first.y = ship.y;
    first.vx = 0;
    first.vy = 0;
    st.asts.push(first);
    stepMatch(st, 1 / 60, NO_INPUT);
    expect(ship.hp).toBe(HEALTH - 1);
    expect(ship.inv).toBeGreaterThan(st.gt);

    const second = spawnAsteroid(createSeededRandom(2), ARENA_W, ARENA_H, st.cfg);
    second.id = 901;
    second.x = ship.x;
    second.y = ship.y;
    second.vx = 0;
    second.vy = 0;
    st.asts.push(second);
    stepMatch(st, 1 / 60, NO_INPUT);
    expect(ship.hp).toBe(HEALTH - 1);
  });

  it("ignores collisions in god mode", () => {
    const st = createMatch({ levelIndex: 1, level: levelConfig(1), mode: "solo", seed: 7 });
    st.phase = "play";
    st.gt = 1000;
    st.nextSpawn = 1e9;
    st.cheats.god = true;
    const ship = st.ships[0];
    if (!ship) throw new Error("missing ship");
    const ast = spawnAsteroid(createSeededRandom(3), ARENA_W, ARENA_H, st.cfg);
    ast.id = 902;
    ast.x = ship.x;
    ast.y = ship.y;
    ast.vx = 0;
    ast.vy = 0;
    st.asts.push(ast);
    stepMatch(st, 1 / 60, NO_INPUT);
    expect(ship.hp).toBe(HEALTH);
  });

  it("flags broken mission rows", () => {
    const base = levelConfig(1);
    expect(levelProblems(base)).toEqual([]);
    expect(levelProblems({ ...base, target: 21 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...base, mix: [0, 0, 0, 0] }).length).toBeGreaterThan(0);
  });
});
