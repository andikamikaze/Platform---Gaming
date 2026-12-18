import { describe, expect, it } from "vitest";
import {
  FRAME_MS,
  MAX_SPEED,
  MotorcycleRun,
  PLAYER_MAX,
  PLAYER_MIN,
  PLAYER_W,
  STEER_MAX,
  botTargetX,
  clamp,
  createRunState,
  emptyCheats,
  hitsObstacle,
  isLevelSolvable,
  levelProblems,
  levelSeed,
  mulberry32,
  partnerChance,
  runSpeed,
  simulateLevel,
  spawnEntity,
  spawnIntervalMs,
  spawnPartner,
  touchesCoin,
  validateLevel,
} from "./logic";
import { endlessLevel, levelConfig } from "./levels";

describe("motorcycle-simulator core helpers", () => {
  it("keeps the seeded RNG deterministic", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    const c = mulberry32(1235);
    const seqA = Array.from({ length: 8 }, () => a());
    const seqB = Array.from({ length: 8 }, () => b());
    const seqC = Array.from({ length: 8 }, () => c());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
    for (const value of seqA) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("derives stable, distinct level seeds", () => {
    expect(levelSeed(1)).toBe(levelSeed(1));
    expect(levelSeed(1)).not.toBe(levelSeed(2));
    expect(levelSeed(1)).not.toBe(0);
    expect(Number.isInteger(levelSeed(100))).toBe(true);
  });

  it("ports the legacy speed and spawn curves", () => {
    const level = levelConfig(1);
    expect(runSpeed(level, 0)).toBeCloseTo(4.25, 10);
    expect(spawnIntervalMs(4.25, level)).toBeCloseTo(10000 / (4.25 * 0.7), 10);
    expect(runSpeed(level, 100000)).toBe(MAX_SPEED);
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-5, 0, 3)).toBe(0);
  });
});

describe("motorcycle-simulator road spawner", () => {
  it("spawns deterministically inside the corridor and always leaves a gap", () => {
    const level = levelConfig(1);
    const first = createRunState(level);
    const second = createRunState(level);
    for (let index = 0; index < 200; index += 1) {
      spawnEntity(first, level);
      spawnEntity(second, level);
    }
    expect(first.obstacles).toEqual(second.obstacles);
    expect(first.coins).toEqual(second.coins);
    expect(first.safeX).toBeGreaterThanOrEqual(PLAYER_MIN + 45);
    expect(first.safeX).toBeLessThanOrEqual(PLAYER_MAX - 45);
    expect(first.obstacles.length).toBeGreaterThan(0);
    expect(first.coins.length).toBeGreaterThan(0);

    const check = createRunState(level);
    for (let index = 0; index < 300; index += 1) {
      const obstacleCount = check.obstacles.length;
      const coinCount = check.coins.length;
      spawnEntity(check, level);
      // Only the obstacle just spawned is placed against the current corridor;
      // older obstacles drift relative to it on purpose (that is the dodge).
      for (const obstacle of check.obstacles.slice(obstacleCount)) {
        expect(obstacle.x).toBeGreaterThanOrEqual(PLAYER_MIN);
        expect(obstacle.x).toBeLessThanOrEqual(PLAYER_MAX);
        expect(obstacle.w).toBe(40);
        expect(obstacle.h).toBe(40);
        // The safe corridor is never blocked: the bike at safeX fits either side.
        expect(
          obstacle.x >= check.safeX + PLAYER_W || obstacle.x + obstacle.w <= check.safeX,
          `obstacle ${obstacle.x} blocks safe corridor ${check.safeX}`,
        ).toBe(true);
      }
      for (const coin of check.coins.slice(coinCount)) {
        expect(coin.x).toBeGreaterThanOrEqual(PLAYER_MIN);
        expect(coin.x).toBeLessThanOrEqual(PLAYER_MAX);
        expect(coin.r).toBe(15);
      }
    }
  });

  it("detects bike collisions with obstacles and coins", () => {
    expect(hitsObstacle(300, { x: 310, y: 450, w: 40, h: 40 })).toBe(true);
    expect(hitsObstacle(280, { x: 310, y: 450, w: 40, h: 40 })).toBe(false);
    expect(hitsObstacle(300, { x: 340, y: 30, w: 40, h: 40 })).toBe(false);
    expect(touchesCoin(300, { x: 300, y: 450, r: 15 })).toBe(true);
    expect(touchesCoin(200, { x: 300, y: 450, r: 15 })).toBe(false);
  });

  it("steers the reference bot around threats and toward coins", () => {
    const base = { x: 400, obstacles: [], coins: [] };
    expect(botTargetX(base)).toBe(400);
    expect(botTargetX({ ...base, coins: [{ x: 500, y: 470, r: 15 }] })).toBe(500);

    const obstacle = { x: 390, y: 470, w: 40, h: 40 };
    // Inside the obstacle span: more room on the right, so steer right of it.
    expect(botTargetX({ ...base, obstacles: [obstacle] })).toBe(442);
    // Inside the obstacle span: more room on the left, so steer left of it.
    expect(botTargetX({ ...base, x: 570, obstacles: [{ ...obstacle, x: 560 }] })).toBe(518);
    // Already on the safe side: a coin on that side is still worth taking.
    expect(
      botTargetX({ ...base, x: 300, obstacles: [obstacle], coins: [{ x: 340, y: 470, r: 15 }] }),
    ).toBe(340);
  });
});

