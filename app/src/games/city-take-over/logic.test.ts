import { describe, expect, it } from "vitest";
import {
  CAPS,
  MAX_STARS,
  RECRUIT_CD,
  RECRUIT_N,
  applyCheat,
  capOf,
  checkEnd,
  cityAtPoint,
  cycleOwned,
  cycleTarget,
  nearestTarget,
  newGame,
  recruit,
  sendTroop,
  sideSummary,
  stepGame,
  upgradeCity,
  upgradeCost,
} from "./logic";
import type { CityLevelData, GameState } from "./logic";

const TEST_LEVEL: CityLevelData = {
  id: 1,
  name: "Test Field",
  hq: [2, 60, 1, 10],
  center: [1, -1, 6],
  pairs: [
    [200, 200, 0, -1, 8],
    [300, 300, 1, -1, 7],
  ],
  ai: { d: 1, j: 0, a: 0.5, ub: 0.5, sm: 0.5 },
  objective: { type: "conquer_all" },
};

function makeGame(seed = 42): GameState {
  return newGame(seed, TEST_LEVEL);
}

function city(state: GameState, index: number): GameState["b"][number] {
  const node = state.b[index];
  if (!node) throw new Error(`missing city ${index}`);
  return node;
}

function run(state: GameState, seconds: number): void {
  const steps = Math.ceil(seconds / 0.05);
  for (let i = 0; i < steps; i += 1) stepGame(state, 0.05, false);
}

function runUntilArrived(state: GameState, limit = 5000): void {
  let guard = 0;
  while (state.troops.length > 0 && guard < limit) {
    stepGame(state, 0.05, false);
    guard += 1;
  }
  expect(state.troops).toHaveLength(0);
}

