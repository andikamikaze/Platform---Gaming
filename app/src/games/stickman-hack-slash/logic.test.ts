import { describe, expect, it } from "vitest";
import {
  G,
  JUMP,
  autoRun,
  beginRound,
  canReachPath,
  clamp,
  comboMul,
  createSim,
  genLevel,
  generateCampaignLevel,
  isLevelSolvable,
  levelProblems,
  mulberry32,
  stepSim,
} from "./logic";
import { LEGACY_LEVELS, levelConfig } from "./levels";

function firstLevel() {
  const level = LEGACY_LEVELS[0];
  if (!level) throw new Error("missing level 1");
  return level;
}

/** Starts round 1 and skips the 1.6s countdown. */
function playingSim(seed = 1) {
  const sim = createSim(firstLevel(), { seed, first: 0 });
  beginRound(sim);
  for (let i = 0; i < 120; i += 1) stepSim(sim, 1 / 60);
  return sim;
}

describe("stickman-hack-slash helpers", () => {
  it("keeps the seeded RNG deterministic", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let i = 0; i < 20; i += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("clamps and scales combo damage like the legacy game", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
    expect(comboMul(0)).toBe(1);
    expect(comboMul(1)).toBeCloseTo(1.06);
    expect(comboMul(10)).toBeCloseTo(1.6);
    expect(comboMul(99)).toBeCloseTo(1.6);
    expect(comboMul(Number.NaN)).toBe(1);
  });

  it("uses the legacy jump envelope", () => {
    // apex = JUMP^2 / (2G) ~= 152.8px
    const apex = (JUMP * JUMP) / (2 * G);
    expect(canReachPath([{ x: 0, y: 470, w: 100 }, { x: 200, y: 470 - 120, w: 100 }])).toBe(true);
    expect(canReachPath([{ x: 0, y: 470, w: 100 }, { x: 120, y: 470 - (apex + 20), w: 100 }])).toBe(false);
    expect(canReachPath([{ x: 0, y: 470, w: 100 }, { x: 1000, y: 300, w: 100 }])).toBe(false);
  });
});

describe("stickman-hack-slash campaign math", () => {
  it("builds deterministic, reachable geometry for static levels", () => {
    for (const index of [1, 2, 50, 100]) {
      const def = levelConfig(index);
      const a = genLevel(def);
      const b = genLevel(def);
      expect(a).toEqual(b);
      expect(a.plats.length).toBeGreaterThan(1);
      expect(canReachPath(a.plats)).toBe(true);
      expect(a.flagX).toBeGreaterThan(a.plats[0]?.x ?? 0);
      expect(a.flagX).toBeLessThanOrEqual(a.w);
      expect(a.cpPi).toBeGreaterThan(0);
      expect(a.cpPi).toBeLessThan(a.plats.length);
    }
  });

  it("generates deterministic endless levels", () => {
    for (const index of [101, 102, 137, 500]) {
      const first = generateCampaignLevel(index);
      const second = generateCampaignLevel(index);
      expect(first).toEqual(second);
      expect(first.id).toBe(index);
      expect(first.endless).toBe(true);
      expect(first.name.startsWith("Endless Siege ")).toBe(true);
      expect(levelProblems(first)).toEqual([]);
    }
  });

  it("flags broken level definitions", () => {
    expect(levelProblems(firstLevel())).toEqual([]);
    expect(levelProblems({ ...firstLevel(), target: 99999 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...firstLevel(), hearts: 0 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...firstLevel(), botSpd: 3 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...firstLevel(), name: "  " }).length).toBeGreaterThan(0);
  });

  it("proves legacy-style levels are completable headlessly", () => {
    expect(isLevelSolvable(firstLevel())).toBe(true);
    const result = autoRun(firstLevel());
    expect(result.won).toBe(true);
    expect(result.time).toBeLessThan(240);
  });
});

describe("stickman-hack-slash simulation", () => {
  it("starts the race after the countdown", () => {
    const sim = createSim(firstLevel(), { seed: 1, first: 0 });
    expect(sim.phase).toBe("menu");
    beginRound(sim);
    expect(sim.phase).toBe("count");
    for (let i = 0; i < 120; i += 1) stepSim(sim, 1 / 60);
    expect(sim.phase).toBe("play");
    expect(sim.players).toHaveLength(2);
  });

  it("jumps with the legacy impulse", () => {
    const sim = playingSim();
    const player = sim.players[0];
    expect(player).toBeDefined();
    if (!player) return;
    expect(player.onGround).toBe(true);
    sim.input = { l: false, r: false, j: true, a: false };
    stepSim(sim, 1 / 60);
    expect(player.onGround).toBe(false);
    expect(player.vy).toBeLessThan(0);
  });

  it("slashes a foe, scores and builds combo", () => {
    const sim = playingSim(2);
    const player = sim.players[0];
    const foe = sim.enemies[0];
    expect(player).toBeDefined();
    expect(foe).toBeDefined();
    if (!player || !foe) return;
    foe.x = player.x + 40;
    foe.y = player.y;
    foe.hp = 10;
    sim.input = { l: false, r: false, j: false, a: true };
    stepSim(sim, 1 / 60);
    expect(foe.hp).toBeLessThanOrEqual(0);
    expect(player.kills).toBe(1);
    expect(player.combo).toBeGreaterThan(0);
    expect(sim.score).toBeGreaterThanOrEqual(10);
  });

  it("heals from hearts and punishes pit falls", () => {
    const sim = playingSim(3);
    const player = sim.players[0];
    expect(player).toBeDefined();
    if (!player) return;
    player.hp = 50;
    sim.hearts[0] = { id: 99, x: player.x, y: player.y, taken: false };
    stepSim(sim, 1 / 60);
    expect(player.hp).toBe(75);
    expect(sim.hearts[0]?.taken).toBe(true);

    player.hp = 100;
    player.y = 700;
    player.vy = 100;
    stepSim(sim, 1 / 60);
    expect(player.hp).toBe(75);
    expect(player.y).toBe(470);
  });

  it("wins when a racer reaches the flag", () => {
    const sim = playingSim(4);
    const player = sim.players[0];
    expect(player).toBeDefined();
    if (!player) return;
    const last = sim.level.plats[sim.level.lastPi];
    expect(last).toBeDefined();
    if (!last) return;
    player.x = sim.level.flagX + 2;
    player.y = last.y;
    player.pi = sim.level.lastPi;
    player.onGround = true;
    stepSim(sim, 1 / 60);
    expect(sim.phase).toBe("end");
    expect(sim.winner).toBe(0);
    expect(sim.score).toBeGreaterThanOrEqual(100);
  });

  it("lets the bot run toward the flag", () => {
    const sim = createSim(firstLevel(), { seed: 5, first: 0 });
    beginRound(sim);
    for (let i = 0; i < 120; i += 1) stepSim(sim, 1 / 60);
    const bot = sim.players[1];
    expect(bot).toBeDefined();
    if (!bot) return;
    const startX = bot.x;
    for (let i = 0; i < 180; i += 1) stepSim(sim, 1 / 60);
    expect(bot.x).toBeGreaterThan(startX);
  });
});
