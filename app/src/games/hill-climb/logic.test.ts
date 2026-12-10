import { describe, expect, it } from "vitest";
import {
  G,
  PICK_R,
  STEP_DT,
  UPGRADES,
  angDiff,
  armorTolerance,
  clamp,
  createRace,
  driverThink,
  emptyCheats,
  emptyUpgrades,
  engineStats,
  formatSeconds,
  fuelCap,
  isLevelSolvable,
  levelProblems,
  makeTrack,
  mulberry32,
  projectSpeed,
  simulateRide,
  stepCar,
  stepGround,
  upgradeCost,
  upgradeValue,
} from "./logic";
import { generateEndlessLevel, hillClimbCampaign, levelConfig } from "./levels";

const track = (index: number) => makeTrack(levelConfig(index));

describe("hill-climb seeded RNG", () => {
  it("is deterministic and stays in [0, 1)", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let i = 0; i < 20; i += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("hill-climb terrain", () => {
  it("builds the same track for the same level", () => {
    const first = track(7);
    const second = track(7);
    expect(first.heights).toEqual(second.heights);
    expect(first.items).toEqual(second.items);
    expect(first.len).toBe(3185);
  });

  it("keeps the ground continuous and inside the legacy height band", () => {
    const world = track(1);
    let previous = world.groundY(0);
    for (let x = 0; x <= world.len; x += 7) {
      const y = world.groundY(x);
      expect(Number.isFinite(y)).toBe(true);
      expect(Math.abs(y - previous)).toBeLessThan(40);
      previous = y;
    }
  });

  it("spawns coins and cans inside the track", () => {
    for (const index of [1, 50, 100]) {
      const world = track(index);
      expect(world.items.some((item) => item.kind === "coin")).toBe(true);
      expect(world.items.some((item) => item.kind === "can")).toBe(true);
      for (const item of world.items) {
        expect(item.x).toBeGreaterThan(0);
        expect(item.x).toBeLessThan(world.len);
      }
    }
  });

  it("generates endless tracks deterministically past level 100", () => {
    const first = generateEndlessLevel(101);
    const second = generateEndlessLevel(101);
    expect(first).toEqual(second);
    expect(first.seed).toBe(((101 * 2654435761) ^ 0x9e3779b9) >>> 0);
    expect(first.len).toBe(8345);
    expect(first.endless).toBe(true);
    expect(levelProblems(first)).toEqual([]);
  });
});

describe("hill-climb physics", () => {
  const stats = engineStats(emptyUpgrades());

  it("accelerates with gas, brakes, and caps at the engine top speed", () => {
    let speed = 0;
    for (let i = 0; i < 240; i += 1) speed = stepGround(speed, true, false, STEP_DT, stats, 0, false);
    expect(speed).toBeGreaterThan(150);
    expect(speed).toBeLessThanOrEqual(stats.max);
    const braked = stepGround(speed, false, true, STEP_DT, stats, 0, false);
    expect(braked).toBeLessThan(speed);
    expect(stepGround(-500, false, false, STEP_DT, stats, 0, false)).toBeGreaterThanOrEqual(-80);
  });

  it("slows down uphill and speeds up downhill", () => {
    // Screen coordinates: negative slope means the ground rises to the right.
    const uphill = stepGround(100, false, false, STEP_DT, stats, -0.6, false);
    const downhill = stepGround(100, false, false, STEP_DT, stats, 0.6, false);
    expect(uphill).toBeLessThan(downhill);
  });

  it("projects air velocity onto the landing slope", () => {
    expect(projectSpeed(10, 0, 0)).toBeCloseTo(10);
    expect(projectSpeed(0, 10, Math.PI / 2)).toBeCloseTo(10);
  });

  it("drives the player car forward under throttle", () => {
    const world = createRace(track(1));
    const car = world.cars[0];
    car.rel = true;
    const startX = car.x;
    for (let i = 0; i < 120; i += 1) stepCar(world, 0, STEP_DT, { gas: true, brake: false });
    expect(car.x).toBeGreaterThan(startX + 50);
    expect(car.fuel).toBeLessThan(fuelCap(emptyUpgrades()));
  });

  it("stuns a badly angled landing unless noCrash is on", () => {
    const crashWorld = createRace(track(2));
    const crashCar = crashWorld.cars[0];
    crashCar.rel = true;
    crashCar.air = true;
    crashCar.x = 120;
    crashCar.y = crashWorld.track.groundY(120) - 80;
    crashCar.vy = 180;
    crashCar.a = 85;
    for (let i = 0; i < 60 && crashCar.stun === 0; i += 1) {
      stepCar(crashWorld, 0, STEP_DT, { gas: false, brake: false });
    }
    expect(crashCar.stun).toBeGreaterThan(0);
    expect(crashWorld.events.some((event) => event.type === "crash")).toBe(true);

    const safeWorld = createRace(track(2), { cheats: { noCrash: true } });
    const safeCar = safeWorld.cars[0];
    safeCar.rel = true;
    safeCar.air = true;
    safeCar.x = 120;
    safeCar.y = safeWorld.track.groundY(120) - 80;
    safeCar.vy = 180;
    safeCar.a = 85;
    for (let i = 0; i < 60 && safeCar.air; i += 1) {
      stepCar(safeWorld, 0, STEP_DT, { gas: false, brake: false });
    }
    expect(safeCar.stun).toBe(0);
    expect(safeCar.air).toBe(false);
  });

  it("collects coins and refills from cans", () => {
    const world = createRace(track(5));
    const car = world.cars[0];
    car.rel = true;
    const coinIndex = world.track.items.findIndex((item) => item.kind === "coin");
    const coin = world.track.items[coinIndex];
    expect(coin).toBeDefined();
    car.air = true;
    car.x = coin?.x ?? 0;
    car.y = coin?.y ?? 0;
    stepCar(world, 0, STEP_DT, { gas: false, brake: false });
    expect(world.got.has(coinIndex)).toBe(true);
    expect(world.coins[0]).toBe(1);
    expect(world.events.some((event) => event.type === "coin")).toBe(true);

    const canIndex = world.track.items.findIndex((item) => item.kind === "can");
    const can = world.track.items[canIndex];
    expect(can).toBeDefined();
    car.fuel = 10;
    car.air = true;
    car.x = can?.x ?? 0;
    car.y = can?.y ?? 0;
    stepCar(world, 0, STEP_DT, { gas: false, brake: false });
    expect(world.got.has(canIndex)).toBe(true);
    expect(car.fuel).toBeGreaterThan(10);
  });

  it("crosses the finish line and reports it", () => {
    const world = createRace(track(3));
    const car = world.cars[0];
    car.rel = true;
    car.x = world.track.len - 1;
    car.s = 120;
    for (let i = 0; i < 30 && !car.fin; i += 1) {
      stepCar(world, 0, STEP_DT, { gas: true, brake: false });
    }
    expect(car.fin).toBe(true);
    expect(world.events.some((event) => event.type === "finish")).toBe(true);
  });
});

describe("hill-climb bot", () => {
  it("keeps the throttle open on easy ground", () => {
    const world = createRace(track(1));
    const bot = world.cars[1];
    bot.rel = true;
    expect(driverThink(world, 1, 0.8).gas).toBe(true);
  });

  it("finishes the legacy first track with the perfect rider", () => {
    const run = simulateRide(track(1));
    expect(run.finished).toBe(true);
    expect(run.x).toBeGreaterThanOrEqual(track(1).len);
  });

  it("is solvable on a sample across the campaign", () => {
    for (const index of [1, 10, 25, 50, 75, 100, 101, 150]) {
      const level = levelConfig(index);
      expect(levelProblems(level), `level ${index}`).toEqual([]);
      expect(isLevelSolvable(level), `level ${index}`).toBe(true);
    }
  }, 60_000);
});

describe("hill-climb upgrades and validation", () => {
  it("exposes the legacy upgrade tables", () => {
    expect(UPGRADES.engine.max).toEqual([230, 265, 300, 340]);
    expect(upgradeValue(UPGRADES.engine.max, 2)).toBe(300);
    expect(upgradeValue(UPGRADES.engine.max, 99)).toBe(340);
    expect(upgradeCost("engine", 1)).toBe(18);
    expect(upgradeCost("engine", 3)).toBe(75);
    expect(fuelCap({ engine: 0, tank: 2, armor: 0 })).toBe(165);
    expect(armorTolerance({ engine: 0, tank: 0, armor: 3 })).toBe(75);
  });

  it("rejects malformed level definitions", () => {
    const broken = { ...levelConfig(1), name: " ", seed: -1, len: 10, seg: 5, slope: 9, targetTime: 0, bot: 2, weather: "snow" as never, coinEvery: 1, canEvery: 1 };
    const problems = levelProblems(broken);
    expect(problems.length).toBeGreaterThan(5);
    expect(isLevelSolvable(broken)).toBe(false);
  });

  it("keeps the legacy campaign table intact", () => {
    expect(hillClimbCampaign.levels).toHaveLength(100);
    const first = hillClimbCampaign.levels[0];
    expect(first?.id).toBe("hill-climb-001");
    expect(first?.data.name).toBe("Green Hills 1");
    expect(first?.data.seed).toBe(2654435761);
    expect(first?.data.len).toBe(2855);
    const last = hillClimbCampaign.levels[99];
    expect(last?.id).toBe("hill-climb-100");
    expect(last?.data.name).toBe("Golden Run 5");
    expect(last?.data.seed).toBe(3450571044);
  });

  it("formats times like the legacy HUD", () => {
    expect(formatSeconds(12.34)).toBe("12.3s");
    expect(formatSeconds(Number.NaN)).toBe("\u2013");
  });

  it("clamps and wraps angles", () => {
    expect(clamp(12, 0, 10)).toBe(10);
    expect(angDiff(350)).toBe(-10);
    expect(angDiff(-350)).toBe(10);
    expect(angDiff(180)).toBe(-180);
  });

  it("uses the legacy gravity constant", () => {
    expect(G).toBe(620);
    expect(PICK_R).toBe(26);
    expect(emptyCheats().turbo).toBe(false);
  });
});
