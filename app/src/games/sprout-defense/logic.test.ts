import { describe, expect, it, vi } from "vitest";
import {
  COLS,
  DT,
  PLANTS,
  ZOMBIES,
  act,
  mulberry32,
  newState,
  plantBot,
  step,
  verifyLevel,
  weakestLane,
  zombieBot,
  type SproutState,
} from "./logic";
import { levelConfig, randomLevel } from "./levels";

function campaignState(index: number): SproutState {
  const level = levelConfig(index);
  const at = level.first === "zombies" ? 3 : 12;
  return newState({
    mode: "pve",
    lanes: level.lanes,
    plants: level.plants,
    zombies: level.zombies,
    waves: level.waves.map((wave) => ({ ...wave, t: wave.t + at })),
    sides: ["plants", "zombies"],
    first: level.first,
    sunStart: level.sun,
    sunInc: level.sunInc,
    brainStart: 0,
    brainInc: 0,
    hpMul: level.hpMul,
    spdMul: level.spdMul,
    seed: level.seed,
  });
}

function emptyState(): SproutState {
  return newState({
    mode: "pve",
    lanes: 1,
    plants: ["seed", "bloom", "bark", "frost", "bomb"],
    zombies: ["walker", "runner", "tank", "leaper"],
    sides: ["plants", "zombies"],
    first: "plants",
    sunStart: 500,
    seed: 7,
  });
}

describe("sprout defense rules", () => {
  it("keeps the legacy board constants and unit tables", () => {
    expect(COLS).toBe(9);
    expect(DT).toBe(0.05);
    expect(Object.keys(PLANTS)).toEqual(["seed", "bloom", "bark", "frost", "bomb"]);
    expect(PLANTS.seed).toMatchObject({ cost: 100, hp: 100, dmg: 20, rate: 1.4 });
    expect(PLANTS.bark.hp).toBe(700);
    expect(PLANTS.bomb.dmg).toBe(400);
    expect(ZOMBIES.walker).toMatchObject({ cost: 50, hp: 100, speed: 0.22, dps: 25, threat: 1 });
    expect(ZOMBIES.leaper.leap).toBe(true);
  });

  it("creates deterministic state and locks the second side", () => {
    const first = emptyState();
    const second = emptyState();
    expect(first.id).toBe(second.id);
    expect(first.lock.zombies).toBe(5);
    expect(first.res.zombies).toBe(25);
    expect(first.lock.plants).toBe(0);
  });

  it("enforces cost, cooldown, bounds and occupied cells", () => {
    const state = emptyState();
    expect(act(state, "plants", { type: "place", kind: "seed", lane: 0, col: 2 })).toBeNull();
    expect(state.res.plants).toBe(400);
    expect(act(state, "plants", { type: "place", kind: "seed", lane: 0, col: 2 })).toBe("occ");
    expect(act(state, "plants", { type: "place", kind: "seed", lane: 0, col: 3 })).toBe("onCd");
    expect(act(state, "plants", { type: "place", kind: "bark", lane: 1, col: 3 })).toBe("bad");
    expect(act(state, "plants", { type: "place", kind: "bloom", lane: 0, col: 3 })).toBeNull();
    expect(act(state, "zombies", { type: "spawn", kind: "walker", lane: 0 })).toBe("locked");
    expect(act(state, "plants", { type: "spawn", kind: "walker", lane: 0 })).toBe("bad");
  });

  it("shoots, produces sun and explodes bombs", () => {
    const state = emptyState();
    act(state, "plants", { type: "place", kind: "seed", lane: 0, col: 0 });
    act(state, "plants", { type: "place", kind: "bloom", lane: 0, col: 1 });
    act(state, "plants", { type: "place", kind: "bomb", lane: 0, col: 4 });
    state.zombies.push({ id: 99, kind: "walker", lane: 0, x: 5, hp: 100, maxHp: 100, slow: 0, leaped: false });
    const sunBefore = state.res.plants;
    for (let i = 0; i < 20; i += 1) step(state);
    expect(state.shots.length).toBeGreaterThan(0);
    expect(state.res.plants).toBeGreaterThan(sunBefore);
    expect(state.fx.length).toBeGreaterThan(0);
    expect(state.zombies.find((zombie) => zombie.id === 99)?.hp ?? 0).toBeLessThan(100);
  });

  it("slows with frost and lets leapers jump the first plant", () => {
    const state = emptyState();
    act(state, "plants", { type: "place", kind: "frost", lane: 0, col: 4 });
    state.zombies.push({ id: 5, kind: "walker", lane: 0, x: 6, hp: 100, maxHp: 100, slow: 0, leaped: false });
    for (let i = 0; i < 30; i += 1) step(state);
    expect(state.zombies.find((zombie) => zombie.id === 5)?.slow ?? 0).toBeGreaterThan(0);

    const leaperState = emptyState();
    act(leaperState, "plants", { type: "place", kind: "bark", lane: 0, col: 5 });
    leaperState.zombies.push({ id: 6, kind: "leaper", lane: 0, x: 6.2, hp: 140, maxHp: 140, slow: 0, leaped: false });
    step(leaperState);
    expect(leaperState.zombies.find((zombie) => zombie.id === 6)?.leaped).toBe(true);
  });

  it("loses when a zombie reaches the left edge", () => {
    const state = emptyState();
    state.zombies.push({ id: 1, kind: "walker", lane: 0, x: 0.01, hp: 100, maxHp: 100, slow: 0, leaped: false });
    step(state);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe("zombies");
  });

  it("wins when every scripted wave is cleared", () => {
    const state = emptyState();
    state.waves = [{ t: 0, kind: "walker", lane: 0 }];
    step(state);
    expect(state.zombies).toHaveLength(1);
    state.zombies = [];
    step(state);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe("plants");
  });

  it("targets the weakest lane deterministically", () => {
    const state = emptyState();
    state.lanes = 3;
    state.plants.push({ id: 1, kind: "seed", lane: 0, col: 1, hp: 100, cd: 0 });
    state.plants.push({ id: 2, kind: "bark", lane: 1, col: 1, hp: 700, cd: 0 });
    expect(weakestLane(state)).toBe(2);
  });

  it("runs the zombie bot from a seeded RNG", () => {
    const first = emptyState();
    first.lanes = 5;
    first.lock.zombies = 0;
    first.res.zombies = 500;
    const second = emptyState();
    second.lanes = 5;
    second.lock.zombies = 0;
    second.res.zombies = 500;
    expect(zombieBot(first, mulberry32(42))).toEqual(zombieBot(second, mulberry32(42)));
  });

  it("beats level 1 with the reference plant bot", () => {
    const state = campaignState(1);
    let guard = 0;
    while (state.phase === "play" && guard < 20000) {
      guard += 1;
      if (state.tick % 5 === 0) {
        const action = plantBot(state);
        if (action) act(state, "plants", action);
      }
      step(state);
    }
    expect(state.winner).toBe("plants");
    expect(verifyLevel(levelConfig(1))).toBe(true);
  });

  it("rejects an impossible level", () => {
    expect(
      verifyLevel({
        lanes: 5,
        plants: ["seed"],
        zombies: ["walker"],
        sun: 0,
        sunInc: 0,
        hpMul: 3,
        spdMul: 2,
        first: "plants",
        waves: Array.from({ length: 30 }, (_, index) => ({ t: index * 0.2, kind: "walker" as const, lane: 0 })),
      }),
    ).toBe(false);
  });

  it("never uses Math.random in level generation", () => {
    const spy = vi.spyOn(Math, "random");
    randomLevel(4242);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
