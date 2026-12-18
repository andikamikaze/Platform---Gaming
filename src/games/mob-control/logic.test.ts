import { describe, expect, it } from "vitest";
import {
  BASE_LINE,
  GATE_Y,
  type GateState,
  type SimConfig,
  createSim,
  hitGate,
  isLevelSolvable,
  levelProblems,
  rng,
  spawnMob,
  stepSim,
  tryChamp,
} from "./logic";
import { levelConfig, mobControlCampaign } from "./levels";

function testCfg(overrides: Partial<SimConfig> = {}): SimConfig {
  return {
    hp: 1400,
    turretEvery: 2,
    skill: 0.1,
    botFire: 0.6,
    gates: [
      { op: "x2", baseX: 80, range: 0, omega: 0, phase: 0 },
      { op: "add5", baseX: 200, range: 0, omega: 0, phase: 0 },
      { op: "x3", baseX: 320, range: 0, omega: 0, phase: 0 },
    ],
    seed: 1234,
    ...overrides,
  };
}

function gateAt(sim: ReturnType<typeof createSim>, index: number, x: number): GateState {
  const gate = sim.gates[index];
  if (!gate) throw new Error(`missing gate ${index}`);
  gate.x = x;
  return gate;
}

describe("mob-control randomness", () => {
  it("uses a deterministic seeded RNG", () => {
    const a = rng(42);
    const b = rng(42);
    for (let index = 0; index < 20; index += 1) expect(a()).toBe(b());
  });

  it("keeps the simulation deterministic for the same seed and inputs", () => {
    const run = (): number[] => {
      const sim = createSim(0, testCfg(), 99);
      sim.phase = "opening";
      for (let frame = 0; frame < 200; frame += 1) {
        sim.inputs[0] = { move: Math.sin(frame / 10), aim: 0.2, firing: true };
        sim.inputs[1] = { move: 0, aim: -0.2, firing: true };
        stepSim(sim, 0.05, 0.05);
      }
      return [sim.hp[0], sim.hp[1], sim.score[0], sim.score[1], sim.units.length];
    };
    expect(run()).toEqual(run());
  });
});

describe("mob-control gates", () => {
  it("clones one mob through a x2 gate", () => {
    const sim = createSim(0, testCfg(), 1);
    sim.phase = "battle";
    spawnMob(sim, 0, false, 80, GATE_Y + 4, 0, -1, false);
    const unit = sim.units[0];
    if (!unit) throw new Error("expected a mob");
    hitGate(sim, unit, gateAt(sim, 0, 80));
    expect(sim.units).toHaveLength(2);
    expect(sim.units.every((entry) => entry.side === 0)).toBe(true);
  });

  it("births five extra troops through an add5 gate", () => {
    const sim = createSim(0, testCfg(), 1);
    sim.phase = "battle";
    spawnMob(sim, 0, false, 200, GATE_Y + 4, 0, -1, false);
    const unit = sim.units[0];
    if (!unit) throw new Error("expected a mob");
    hitGate(sim, unit, gateAt(sim, 1, 200));
    expect(sim.units).toHaveLength(6);
  });

  it("eats a mob with sub3 while its budget lasts", () => {
    const sim = createSim(
      0,
      testCfg({
        gates: [{ op: "sub3", baseX: 200, range: 0, omega: 0, phase: 0 }],
      }),
      1,
    );
    sim.phase = "battle";
    spawnMob(sim, 0, false, 200, GATE_Y + 4, 0, -1, false);
    const unit = sim.units[0];
    if (!unit) throw new Error("expected a mob");
    const gate = gateAt(sim, 0, 200);
    gate.budget = 3;
    hitGate(sim, unit, gate);
    expect(unit.dead).toBe(true);
    expect(gate.budget).toBe(2);
    expect(sim.units).toHaveLength(1);
  });

  it("redirects instead of eating when sub3 has no budget", () => {
    const sim = createSim(
      0,
      testCfg({
        gates: [{ op: "sub3", baseX: 200, range: 0, omega: 0, phase: 0 }],
      }),
      1,
    );
    sim.phase = "battle";
    spawnMob(sim, 0, false, 200, GATE_Y + 4, 0, -1, false);
    const unit = sim.units[0];
    if (!unit) throw new Error("expected a mob");
    const gate = gateAt(sim, 0, 200);
    gate.budget = 0;
    hitGate(sim, unit, gate);
    expect(unit.dead).toBe(false);
    expect(unit.gated).toBe(true);
  });

  it("triggers a gate when a mob crosses the gate line", () => {
    const sim = createSim(0, testCfg(), 1);
    sim.phase = "battle";
    spawnMob(sim, 0, false, 80, GATE_Y + 10, 0, -1, false);
    stepSim(sim, 0.2, 0.05);
    expect(sim.units.length).toBeGreaterThanOrEqual(2);
  });
});

