import { describe, expect, it } from "vitest";
import {
  ALARM_MAX,
  GADGET_MAX,
  GROUND_Y,
  type InputState,
  type LevelLayout,
  botProbe,
  buildLevel,
  createMatch,
  emptyInput,
  freshCheats,
  generateLevelDef,
  guardSees,
  mulberry32,
  rating,
  simulate,
  terrainReachable,
} from "./logic";
import { LEGACY_LEVELS } from "./levels";

function flatLayout(overrides: Partial<LevelLayout> = {}): LevelLayout {
  return {
    seed: 1,
    W: 2000,
    grounds: [[0, 2000]],
    crates: [],
    plats: [],
    bushes: [],
    lamps: [],
    guards: [],
    coins: [],
    cps: [70],
    scroll: { x: 1600, y: GROUND_Y },
    gate: { x: 1900 },
    hills: [],
    pagodas: [],
    stars: [],
    def: null,
    levelNum: 1,
    ...overrides,
  };
}

function input(partial: Partial<InputState>): InputState {
  return { ...emptyInput(), ...partial };
}

function soloMatch(layout: LevelLayout) {
  const match = createMatch({ layout, levelNum: 1, kind: "solo", seed: 7, first: 0, cheats: freshCheats() });
  match.phase = "run";
  match.count = 0;
  const racer = match.racers[0];
  if (!racer) throw new Error("solo match must have a player racer");
  return { match, racer };
}

