import { describe, expect, it } from "vitest";
import {
  BASE_SPEED,
  HIT_RADIUS,
  MAX_SHIP_X,
  MAX_SPEED,
  SHIP_SPEED,
  SHIP_Y,
  VIEW_H,
  type ShipLevelDef,
  type ShipRun,
  botInput,
  configFromDef,
  createCampaignRun,
  isLevelSolvable,
  levelProblems,
  levelSeed,
  modEffects,
  mulberry32,
  simulateReferenceRun,
  spawnCampaignObstacle,
  stepCampaign,
} from "./logic";
import { levelConfig } from "./levels";

function baseDef(): ShipLevelDef {
  return {
    id: 1,
    name: "Test Waters",
    target: { score: 40 },
    timeLimitSec: 30,
    traffic: { spawnSec: 1, coinPct: 30, spreadMin: 0.1, spreadMax: 0.9 },
    speedMul: 1,
    speedRamp: 0.01,
    lives: 3,
    mods: [],
    note: "Test mission.",
  };
}

/** A run with spawning disabled so collision tests stay deterministic. */
function quietRun(level: number = 1): ShipRun {
  const run = createCampaignRun(levelConfig(level), level);
  run.cfg.spawnSec = 999;
  run.obstacles = [];
  return run;
}

describe("ship simulator rules", () => {
  it("keeps the seeded RNG deterministic and level seeds stable", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const first = [a(), a(), a()];
    const second = [b(), b(), b()];
    expect(first).toEqual(second);
    expect(first[0]).not.toBe(mulberry32(43)());
    expect(levelSeed(7)).toBe(levelSeed(7));
    expect(levelSeed(7)).not.toBe(levelSeed(8));
  });

  it("applies the legacy modifier effects", () => {
    expect(modEffects()).toEqual({ coinValue: 20, shipSpeed: SHIP_SPEED, hitRadius: HIT_RADIUS });
    expect(modEffects(["gold"]).coinValue).toBe(30);
    expect(modEffects(["tailwind"]).shipSpeed).toBe(0.92);
    expect(modEffects(["heavy"]).hitRadius).toBe(42);
    expect(modEffects(["gold", "heavy"])).toMatchObject({ coinValue: 30, hitRadius: 42 });
  });

  it("derives run tuning from a level definition", () => {
    const def = baseDef();
    const cfg = configFromDef(def);
    expect(cfg.targetScore).toBe(40);
    expect(cfg.baseSpeed).toBeCloseTo(BASE_SPEED);
    expect(cfg.maxSpeed).toBeCloseTo(Math.min(MAX_SPEED, BASE_SPEED + 0.85));
    expect(cfg.lives).toBe(3);
    expect(createCampaignRun(def, 3).shipX).toBe(0.5);
  });

  it("spawns deterministically, adds survival score and speeds up", () => {
    const first = createCampaignRun(levelConfig(1), 1);
    const second = createCampaignRun(levelConfig(1), 1);
    first.cfg.spawnSec = 999;
    second.cfg.spawnSec = 999;
    for (let i = 0; i < 5; i += 1) {
      spawnCampaignObstacle(first);
      spawnCampaignObstacle(second);
    }
    expect(first.obstacles).toEqual(second.obstacles);
    expect(first.score).toBe(5);
    expect(first.nextObstacleId).toBe(5);
    expect(first.speed).toBeGreaterThan(first.cfg.baseSpeed);
    expect(first.speed).toBeLessThanOrEqual(first.cfg.maxSpeed);
  });

  it("steers the ship and keeps it inside the sea", () => {
    const run = quietRun();
    stepCampaign(run, 0.1, { left: false, right: true });
    expect(run.shipX).toBeCloseTo(0.58);
    stepCampaign(run, 0.1, { left: true, right: false });
    expect(run.shipX).toBeCloseTo(0.5);
    run.shipX = 0.94;
    stepCampaign(run, 0.1, { left: false, right: true });
    expect(run.shipX).toBe(MAX_SHIP_X);
  });

  it("loses a life when a rock hits and ends after the last life", () => {
    const run = quietRun();
    run.obstacles = [{ id: 1, x: run.shipX, y: SHIP_Y / VIEW_H, type: "rock" }];
    stepCampaign(run, 1 / 60);
    expect(run.lives).toBe(2);
    expect(run.obstacles).toHaveLength(0);
    expect(run.isGameOver).toBe(false);

    run.lives = 1;
    run.obstacles = [{ id: 2, x: run.shipX, y: SHIP_Y / VIEW_H, type: "rock" }];
    stepCampaign(run, 1 / 60);
    expect(run.lives).toBe(0);
    expect(run.isGameOver).toBe(true);
  });

  it("collects coins for the level coin value", () => {
    const run = quietRun();
    run.obstacles = [{ id: 1, x: run.shipX, y: SHIP_Y / VIEW_H, type: "coin" }];
    stepCampaign(run, 1 / 60);
    expect(run.score).toBe(20);
    expect(run.coins).toBe(1);

    const gold = quietRun(4);
    gold.obstacles = [{ id: 1, x: gold.shipX, y: SHIP_Y / VIEW_H, type: "coin" }];
    stepCampaign(gold, 1 / 60);
    expect(gold.score).toBe(30);
  });

  it("wins at the target score and loses when the clock expires", () => {
    const win = quietRun();
    win.score = win.cfg.targetScore - 1;
    win.obstacles = [{ id: 1, x: win.shipX, y: SHIP_Y / VIEW_H, type: "coin" }];
    stepCampaign(win, 1 / 60);
    expect(win.isWin).toBe(true);
    expect(win.isGameOver).toBe(false);

    const timeout = quietRun();
    timeout.elapsed = timeout.cfg.timeLimit - 0.001;
    stepCampaign(timeout, 1 / 60);
    expect(timeout.isGameOver).toBe(true);
    expect(timeout.isWin).toBe(false);
  });

  it("ignores the target for reference runs and freezes when paused", () => {
    const run = quietRun();
    run.ignoreTarget = true;
    run.score = run.cfg.targetScore + 10;
    stepCampaign(run, 1 / 60);
    expect(run.isWin).toBe(false);

    const paused = quietRun();
    paused.paused = true;
    const x = paused.shipX;
    stepCampaign(paused, 0.1, { left: false, right: true });
    expect(paused.shipX).toBe(x);
    expect(paused.elapsed).toBe(0);
  });

  it("steers the reference bot away from an imminent rock", () => {
    const run = quietRun();
    run.obstacles = [{ id: 1, x: run.shipX, y: SHIP_Y / VIEW_H - 0.05, type: "rock" }];
    const input = botInput(run);
    expect(input.left || input.right).toBe(true);
    expect(input.left && input.right).toBe(false);
  });

  it("clears the legacy campaign with the reference bot", () => {
    const first = simulateReferenceRun(levelConfig(1), 1);
    const second = simulateReferenceRun(levelConfig(1), 1);
    expect(first).toEqual(second);
    expect(first.cleared).toBe(true);
    expect(first.lives).toBeGreaterThan(0);
    expect(first.score).toBeGreaterThanOrEqual(first.target);
    expect(simulateReferenceRun(levelConfig(100), 100).cleared).toBe(true);
  });

  it("matches the legacy reference-run results exactly", () => {
    /* Fixtures computed with Gaming/ship-simulator.js TEST.simulateReferenceRun. */
    const fixtures = [
      { level: 1, score: 40, target: 40, lives: 3, coins: 1, elapsed: 22 },
      { level: 50, score: 200, target: 200, lives: 3, coins: 8, elapsed: 27.283333333333065 },
      { level: 100, score: 361, target: 350, lives: 3, coins: 14, elapsed: 39.99999999999901 },
      { level: 101, score: 174, target: 160, lives: 3, coins: 7, elapsed: 25.449999999999836 },
    ];
    for (const fixture of fixtures) {
      const label = String(fixture.level);
      const run = simulateReferenceRun(levelConfig(fixture.level), fixture.level);
      expect(run.cleared, label).toBe(true);
      expect(run.score, label).toBe(fixture.score);
      expect(run.target, label).toBe(fixture.target);
      expect(run.lives, label).toBe(fixture.lives);
      expect(run.coins, label).toBe(fixture.coins);
      expect(run.elapsed, label).toBeCloseTo(fixture.elapsed, 9);
    }
  });

  it("reports structural problems and rejects impossible missions", () => {
    expect(levelProblems(baseDef())).toEqual([]);
    const broken: ShipLevelDef = {
      ...baseDef(),
      id: 0,
      name: " ",
      target: { score: 0 },
      timeLimitSec: 5,
      traffic: { spawnSec: 0, coinPct: 150, spreadMin: 0.9, spreadMax: 0.1 },
      speedMul: 0,
      speedRamp: -1,
      lives: 0,
      mods: ["storm" as ShipLevelDef["mods"][number]],
    };
    expect(levelProblems(broken).length).toBeGreaterThan(5);

    const impossible: ShipLevelDef = {
      ...baseDef(),
      target: { score: 100000 },
      timeLimitSec: 10,
    };
    expect(simulateReferenceRun(impossible, 1).cleared).toBe(false);
    expect(isLevelSolvable(impossible)).toBe(false);
    expect(isLevelSolvable(levelConfig(1))).toBe(true);
  });
});