describe("mob-control combat", () => {
  it("damages the enemy base when a mob arrives", () => {
    const sim = createSim(0, testCfg(), 1);
    sim.phase = "battle";
    spawnMob(sim, 0, false, 200, BASE_LINE[1] + 1, 0, -1, true);
    stepSim(sim, 0.02);
    expect(sim.hp[1]).toBe(1399);
    expect(sim.score[0]).toBe(1);
  });

  it("makes a champion worth six damage and three HP", () => {
    const sim = createSim(0, testCfg(), 1);
    sim.phase = "battle";
    spawnMob(sim, 0, true, 200, BASE_LINE[1] + 1, 0, -1, true);
    const champ = sim.units[0];
    expect(champ?.hp).toBe(3);
    stepSim(sim, 0.02);
    expect(sim.hp[1]).toBe(1394);
  });

  it("aims turret bullets at the nearest enemy", () => {
    const sim = createSim(0, testCfg({ turretEvery: 0.01 }), 1);
    sim.phase = "battle";
    sim.turretT = [0, 0];
    spawnMob(sim, 1, false, 150, 400, 0, 0, true);
    const enemy = sim.units[0];
    if (!enemy) throw new Error("expected an enemy mob");
    stepSim(sim, 0.02);
    expect(sim.bullets.length).toBeGreaterThan(0);
    for (const bullet of sim.bullets) {
      const dx = enemy.x - bullet.x;
      const dy = enemy.y - bullet.y;
      expect(bullet.vx * dx + bullet.vy * dy).toBeGreaterThan(0);
      // No sideways drift: the velocity points straight at the target.
      expect(Math.abs(bullet.vx * dy - bullet.vy * dx)).toBeLessThan(1e-6 * Math.hypot(dx, dy));
    }
  });

  it("holds turret fire when no enemy is on the field", () => {
    const sim = createSim(0, testCfg({ turretEvery: 0.01 }), 1);
    sim.phase = "battle";
    sim.turretT = [0, 0];
    stepSim(sim, 0.02);
    expect(sim.bullets).toHaveLength(0);
  });

  it("spends champion charges and respects the cooldown", () => {
    const sim = createSim(0, testCfg(), 1);
    sim.phase = "battle";
    expect(tryChamp(sim, 0)).toBe(true);
    expect(sim.cannons[0].left).toBe(2);
    expect(sim.cannons[0].cd).toBe(12);
    expect(tryChamp(sim, 0)).toBe(false);
  });

  it("lets only the opening side deploy a champion during the opening", () => {
    const sim = createSim(0, testCfg(), 1, { first: 1 });
    sim.phase = "opening";
    expect(tryChamp(sim, 0)).toBe(false);
    expect(tryChamp(sim, 1)).toBe(true);
  });

  it("steers nearby opposing mobs into each other", () => {
    const sim = createSim(0, testCfg({ turretEvery: 999, gates: [] }), 1);
    sim.phase = "battle";
    // Offset 20px in x: outside the 13px contact radius, so a straight pass
    // would miss. Both are inside the aggro radius and ahead of each other.
    spawnMob(sim, 0, false, 200, 340, 0, -1, true);
    spawnMob(sim, 1, false, 220, 300, 0, 1, true);
    for (let step = 0; step < 30; step += 1) stepSim(sim, 0.05, 0.05);
    expect(sim.units).toHaveLength(0);
  });

  it("does not turn a mob around for an enemy behind it", () => {
    const sim = createSim(0, testCfg({ turretEvery: 999 }), 1);
    sim.phase = "battle";
    spawnMob(sim, 0, false, 200, 300, 0, -1, true);
    spawnMob(sim, 1, false, 200, 344, 0, 1, true);
    const blue = sim.units[0];
    stepSim(sim, 0.05, 0.05);
    expect(blue?.dx).toBe(0);
    expect(blue?.dy).toBe(-1);
    expect(blue?.y).toBeLessThan(300);
  });

  it("ends the round when a base falls", () => {
    const sim = createSim(0, testCfg({ hp: 1 }), 1);
    sim.phase = "battle";
    spawnMob(sim, 0, false, 200, BASE_LINE[1] + 1, 0, -1, true);
    stepSim(sim, 0.02);
    expect(sim.phase).toBe("end");
    expect(sim.winner).toBe(0);
    expect(sim.score[0]).toBeGreaterThan(1);
  });
});

describe("mob-control levels", () => {
  it("accepts the legacy table and rejects broken tunings", () => {
    expect(levelProblems(levelConfig(1))).toEqual([]);
    expect(levelProblems(levelConfig(100))).toEqual([]);
    const broken = { ...levelConfig(1), hp: 0, skill: 2, gates: [] };
    expect(levelProblems(broken).length).toBeGreaterThanOrEqual(3);
    expect(isLevelSolvable(broken)).toBe(false);
  });

  it("proves the first legacy level solvable", () => {
    expect(isLevelSolvable(levelConfig(1))).toBe(true);
  });

  it("keeps 100 static levels with unique seeds", () => {
    const seeds = new Set(mobControlCampaign.levels.map((level) => level.data.seed));
    expect(seeds.size).toBe(mobControlCampaign.levels.length);
  });
});