describe("motorcycle-simulator reference simulation", () => {
  it("reaches the target and survives on sampled campaign levels", () => {
    for (const index of [1, 25, 50, 75, 100]) {
      const level = levelConfig(index);
      const reach = simulateLevel(level, { stopAtTarget: true });
      expect(reach.targetReached, `level ${index}`).toBe(true);
      expect(reach.survived, `level ${index}`).toBe(true);

      const full = simulateLevel(level, { stopAtTarget: false });
      expect(full.survived, `level ${index}`).toBe(true);
      if (level.par > 0) {
        expect(full.score, `level ${index} par`).toBeGreaterThanOrEqual(level.par - 2);
        expect(level.target.score, `level ${index} target below par`).toBeLessThan(level.par);
      }
    }
  });

  it("is deterministic for the same level", () => {
    expect(simulateLevel(levelConfig(7))).toEqual(simulateLevel(levelConfig(7)));
  });

  it("validates the legacy level table and rejects broken data", () => {
    const level = levelConfig(1);
    const report = validateLevel(level);
    expect(report.issues).toEqual([]);
    expect(report.reach.targetReached).toBe(true);
    expect(report.full.survived).toBe(true);
    expect(isLevelSolvable(level)).toBe(true);

    const broken = {
      ...level,
      name: "",
      target: { score: 0 },
      timeLimitSec: 0,
      traffic: 99,
      speedMul: 0,
      mods: { coinChance: 2 },
      seed: 0,
      par: -1,
    };
    expect(levelProblems(broken).length).toBeGreaterThan(5);
    expect(isLevelSolvable(broken)).toBe(false);
  });
});

describe("motorcycle-simulator live run", () => {
  it("starts from the legacy initial state", () => {
    const run = new MotorcycleRun(levelConfig(1));
    expect(run.x).toBe(480);
    expect(run.safeX).toBe(480);
    expect(run.score).toBe(0);
    expect(run.speed).toBeCloseTo(4.25, 10);
    expect(run.timeLeftMs).toBe(18000);
    expect(run.target).toBe(40);
    expect(run.over).toBe(false);
  });

  it("collects coins for +10 score", () => {
    const run = new MotorcycleRun(levelConfig(1));
    run.coins.push({ x: run.x, y: 450, r: 15 });
    run.step(0);
    expect(run.coins).toHaveLength(0);
    expect(run.score).toBeCloseTo(10.1, 10);
  });

  it("crashes into an obstacle unless invincible", () => {
    const run = new MotorcycleRun(levelConfig(1));
    run.obstacles.push({ x: run.x, y: 450, w: 40, h: 40 });
    run.step(0);
    expect(run.over).toBe(true);
    expect(run.cleared).toBe(false);
    expect(run.failed).toBe("crash");

    const safe = new MotorcycleRun(levelConfig(1));
    safe.obstacles.push({ x: safe.x, y: 450, w: 40, h: 40 });
    safe.step(0, { ...emptyCheats(), invincible: true });
    expect(safe.over).toBe(false);
    expect(safe.failed).toBeNull();
  });

  it("fails when the timer runs out", () => {
    const run = new MotorcycleRun(levelConfig(1));
    run.timeLeftMs = FRAME_MS;
    run.step(0);
    expect(run.over).toBe(true);
    expect(run.cleared).toBe(false);
    expect(run.failed).toBe("time");
    expect(run.timeLeftSec).toBe(0);
  });

  it("clears the mission at the target score", () => {
    const run = new MotorcycleRun(levelConfig(1));
    run.score = run.target - 0.05;
    run.step(0);
    expect(run.over).toBe(true);
    expect(run.cleared).toBe(true);
    expect(run.failed).toBeNull();
    expect(run.progress).toBe(1);
  });

  it("lets the autopilot clear level 1", () => {
    const run = new MotorcycleRun(levelConfig(1));
    const cheats = { ...emptyCheats(), auto: true };
    let steps = 0;
    while (!run.over && steps < 2000) {
      run.step(0, cheats);
      steps += 1;
    }
    expect(run.over).toBe(true);
    expect(run.cleared, `autopilot ended at ${Math.round(run.score)}`).toBe(true);
  });

  it("spawns less traffic with the slow-traffic cheat", () => {
    // A huge target and time limit keep the run alive for the whole window.
    const level = { ...levelConfig(1), target: { score: 100000 }, timeLimitSec: 100 };
    const normal = new MotorcycleRun(level);
    const slow = new MotorcycleRun(level);
    const fastCheats = { ...emptyCheats(), invincible: true };
    const slowCheats = { ...emptyCheats(), invincible: true, slow: true };
    for (let step = 0; step < 900; step += 1) {
      normal.step(0, fastCheats);
      slow.step(0, slowCheats);
    }
    expect(normal.spawned).toBeGreaterThan(1);
    expect(slow.spawned).toBeLessThan(normal.spawned);
  });
});

