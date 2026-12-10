import { describe, expect, it } from "vitest";
import {
  type DuelLevel,
  type ShotSim,
  applyAbility,
  beginDuel,
  beginShot,
  canReachOpponent,
  damageFor,
  levelProblems,
  mulberry32,
  planShot,
  resolveShot,
  simulateShot,
  wallOf,
  windValue,
} from "./logic";

function testLevel(overrides: Partial<DuelLevel> = {}): DuelLevel {
  return {
    id: 1,
    name: "Test arena",
    arena: { wallH: 118, wallW: 16 },
    wind: { mode: "calm" },
    setup: { hp: { player: 100, bot: 100 }, first: "player" },
    ai: { errA: 0, errP: 0, thinkMin: 100, thinkMax: 200, ability: true },
    loadout: { char: "cat", ability: true, autoAim: true },
    target: { kind: "win" },
    ...overrides,
  };
}

function sim(overrides: Partial<ShotSim> = {}): ShotSim {
  return {
    outcome: "hit",
    hitSide: "R",
    t: 0.5,
    x: 1000,
    y: 346,
    speed: 400,
    ...overrides,
  };
}

describe("cat-vs-dog projectile rules", () => {
  it("plans a deterministic shot that lands on the opponent", () => {
    const wall = wallOf(testLevel());
    const first = planShot("L", 0, 0, 0, mulberry32(7), wall);
    const second = planShot("L", 0, 0, 0, mulberry32(7), wall);
    expect(first).toEqual(second);
    const shot = simulateShot("L", first.angle, first.power, 0, wall);
    expect(shot.outcome).toBe("hit");
    expect(shot.hitSide).toBe("R");
  });

  it("blocks low shots with the center wall", () => {
    const wall = wallOf(testLevel({ arena: { wallH: 200, wallW: 16 } }));
    const shot = simulateShot("L", 15, 100, 0, wall);
    expect(shot.outcome).toBe("wall");
  });

  it("lets the wind bend the flight", () => {
    const wall = wallOf(testLevel());
    const tail = simulateShot("L", 45, 60, 10, wall);
    const head = simulateShot("L", 45, 60, -10, wall);
    expect(tail.x).toBeGreaterThan(head.x);
  });

  it("follows the legacy wind modes", () => {
    const rng = mulberry32(3);
    expect(windValue({ mode: "calm" }, 0, rng).value).toBe(0);
    expect(windValue({ mode: "fixed", value: 99 }, 0, rng).value).toBe(10);
    expect(windValue({ mode: "fixed", value: 4 }, 0, rng, true).value).toBe(0);
    const cycle = windValue({ mode: "cycle", values: [2, -3] }, 0, rng);
    expect(cycle).toEqual({ value: 2, step: 1 });
    expect(windValue({ mode: "cycle", values: [2, -3] }, 1, rng)).toEqual({ value: -3, step: 2 });
    const range = windValue({ mode: "range", max: 5 }, 0, mulberry32(11));
    expect(Math.abs(range.value)).toBeLessThanOrEqual(5);
  });

  it("scales damage with speed, caps it and doubles a charged hit", () => {
    expect(damageFor(0, false)).toBe(12);
    expect(damageFor(400, false)).toBe(22);
    expect(damageFor(2000, false)).toBe(32);
    expect(damageFor(400, true)).toBe(44);
  });

  it("keeps the duel fair for the legacy wall heights", () => {
    for (const wallH of [0, 40, 118, 200]) {
      const level = testLevel({ arena: { wallH, wallW: 16 } });
      expect(levelProblems(level)).toEqual([]);
      expect(canReachOpponent(level), `wall ${wallH}`).toBe(true);
    }
  });

  it("reports malformed level data", () => {
    const broken = testLevel({
      id: 0,
      name: " ",
      arena: { wallH: -5, wallW: 99 },
      wind: { mode: "range", max: 50 },
      setup: { hp: { player: 0, bot: -1 }, first: "player" },
      ai: { errA: -1, errP: -1, thinkMin: 200, thinkMax: 100, ability: true },
      target: { kind: "turns", turns: 0 },
    });
    expect(levelProblems(broken).length).toBeGreaterThan(0);
    expect(canReachOpponent(broken)).toBe(false);
  });
});

describe("cat-vs-dog duel state", () => {
  it("maps player/bot HP and first turn onto the chosen sides", () => {
    const level = testLevel({ setup: { hp: { player: 80, bot: 120 }, first: "bot" } });
    const straight = beginDuel(level, ["L", "R"], level.setup.first, mulberry32(1));
    expect(straight.maxHp).toEqual({ L: 80, R: 120 });
    expect(straight.hp).toEqual({ L: 80, R: 120 });
    expect(straight.turn).toBe("R");

    const swapped = beginDuel(level, ["R", "L"], level.setup.first, mulberry32(1));
    expect(swapped.maxHp).toEqual({ L: 120, R: 80 });
    expect(swapped.turn).toBe("L");
  });

  it("heals the cat with a cooldown", () => {
    const level = testLevel({ loadout: { char: "cat", ability: true, autoAim: true } });
    const state = beginDuel(level, ["L", "R"], "player", mulberry32(2));
    state.hp.L = 50;
    applyAbility(state, 0, { level });
    expect(state.hp.L).toBe(72);
    expect(state.cd.L).toBe(4);
    applyAbility(state, 0, { level });
    expect(state.hp.L).toBe(72);
    expect(state.lastEvent?.type).toBe("heal");
  });

  it("charges the dog and doubles the next hit", () => {
    const level = testLevel({ loadout: { char: "dog", ability: true, autoAim: true } });
    const state = beginDuel(level, ["R", "L"], "player", mulberry32(2));
    applyAbility(state, 0, { level });
    expect(state.charged.R).toBe(true);
    expect(state.cd.R).toBe(3);
    beginShot(state, "R", 45, 90);
    resolveShot(state, sim({ hitSide: "L" }), { level });
    expect(state.hp.L).toBe(56);
    expect(state.charged.R).toBe(false);
  });

  it("swaps the turn and ticks the cooldown after a miss", () => {
    const level = testLevel();
    const state = beginDuel(level, ["L", "R"], "player", mulberry32(2));
    state.cd.R = 2;
    beginShot(state, "L", 45, 60);
    resolveShot(state, sim({ outcome: "ground", hitSide: undefined }), { level });
    expect(state.turn).toBe("R");
    expect(state.cd.R).toBe(1);
    expect(state.phase).toBe("aim");
    expect(state.shot).toBeNull();
  });

  it("ends the duel on a knockout", () => {
    const level = testLevel();
    const state = beginDuel(level, ["L", "R"], "player", mulberry32(2));
    state.hp.R = 5;
    beginShot(state, "L", 45, 90);
    resolveShot(state, sim({ hitSide: "R" }), { level });
    expect(state.phase).toBe("over");
    expect(state.winner).toBe("L");
  });
});