describe("city-take-over rules", () => {
  it("builds the mirrored map with both headquarters", () => {
    const state = makeGame();
    expect(state.b).toHaveLength(7);
    expect(city(state, 0).owner).toBe(0);
    expect(city(state, 1).owner).toBe(1);
    expect(city(state, 2).owner).toBe(-1);
  });

  it("is deterministic for a given seed", () => {
    expect(newGame(7, TEST_LEVEL)).toEqual(newGame(7, TEST_LEVEL));
  });

  it("produces troops over time and respects the capacity", () => {
    const state = makeGame();
    state.aiOn = false;
    const hq = city(state, 0);
    hq.u = 10;
    stepGame(state, 1, false);
    expect(hq.u).toBeCloseTo(10 + 1.05, 5);

    hq.u = capOf(hq.s) - 0.01;
    stepGame(state, 2, false);
    expect(hq.u).toBe(capOf(hq.s));
  });

  it("sends troops, travels and reinforces your own city", () => {
    const state = makeGame();
    state.aiOn = false;
    const hq = city(state, 0);
    const center = city(state, 2);
    center.owner = 0;
    center.u = 5;
    hq.u = 40;
    expect(sendTroop(state, 0, 0, 2, 0.5)).toBe(true);
    expect(hq.u).toBe(20);
    expect(state.troops).toHaveLength(1);
    runUntilArrived(state);
    expect(center.u).toBeGreaterThan(5);
    expect(center.owner).toBe(0);
  });

  it("captures a neutral city when arriving troops exceed its garrison", () => {
    const state = makeGame();
    state.aiOn = false;
    const hq = city(state, 0);
    hq.u = 40;
    city(state, 2).u = 6;
    expect(sendTroop(state, 0, 0, 2, 0.5)).toBe(true);
    runUntilArrived(state);
    expect(city(state, 2).owner).toBe(0);
  });

  it("rejects invalid marches", () => {
    const state = makeGame();
    const hq = city(state, 0);
    hq.u = 40;
    expect(sendTroop(state, 0, 2, 2, 0.5)).toBe(false);
    expect(sendTroop(state, 0, 1, 2, 0.5)).toBe(false);
    hq.u = 1;
    expect(sendTroop(state, 0, 0, 2, 0.5)).toBe(false);
  });

  it("keeps a strong rival city when the attack is too small", () => {
    const state = makeGame();
    state.aiOn = false;
    city(state, 0).u = 40;
    city(state, 1).u = 100;
    sendTroop(state, 0, 0, 1, 0.25);
    runUntilArrived(state);
    expect(city(state, 1).owner).toBe(1);
  });

  it("recruits a batch with a cooldown", () => {
    const state = makeGame();
    state.aiOn = false;
    const hq = city(state, 0);
    hq.u = 0;
    hq.rc = 0;
    expect(recruit(state, 0, 0)).toBe(true);
    expect(hq.u).toBe(RECRUIT_N);
    expect(hq.rc).toBe(RECRUIT_CD);
    expect(recruit(state, 0, 0)).toBe(false);
    run(state, RECRUIT_CD + 0.1);
    expect(hq.rc).toBe(0);
    expect(recruit(state, 0, 0)).toBe(true);
  });

  it("upgrades cities by spending troops", () => {
    const state = makeGame();
    const hq = city(state, 0);
    hq.s = 1;
    hq.u = 100;
    expect(upgradeCity(state, 0, 0)).toBe(true);
    expect(hq.s).toBe(2);
    expect(hq.u).toBe(75);
    hq.s = MAX_STARS - 1;
    expect(upgradeCity(state, 0, 0)).toBe(false);
    expect(upgradeCity(state, 0, 2)).toBe(false);
    hq.s = 0;
    hq.u = 10;
    expect(upgradeCity(state, 0, 0)).toBe(false);
  });

  it("applies every legacy cheat", () => {
    const state = makeGame();
    const hq = city(state, 0);
    const rival = city(state, 1);
    hq.u = capOf(hq.s) - 5;
    applyCheat(state, "troops", -1);
    expect(hq.u).toBe(capOf(hq.s));

    applyCheat(state, "upgrade", -1);
    expect(hq.s).toBe(MAX_STARS - 1);

    applyCheat(state, "weaken", -1);
    expect(rival.u).toBe(1);

    applyCheat(state, "freeze", -1);
    expect(state.aiOn).toBe(false);
    applyCheat(state, "freeze", -1);
    expect(state.aiOn).toBe(true);

    applyCheat(state, "turbo", -1);
    expect(state.boost).toBe(5);
    applyCheat(state, "turbo", -1);
    expect(state.boost).toBe(1);

    applyCheat(state, "capture", 1);
    expect(rival.owner).toBe(0);
    expect(rival.u).toBe(10);
  });

  it("detects victories, defeats and eliminations", () => {
    const won = makeGame();
    for (const node of won.b) node.owner = 0;
    checkEnd(won);
    expect(won.over).toBe(true);
    expect(won.winner).toBe(0);

    const lost = makeGame();
    for (const node of lost.b) node.owner = 1;
    lost.troops = [];
    checkEnd(lost);
    expect(lost.winner).toBe(1);

    const eliminated = makeGame();
    for (const node of eliminated.b) {
      if (node.owner === 0) node.owner = 1;
    }
    eliminated.troops = [];
    checkEnd(eliminated);
    expect(eliminated.winner).toBe(1);
  });

  it("cycles selection and targets", () => {
    const state = makeGame();
    city(state, 2).owner = 0;
    expect(cycleOwned(state, 0, -1, 1)).toBe(0);
    expect(cycleOwned(state, 0, 0, 1)).toBe(2);
    expect(cycleOwned(state, 0, 2, 1)).toBe(0);
    expect(cycleOwned(state, 0, 0, -1)).toBe(2);

    expect(cycleTarget(state, 0, -1, 1)).toBe(1);
    expect(cycleTarget(state, 0, 1, 1)).toBe(2);
    expect(cycleTarget(state, 0, 1, -1)).toBe(6);
  });

  it("finds the nearest non-owned target", () => {
    const state = makeGame();
    expect(nearestTarget(state, 0, 0)).toBe(5);
    expect(cityAtPoint(state, city(state, 0).x, city(state, 0).y)).toBe(0);
    expect(cityAtPoint(state, 400, 500)).toBe(-1);
  });

  it("summarises each side", () => {
    const state = makeGame();
    expect(sideSummary(state, 0)).toEqual({ cities: 1, troops: 60 });
    expect(sideSummary(state, 1)).toEqual({ cities: 1, troops: 10 });
  });

  it("runs the AI deterministically", () => {
    const a = newGame(1234, TEST_LEVEL);
    const b = newGame(1234, TEST_LEVEL);
    for (let i = 0; i < 600; i += 1) {
      stepGame(a, 0.05, true);
      stepGame(b, 0.05, true);
    }
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
  });

  it("exposes the legacy stat tables", () => {
    expect(capOf(0)).toBe(CAPS[0]);
    expect(capOf(99)).toBe(CAPS[CAPS.length - 1]);
    expect(upgradeCost(MAX_STARS - 1)).toBeNull();
    expect(upgradeCost(0)).toBe(20);
  });
});
