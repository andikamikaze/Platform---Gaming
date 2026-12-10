import { describe, expect, it } from "vitest";
import {
  CAP,
  type SimState,
  UNITS,
  applyCheat,
  autoBattle,
  canAfford,
  createSim,
  generateCampaignLevel,
  isLevelSolvable,
  levelProblems,
  makeLevel,
  playerArmy,
  reward,
  rng,
  spawnUnit,
  spend,
  startPlay,
  stepSim,
} from "./logic";

function playableLevel() {
  return makeLevel(1, "Test Field", { ebase: 120, inc: 4, iv: 3, mul: 0.9 }, { sword: 3, archer: 1, shield: 1, medic: 0.5 });
}

function snapshot(s: SimState): string {
  return JSON.stringify({
    gold: s.gold.map((g) => Math.round(g)),
    bases: s.bases.map((b) => Math.round(b.hp)),
    units: s.units.map((u) => [u.id, u.key, u.army, Math.round(u.x * 100), u.hp, u.lane]),
    time: Math.round(s.time * 100),
    phase: s.phase,
    winner: s.winner,
  });
}

describe("stickman-war helpers", () => {
  it("keeps the seeded RNG deterministic", () => {
    const a = rng(12345);
    const b = rng(12345);
    for (let i = 0; i < 20; i += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("handles gold spending and kill rewards", () => {
    expect(canAfford(20, 20)).toBe(true);
    expect(canAfford(19, 20)).toBe(false);
    expect(spend(20, 20)).toBe(0);
    expect(spend(10, 20)).toBeNull();
    expect(reward(UNITS.sword.cost)).toBe(10);
    expect(reward(UNITS.medic.cost)).toBe(20);
  });

  it("fills legacy defaults when building a level", () => {
    const level = makeLevel(7, "Defaults", {}, {});
    expect(level.scenario.ebase).toBe(260);
    expect(level.scenario.pGold).toBe(60);
    expect(level.scenario.pBase).toBe(300);
    expect(level.objective.type).toBe("destroy_base");
    expect(level.ai.medic).toBe(0.5);
  });
});

describe("stickman-war campaign math", () => {
  it("generates deterministic endless levels", () => {
    for (const index of [101, 102, 137, 500]) {
      const first = generateCampaignLevel(index);
      const second = generateCampaignLevel(index);
      expect(first).toEqual(second);
      expect(first.id).toBe(index);
      expect(first.endless).toBe(true);
      expect(first.name.startsWith("Endless: ")).toBe(true);
      expect(levelProblems(first)).toEqual([]);
    }
  });

  it("flags broken level definitions", () => {
    expect(levelProblems(playableLevel())).toEqual([]);
    const badHp = makeLevel(2, "Bad", { ebase: 0 }, {});
    expect(levelProblems(badHp).length).toBeGreaterThan(0);
    const badWeights = makeLevel(3, "No AI", {}, { sword: 0, archer: 0, shield: 0, medic: 0 });
    expect(levelProblems(badWeights).length).toBeGreaterThan(0);
    const unfair = makeLevel(4, "Unfair", { inc: 40, iv: 1, mul: 2 }, {});
    expect(levelProblems(unfair).length).toBeGreaterThan(0);
  });

  it("proves legacy-style levels are winnable headlessly", () => {
    expect(isLevelSolvable(playableLevel())).toBe(true);
    const result = autoBattle(playableLevel());
    expect(result.won).toBe(true);
    expect(result.time).toBeLessThan(240);
  });
});

describe("stickman-war simulation", () => {
  it("seats the player and bot from the side draw", () => {
    const sim = createSim({ level: playableLevel(), seed: 1, sides: [1, 0], initiative: 0 });
    expect(playerArmy(sim)).toBe(1);
    expect(sim.bot).toBe(0);
    expect(sim.bases[1].max).toBe(300);
    expect(sim.gold[1]).toBe(60);
    expect(sim.bases[0].max).toBe(120);
    expect(sim.gold[0]).toBe(40);
  });

  it("starts the battle with a free swordman for the initiative side", () => {
    const sim = createSim({ level: playableLevel(), seed: 2, sides: [0, 1], initiative: 1 });
    expect(sim.phase).toBe("ready");
    startPlay(sim);
    expect(sim.phase).toBe("play");
    expect(sim.units).toHaveLength(1);
    expect(sim.units[0]?.army).toBe(1);
    expect(sim.units[0]?.key).toBe("sword");
    startPlay(sim);
    expect(sim.units).toHaveLength(1);
  });

  it("charges gold for recruits and respects the army cap", () => {
    const sim = createSim({ level: playableLevel(), seed: 3, sides: [0, 1], initiative: 0 });
    startPlay(sim);
    sim.gold[0] = 9999;
    for (let i = 0; i < CAP; i += 1) spawnUnit(sim, 0, "sword");
    expect(sim.units.filter((u) => u.army === 0)).toHaveLength(CAP);
    expect(spawnUnit(sim, 0, "sword")).toBe(false);
  });

  it("runs the same battle twice with the same seed", () => {
    const run = (): string => {
      const sim = createSim({ level: playableLevel(), seed: 99, sides: [0, 1], initiative: 0 });
      startPlay(sim);
      for (let i = 0; i < 600; i += 1) {
        if (i % 30 === 0 && sim.gold[0] >= UNITS.sword.cost) spawnUnit(sim, 0, "sword");
        stepSim(sim, 1 / 60);
      }
      return snapshot(sim);
    };
    expect(run()).toBe(run());
  });

  it("lets a medic heal a wounded ally in range", () => {
    const sim = createSim({ level: playableLevel(), seed: 4, sides: [0, 1], initiative: 0 });
    startPlay(sim);
    const ally = spawnUnit(sim, 0, "sword") ? sim.units[sim.units.length - 1] : undefined;
    expect(ally).toBeDefined();
    if (!ally) return;
    ally.hp = 10;
    spawnUnit(sim, 0, "medic");
    for (let i = 0; i < 120; i += 1) stepSim(sim, 1 / 60);
    expect(ally.hp).toBeGreaterThan(10);
  });

  it("applies cheats to the player side only", () => {
    const sim = createSim({ level: playableLevel(), seed: 5, sides: [0, 1], initiative: 0 });
    startPlay(sim);
    applyCheat(sim, "gold");
    stepSim(sim, 1 / 60);
    expect(sim.gold[0]).toBe(9999);
    expect(sim.cheats.gold).toBe(true);
    expect(sim.cheated).toBe(true);

    const nuked = createSim({ level: playableLevel(), seed: 6, sides: [1, 0], initiative: 0 });
    startPlay(nuked);
    applyCheat(nuked, "nuke");
    expect(nuked.phase).toBe("ended");
    expect(nuked.winner).toBe(1);
    expect(nuked.bases[0].hp).toBe(0);
  });

  it("keeps the player base alive with the god cheat", () => {
    const sim = createSim({ level: playableLevel(), seed: 7, sides: [0, 1], initiative: 0 });
    startPlay(sim);
    applyCheat(sim, "god");
    sim.bases[0].hp = 1;
    sim.units.push({
      ...(sim.units[0] as NonNullable<(typeof sim.units)[0]>),
      id: 999,
      army: 1,
      key: "sword",
      x: 100,
      hp: 60,
      maxHp: 60,
      dmg: 999,
      atkT: 0,
    });
    for (let i = 0; i < 60; i += 1) stepSim(sim, 1 / 60);
    expect(sim.bases[0].hp).toBe(1);
  });
});