describe("stickman-ninja logic", () => {
  it("seeds a deterministic RNG", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 5; i += 1) expect(a()).toBe(b());
  });

  it("builds a traversable level from legacy data", () => {
    const def = LEGACY_LEVELS[0];
    if (!def) throw new Error("legacy level 1 missing");
    const layout = buildLevel(def.seed, def);
    expect(layout.W).toBeGreaterThan(2000);
    expect(layout.grounds[0]?.[0]).toBe(0);
    expect(layout.grounds[layout.grounds.length - 1]?.[1]).toBe(layout.W);
    expect(terrainReachable(layout)).toBe(true);
    expect(layout.guards.length).toBeGreaterThanOrEqual(2);
    expect(layout.scroll.x).toBeLessThan(layout.gate.x);
    expect(layout.coins.length).toBeGreaterThan(0);
  });

  it("rejects impassable terrain", () => {
    expect(terrainReachable({ W: 2000, grounds: [[0, 500]], crates: [] })).toBe(false);
  });

  it("can complete sampled campaign levels with the legacy bot policy", () => {
    for (const index of [0, 9, 49, 99]) {
      const def = LEGACY_LEVELS[index];
      if (!def) throw new Error(`legacy level ${index + 1} missing`);
      const probe = botProbe(buildLevel(def.seed, def));
      expect(probe.won, `level ${def.id}`).toBe(true);
      expect(probe.scroll, `level ${def.id}`).toBe(true);
    }
  });

  it("generates deterministic endless levels", () => {
    const a = generateLevelDef(101);
    const b = generateLevelDef(101);
    expect(a).toEqual(b);
    expect(a.endless).toBe(true);
    expect(a.seed).toBe(b.seed);
    expect(generateLevelDef(1000).guards).toBeGreaterThanOrEqual(6);
  });

  it("runs, jumps and double jumps with the legacy physics", () => {
    const { match, racer } = soloMatch(flatLayout());
    const start = racer.x;
    for (let i = 0; i < 30; i += 1) simulate(match, 1 / 60, input({ r: true }));
    expect(racer.x).toBeGreaterThan(start + 50);

    const beforeY = racer.y;
    simulate(match, 1 / 60, input({ j: true }));
    expect(racer.vy).toBeLessThan(0);
    expect(racer.y).toBeLessThan(beforeY);

    // Release and jump again in the air: the legacy second jump uses 92% of
    // the jump velocity and resets the fall.
    simulate(match, 1 / 60, emptyInput());
    simulate(match, 1 / 60, input({ j: true }));
    expect(racer.jumps).toBe(2);
    expect(racer.vy).toBeLessThan(-400);
  });

  it("stops at crates", () => {
    const layout = flatLayout({ crates: [[300, 320, 50, 60]] });
    const { match, racer } = soloMatch(layout);
    for (let i = 0; i < 120; i += 1) simulate(match, 1 / 60, input({ r: true }));
    expect(racer.x).toBeLessThanOrEqual(300 - 8 + 0.001);
    expect(racer.x).toBeGreaterThan(250);
  });

  it("sees the player only inside the cone with clear line of sight", () => {
    const guard = { id: 0, x: 500, a: 400, b: 600, dir: -1, spd: 0, faceA: Math.PI, state: "patrol" as const, pauseT: 0, investT: 0, investX: 0, alertT: 0, koT: 0 };
    const { match, racer } = soloMatch(flatLayout({ guards: [{ a: 400, b: 600, x: 500, spd: 0, dir: -1 }] }));
    racer.x = 450;
    expect(guardSees(match, guard, racer)).not.toBeNull();

    racer.hidden = true;
    expect(guardSees(match, guard, racer)).toBeNull();
    racer.hidden = false;

    racer.x = 900; // out of range
    expect(guardSees(match, guard, racer)).toBeNull();

    racer.x = 450;
    match.layout.crates.push([460, 330, 10, 50]); // wall between guard and racer
    expect(guardSees(match, guard, racer)).toBeNull();
  });

  it("fills the detection meter and counts an alarm", () => {
    const layout = flatLayout({ guards: [{ a: 400, b: 600, x: 500, spd: 0, dir: -1 }] });
    const { match, racer } = soloMatch(layout);
    match.cheats.freeze = true; // guards hold still so the test is stable
    racer.x = 450;
    for (let i = 0; i < 240 && racer.alarms === 0; i += 1) simulate(match, 1 / 60, emptyInput());
    expect(racer.alarms).toBe(1);
    expect(racer.meter).toBeGreaterThanOrEqual(0);
  });

  it("takedowns from behind knock the guard out", () => {
    const layout = flatLayout({ guards: [{ a: 400, b: 600, x: 500, spd: 0, dir: 1 }] });
    const { match, racer } = soloMatch(layout);
    match.cheats.freeze = true;
    racer.x = 470;
    simulate(match, 1 / 60, input({ a: true }));
    expect(match.guards[0]?.state).toBe("ko");
    expect(racer.kos).toBe(1);
  });

  it("takes the scroll, then finishes at the gate", () => {
    const { match, racer } = soloMatch(flatLayout());
    racer.x = match.layout.scroll.x;
    racer.y = GROUND_Y;
    simulate(match, 1 / 60, emptyInput());
    expect(racer.scroll).toBe(true);
    expect(match.scrollTaken).toBe(0);

    racer.x = match.layout.gate.x;
    racer.y = GROUND_Y;
    racer.onGround = true;
    simulate(match, 1 / 60, emptyInput());
    expect(match.phase).toBe("end");
    expect(match.winner).toBe(0);
  });

  it("spends smoke and stone gadgets", () => {
    const { match, racer } = soloMatch(flatLayout());
    simulate(match, 1 / 60, input({ s1: true }));
    expect(racer.gad.smoke).toBe(GADGET_MAX.smoke - 1);
    expect(match.smokes).toHaveLength(1);
    simulate(match, 1 / 60, emptyInput());
    simulate(match, 1 / 60, input({ s2: true }));
    expect(racer.gad.stone).toBe(GADGET_MAX.stone - 1);
    expect(match.stones.length).toBeGreaterThan(0);
  });

  it("fails the run on the last alarm", () => {
    const layout = flatLayout({ guards: [{ a: 400, b: 600, x: 500, spd: 0, dir: -1 }] });
    const { match, racer } = soloMatch(layout);
    match.cheats.freeze = true;
    racer.x = 450;
    racer.alarms = ALARM_MAX - 1;
    racer.meter = 100;
    simulate(match, 1 / 60, emptyInput());
    expect(racer.elim).toBe(true);
    expect(match.phase).toBe("end");
    expect(match.winner).toBe(-1);
  });

  it("rates a clean fast run above a slow noisy one", () => {
    const { match, racer } = soloMatch(flatLayout());
    match.t = 20;
    racer.kos = 3;
    racer.coins = 6;
    const fast = rating(match, racer);
    match.t = 110;
    racer.alarms = 2;
    const slow = rating(match, racer);
    expect(fast.score).toBeGreaterThan(slow.score);
    expect(fast.rank).toBe("S");
  });
});
