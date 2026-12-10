import { describe, expect, it } from "vitest";
import {
  BASE_CY,
  type Car,
  LaneRushRun,
  RIDES,
  STEP_SECONDS,
  TRAFFIC,
  analyseSafeLine,
  clamp,
  laneX,
  levelProblems,
  mulberry32,
  rideById,
  rowSpacing,
  simulateLevel,
  speedAt,
} from "./logic";
import { levelConfig } from "./levels";

function makeCar(overrides: Partial<Car> = {}): Car {
  return {
    id: 1,
    lane: 1,
    d: 0,
    row: 0,
    f: 0.5,
    t: 0,
    dir: 1,
    col: "#94a3b8",
    v: 0,
    hx: 0,
    hit: null,
    ...overrides,
  };
}

function step(run: LaneRushRun, count: number, throttle = 1): void {
  for (let i = 0; i < count; i += 1) {
    run.setThrottle(0, throttle);
    run.step(STEP_SECONDS);
  }
}

describe("lane-rush core helpers", () => {
  it("keeps the seeded RNG deterministic", () => {
    const a = mulberry32(1234);
    const b = mulberry32(1234);
    const c = mulberry32(1235);
    const seqA = Array.from({ length: 6 }, () => a());
    const seqB = Array.from({ length: 6 }, () => b());
    const seqC = Array.from({ length: 6 }, () => c());
    expect(seqA).toEqual(seqB);
    expect(seqA).not.toEqual(seqC);
  });

  it("ports the legacy lane and speed geometry", () => {
    expect(laneX(0)).toBe(105);
    expect(laneX(3)).toBe(375);
    expect(speedAt(0, 2000)).toBe(220);
    expect(speedAt(2000, 2000)).toBe(520);
    expect(speedAt(1000, 2000)).toBe(370);
    expect(rowSpacing(0, 2000)).toBe(55);
    expect(rowSpacing(2000, 2000)).toBe(30);
  });

  it("clamps values", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-5, 0, 3)).toBe(0);
  });

  it("keeps the legacy ride and traffic tables", () => {
    expect(RIDES).toHaveLength(5);
    expect(rideById("sport").top).toBe(1.14);
    expect(rideById("unknown").id).toBe("hatch");
    expect(TRAFFIC.length).toBe(8);
    expect(TRAFFIC.map((type) => type.id)).toContain("bus");
  });
});

describe("lane-rush level data", () => {
  it("accepts the ported campaign levels and rejects broken ones", () => {
    const level = levelConfig(1);
    expect(levelProblems(level)).toEqual([]);
    expect(levelProblems({ ...level, dist: 0 })).not.toEqual([]);
    expect(levelProblems({ ...level, seed: -1 })).not.toEqual([]);
    expect(levelProblems({ ...level, density: 5 })).not.toEqual([]);
    expect(levelProblems({ ...level, weather: "snow" as never })).not.toEqual([]);
  });

  it("proves early and late campaign levels keep a safe line", () => {
    for (const index of [1, 2, 25, 50, 75, 100]) {
      const level = levelConfig(index);
      const report = analyseSafeLine(level);
      expect(report.solvable, `level ${index}: ${JSON.stringify(report)}`).toBe(true);
      expect(report.reachedFinish, `level ${index}`).toBe(true);
      expect(report.obstruction, `level ${index}`).toBe(false);
    }
  }, 120_000);

  it("plays early and late campaign levels to the finish with a competent driver", () => {
    for (const index of [1, 2, 25, 50, 75, 100]) {
      const result = simulateLevel(levelConfig(index));
      expect(result.finished, `level ${index}: ${JSON.stringify(result)}`).toBe(true);
      expect(result.progress, `level ${index}`).toBe(1);
      expect(result.hp, `level ${index}`).toBeGreaterThan(0);
    }
  }, 180_000);
});

