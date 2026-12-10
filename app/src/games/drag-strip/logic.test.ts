import { describe, expect, it } from "vitest";
import {
  VEHICLES,
  applyShift,
  bestPlayerEt,
  createRun,
  etForRun,
  expectedBotEt,
  isLevelSolvable,
  levelProblems,
  makeBotPlan,
  makeRoundFields,
  mulberry32,
  shiftQuality,
  stepRun,
  vehicleById,
  type DragLevelData,
  type RunState,
  type ShiftQuality,
} from "./logic";
import { levelConfig } from "./levels";

function runWith(shifts: ShiftQuality[], rt = 120): RunState {
  const run = createRun();
  run.launched = true;
  run.rt = rt;
  run.shifts = [...shifts];
  return run;
}

describe("drag-strip vehicle table", () => {
  it("has one rise value per gear and ordered shift windows", () => {
    for (const vehicle of VEHICLES) {
      expect(vehicle.rise, vehicle.id).toHaveLength(vehicle.gears);
      expect(vehicle.green[0], vehicle.id).toBeLessThan(vehicle.band[0]);
      expect(vehicle.band[0], vehicle.id).toBeLessThan(vehicle.band[1]);
      expect(vehicle.band[1], vehicle.id).toBeLessThan(vehicle.green[1]);
    }
  });
});

describe("drag-strip shift quality", () => {
  const dragster = vehicleById("dragster");

  it("rates shifts like the legacy bands", () => {
    expect(shiftQuality(0.85, dragster)).toBe("perfect");
    expect(shiftQuality(0.78, dragster)).toBe("good");
    expect(shiftQuality(0.95, dragster)).toBe("late");
    expect(shiftQuality(0.5, dragster)).toBe("bog");
  });

  it("widens the perfect band with the wide-band cheat", () => {
    expect(shiftQuality(0.78, dragster)).toBe("good");
    expect(shiftQuality(0.78, dragster, true)).toBe("perfect");
    expect(shiftQuality(0.64, dragster, true)).toBe("good");
    expect(shiftQuality(0.97, dragster, true)).toBe("late");
  });
});

describe("drag-strip ET", () => {
  const dragster = vehicleById("dragster");
  const level = levelConfig(1);

  it("adds shift penalties, reaction time and nitro", () => {
    const perfect = runWith(["perfect", "perfect"]);
    expect(etForRun(dragster, perfect, level, { isPlayer: true })).toBeCloseTo(8.9);

    const bogged = runWith(["bog", "bog"]);
    expect(etForRun(dragster, bogged, level, { isPlayer: true })).toBeCloseTo(8.9 + 1.2);

    expect(etForRun(dragster, perfect, level, { isPlayer: true, nitro: true })).toBeCloseTo(8.55);

    const slowReaction = runWith(["perfect", "perfect"], 350);
    expect(etForRun(dragster, slowReaction, level, { isPlayer: true })).toBeCloseTo(9.1);
  });

  it("adds a weather and obstacle environment penalty", () => {
    const wet = levelConfig(7); // rain + oil
    const et = etForRun(dragster, runWith(["perfect", "perfect"]), wet, { isPlayer: true });
    expect(et).toBeGreaterThan(8.9);
    expect(et).toBeCloseTo(8.9 + (1 - 0.95) * 1.2 + 0.02 * 0.8 + 0.03 * 0.3);
  });

  it("never goes below the legacy 7.6s floor", () => {
    const rocket = { ...dragster, base: 7.0 };
    const et = etForRun(rocket, runWith(["perfect", "perfect"]), level, {
      isPlayer: true,
      nitro: true,
    });
    expect(et).toBe(7.6);
  });
});

describe("drag-strip run step", () => {
  it("revs, shifts and finishes", () => {
    const dragster = vehicleById("dragster");
    const level = levelConfig(1);
    const run = createRun();
    run.launched = true;
    run.rt = 100;
    run.rpm = dragster.launch;
    const estimate = etForRun(dragster, run, level, { isPlayer: true });

    for (let tick = 0; tick < 4000 && !run.done; tick += 1) {
      stepRun(run, dragster, 16, 1, estimate);
      if (run.shifts.length < dragster.gears - 1 && run.rpm >= dragster.band[0]) {
        applyShift(run, dragster, "perfect");
        if (run.shifts.length === dragster.gears - 1) {
          run.et = etForRun(dragster, run, level, { isPlayer: true });
        }
      }
    }
    expect(run.shifts).toHaveLength(dragster.gears - 1);
    expect(run.et).not.toBeNull();
    expect(run.done).toBe(true);
    expect(run.p).toBe(1);
  });
});

describe("drag-strip bot", () => {
  it("builds deterministic plans from a seeded RNG", () => {
    const muscle = vehicleById("muscle");
    const first = makeBotPlan(muscle, 0.6, mulberry32(42));
    const second = makeBotPlan(muscle, 0.6, mulberry32(42));
    expect(first).toEqual(second);
    expect(first.targets).toHaveLength(muscle.gears - 1);
    expect(first.rt).toBeGreaterThanOrEqual(110);
    for (const target of first.targets) {
      expect(target).toBeGreaterThan(0);
      expect(target).toBeLessThanOrEqual(0.999);
    }
  });

  it("builds deterministic round fields", () => {
    const first = makeRoundFields(mulberry32(7));
    const second = makeRoundFields(mulberry32(7));
    expect(first).toEqual(second);
    expect(first.stagger).toBeGreaterThanOrEqual(200);
    expect(first.stagger).toBeLessThan(340);
    expect(first.hold).toBeGreaterThanOrEqual(0);
    expect(first.hold).toBeLessThan(500);
  });
});

describe("drag-strip level checks", () => {
  it("accepts the legacy levels and rejects broken data", () => {
    const level = levelConfig(1);
    expect(levelProblems(level)).toEqual([]);
    expect(isLevelSolvable(level)).toBe(true);
    expect(bestPlayerEt(level)).toBeLessThanOrEqual(expectedBotEt(level));

    const broken: DragLevelData = { ...level, name: "", targetEt: 99 };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
    expect(isLevelSolvable(broken)).toBe(false);
  });

  it("gets harder: the last legacy level has a sharper target than the first", () => {
    expect(levelConfig(100).targetEt).toBeLessThan(levelConfig(1).targetEt);
    expect(expectedBotEt(levelConfig(100))).toBeLessThan(expectedBotEt(levelConfig(1)));
  });
});