describe("motorcycle-simulator riding feel", () => {
  it("carries momentum through a turn instead of teleporting", () => {
    const run = new MotorcycleRun(levelConfig(1));
    const start = run.x;
    run.step(1);
    const firstStep = run.x - start;
    expect(firstStep).toBeGreaterThan(0);
    expect(firstStep).toBeLessThan(2.5);

    for (let index = 0; index < 20; index += 1) run.step(1);
    expect(run.vx).toBeGreaterThan(firstStep);
    expect(run.vx).toBeLessThanOrEqual(STEER_MAX);

    const beforeRelease = run.x;
    run.step(0);
    expect(run.x).toBeGreaterThan(beforeRelease); // still sliding after release
    for (let index = 0; index < 60; index += 1) run.step(0);
    expect(Math.abs(run.vx)).toBeLessThan(0.2);
  });

  it("raises speed with throttle and lowers it with the brake", () => {
    const level = { ...levelConfig(1), target: { score: 100000 }, timeLimitSec: 100 };
    const cruise = new MotorcycleRun(level);
    const brake = new MotorcycleRun(level);
    const boost = new MotorcycleRun(level);
    for (let index = 0; index < 90; index += 1) {
      cruise.step(0);
      brake.step(0, emptyCheats(), -1);
      boost.step(0, emptyCheats(), 1);
    }
    expect(brake.speed).toBeLessThan(cruise.speed);
    expect(boost.speed).toBeGreaterThan(cruise.speed);
    // Braking also slows the score trickle: speed is a risk/reward lever.
    expect(brake.score).toBeLessThan(cruise.score);
  });

  it("pairs traffic on busy levels without closing the gap", () => {
    expect(partnerChance(0.7)).toBe(0);
    expect(partnerChance(1.66)).toBeGreaterThan(0.2);

    const level = levelConfig(100);
    const state = createRunState(level);
    let pairs = 0;
    for (let index = 0; index < 400; index += 1) {
      state.obstacles = [];
      spawnEntity(state, level);
      const lead = state.obstacles[0];
      if (!lead) continue;
      const partner = spawnPartner(state, level);
      if (!partner) continue;
      pairs += 1;
      const left = Math.min(lead.x, partner.x);
      const right = Math.max(lead.x, partner.x);
      expect(right - (left + 40)).toBeGreaterThanOrEqual(PLAYER_W + 10);
    }
    expect(pairs).toBeGreaterThan(0);
  });
});

describe("motorcycle-simulator endless generator", () => {
  it("ports the legacy endless curve deterministically", () => {
    const first = endlessLevel(101);
    expect(endlessLevel(101)).toEqual(first);
    expect(first.endless).toBe(true);
    expect(first.name).toBe("Endless 1 · Tier 1");
    expect(first.target.score).toBe(495);
    expect(first.traffic).toBeCloseTo(1.62, 10);
    expect(first.speedMul).toBeCloseTo(1.42, 10);
    expect(first.seed).toBe(levelSeed(101));

    const tier2 = endlessLevel(111);
    expect(tier2.traffic).toBeGreaterThan(first.traffic);
    expect(tier2.timeLimitSec).toBeGreaterThan(first.timeLimitSec);
    expect(endlessLevel(5000).timeLimitSec).toBeLessThanOrEqual(120);
    expect(levelConfig(101).endless).toBe(true);
  });
});