describe("lane-rush run simulation", () => {
  it("is deterministic for the same level, seed and input", () => {
    const level = levelConfig(7);
    const first = new LaneRushRun({ level, vehicle: "muscle" });
    const second = new LaneRushRun({ level, vehicle: "muscle" });
    step(first, 400);
    step(second, 400);
    expect(first.t).toBe(second.t);
    expect(first.player.d).toBeCloseTo(second.player.d, 6);
    expect(first.player.cars.map((car) => [car.id, car.lane, Math.round(car.d * 100)])).toEqual(
      second.player.cars.map((car) => [car.id, car.lane, Math.round(car.d * 100)]),
    );
  });

  it("shifts the guaranteed-safe lane by at most one lane per row", () => {
    const run = new LaneRushRun({ level: levelConfig(12), vehicle: "hatch" });
    const rows: Array<{ d: number; lane: number }> = [];
    const seen = new Set<number>();
    for (let i = 0; i < 2400; i += 1) {
      run.setThrottle(0, 1);
      run.step(STEP_SECONDS);
      for (const row of run.player.safeRows) {
        if (seen.has(row.d)) continue;
        seen.add(row.d);
        rows.push({ d: row.d, lane: row.lane });
      }
    }
    expect(rows.length).toBeGreaterThan(4);
    for (let i = 1; i < rows.length; i += 1) {
      const previous = rows[i - 1];
      const row = rows[i];
      if (!previous || !row) continue;
      expect(Math.abs(row.lane - previous.lane)).toBeLessThanOrEqual(1);
      expect(row.d).toBeGreaterThan(previous.d);
    }
  });

  it("counts down before the race starts", () => {
    const run = new LaneRushRun({ level: levelConfig(1) });
    expect(run.phase).toBe("countdown");
    step(run, 60);
    expect(run.phase).toBe("countdown");
    step(run, 130);
    expect(run.phase).toBe("race");
    expect(run.goT).toBeGreaterThanOrEqual(0);
  });

  it("damages the car on a collision but never instantly kills it", () => {
    const run = new LaneRushRun({ level: levelConfig(1) });
    step(run, 200);
    const player = run.player;
    player.x = laneX(player.lane);
    player.xf = player.x;
    player.kx = 0;
    player.kvx = 0;
    player.lt = 9999;
    player.inv = 0;
    player.thr = 1;
    const hp = player.hp;
    player.cars = [makeCar({ id: 9999, lane: player.lane, d: player.d })];
    run.step(STEP_SECONDS);
    expect(run.player.hp).toBeLessThan(hp);
    expect(run.player.hp).toBeGreaterThan(0);
    expect(run.player.inv).toBeGreaterThan(0);
    expect(run.player.cars.find((car) => car.id === 9999)?.hit).not.toBeNull();
  });

  it("does not lose HP with the invincible cheat", () => {
    const run = new LaneRushRun({ level: levelConfig(1) });
    run.cheats.god = true;
    step(run, 200);
    const player = run.player;
    player.x = laneX(player.lane);
    player.xf = player.x;
    player.kx = 0;
    player.inv = 0;
    const hp = player.hp;
    player.cars = [makeCar({ id: 9999, lane: player.lane, d: player.d })];
    run.step(STEP_SECONDS);
    expect(run.player.hp).toBe(hp);
  });

  it("finishes a level when the distance is reached", () => {
    const run = new LaneRushRun({ level: levelConfig(1) });
    step(run, 200);
    const player = run.player;
    player.d = run.level.dist - 0.5;
    player.py = BASE_CY;
    run.step(STEP_SECONDS);
    expect(run.player.finished).toBe(true);
    expect(run.phase).toBe("done");
    expect(run.winner).toBe(0);
  });

  it("wrecks at 0 HP and ends the run after the wreck timer", () => {
    const run = new LaneRushRun({ level: levelConfig(1) });
    step(run, 200);
    const player = run.player;
    player.x = laneX(player.lane);
    player.xf = player.x;
    player.kx = 0;
    player.inv = 0;
    player.hp = 1;
    player.cars.push(makeCar({ lane: player.lane, d: player.d }));
    run.step(STEP_SECONDS);
    expect(run.player.hp).toBe(0);
    expect(run.player.wreck).toBe(true);
    step(run, 90);
    expect(run.phase).toBe("done");
    expect(run.winner).toBe(-1);
  });

  it("runs a duel with a bot rival", () => {
    const run = new LaneRushRun({ level: levelConfig(30), vehicle: "hatch", duel: true, bot: true });
    expect(run.racers).toHaveLength(2);
    expect(run.sides).toHaveLength(2);
    for (let i = 0; i < 900; i += 1) {
      run.setLane(0, run.nextSafeLane(0));
      run.player.input.thr = 1;
      run.step(STEP_SECONDS);
    }
    expect(run.rival).not.toBeNull();
    expect(run.rival?.d).toBeGreaterThan(0);
    expect(run.player.d).toBeGreaterThan(0);
  });
});
