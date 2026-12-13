import { describe, expect, it } from "vitest";
import {
  BASE_Y,
  BOARD,
  POCKETS,
  POCKET_R,
  R_COIN,
  R_STR,
  WALL,
  aiAim,
  allStopped,
  cloneCoins,
  countColor,
  createSeededRandom,
  isObjectiveMet,
  makeCoins,
  makeStriker,
  objectiveFailed,
  objectiveText,
  predictPath,
  shotVel,
  stepPhysics,
  type CarromLevel,
  type CarromState,
} from "./logic";

function emptyState(): CarromState {
  return {
    coins: [],
    striker: makeStriker("w"),
    turn: "w",
    turnId: 0,
    phase: "aim",
    scores: { w: 0, b: 0 },
    winner: null,
    note: "",
    levelId: 1,
    levelName: "test",
    levelMode: "trick",
    shotsUsed: 0,
    shotsLimit: null,
    objective: { type: "pocket", color: "white", count: 1 },
  };
}

function trickLevel(): CarromLevel {
  return {
    id: 1,
    name: "Test",
    mode: "trick",
    coins: [{ x: 220, y: 220, c: "white" }],
    objective: { type: "pocket", color: "white", count: 1 },
    shots: 2,
    ai: null,
    turn: "w",
    note: "",
  };
}

describe("carrom layout", () => {
  it("builds the standard 19-coin layout", () => {
    const coins = makeCoins();
    expect(coins).toHaveLength(19);
    expect(countColor(coins, "white")).toBe(9);
    expect(countColor(coins, "black")).toBe(9);
    expect(coins.filter((coin) => coin.queen)).toHaveLength(1);
  });

  it("clones level coins and keeps the queen flag", () => {
    const coins = cloneCoins([
      { x: 220, y: 220, c: "queen", q: true },
      { x: 100, y: 100, c: "black" },
    ]);
    expect(coins).toHaveLength(2);
    expect(coins[0]?.queen).toBe(true);
    expect(coins[1]?.queen).toBe(false);
    expect(coins[1]?.color).toBe("black");
  });
});

describe("carrom objectives", () => {
  it("tracks pocket objectives and shot limits", () => {
    const level = trickLevel();
    const state = emptyState();
    state.coins = cloneCoins(level.coins);

    expect(isObjectiveMet(state, level)).toBe(false);
    state.shotsUsed = 2;
    expect(objectiveFailed(state, level)).toBe(true);

    const coin = state.coins[0];
    if (coin) coin.pocketed = true;
    expect(isObjectiveMet(state, level)).toBe(true);
    expect(objectiveFailed(state, level)).toBe(false);
  });

  it("tracks win objectives and queen objectives", () => {
    const duel: CarromLevel = {
      ...trickLevel(),
      mode: "duel",
      shots: null,
      ai: { err: 0.2, powMin: 0.5, powVar: 0.3 },
      coins: [
        { x: 220, y: 220, c: "queen", q: true },
        { x: 180, y: 260, c: "white" },
      ],
      objective: { type: "win", color: "white" },
    };
    const state = emptyState();
    state.coins = cloneCoins(duel.coins);
    expect(isObjectiveMet(state, duel)).toBe(false);
    for (const coin of state.coins) {
      if (coin.color === "white") coin.pocketed = true;
    }
    expect(isObjectiveMet(state, duel)).toBe(true);

    const queenTarget: CarromLevel = { ...duel, objective: { type: "pocket", target: "queen", count: 1 } };
    expect(isObjectiveMet(state, queenTarget)).toBe(false);
    const queen = state.coins.find((coin) => coin.queen);
    if (queen) queen.pocketed = true;
    expect(isObjectiveMet(state, queenTarget)).toBe(true);
  });

  it("describes objectives like the legacy HUD", () => {
    const level = trickLevel();
    expect(objectiveText(level)).toBe("Pocket 1 white coin in 2 shots");
    expect(objectiveText({ ...level, objective: { type: "win", color: "white" } })).toBe("Win the duel");
  });
});

describe("carrom physics", () => {
  it("pockets a coin that reaches a pocket", () => {
    const state = emptyState();
    const pocket = POCKETS[0] ?? [30, 30];
    state.coins = cloneCoins([{ x: pocket[0], y: pocket[1], c: "white" }]);
    stepPhysics(state);
    expect(state.coins[0]?.pocketed).toBe(true);
  });

  it("keeps coins inside the walls", () => {
    const state = emptyState();
    state.coins = cloneCoins([{ x: 100, y: 100, c: "white" }]);
    const coin = state.coins[0];
    if (!coin) throw new Error("missing coin");
    coin.vx = -4000;
    coin.vy = -4000;
    for (let step = 0; step < 30; step += 1) stepPhysics(state);
    expect(coin.x).toBeGreaterThanOrEqual(WALL + R_COIN - 0.001);
    expect(coin.y).toBeGreaterThanOrEqual(WALL + R_COIN - 0.001);
    expect(coin.x).toBeLessThanOrEqual(BOARD - WALL - R_COIN + 0.001);
    expect(coin.y).toBeLessThanOrEqual(BOARD - WALL - R_COIN + 0.001);
  });

  it("separates overlapping coins", () => {
    const state = emptyState();
    state.coins = cloneCoins([
      { x: 220, y: 220, c: "white" },
      { x: 226, y: 220, c: "black" },
    ]);
    stepPhysics(state);
    const a = state.coins[0];
    const b = state.coins[1];
    if (!a || !b) throw new Error("missing coins");
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(R_COIN * 2 - 0.01);
  });

  it("reports when every body is at rest", () => {
    const state = emptyState();
    expect(allStopped(state)).toBe(true);
    state.striker.vx = 40;
    expect(allStopped(state)).toBe(false);
    state.striker.vx = 0;
    expect(allStopped(state)).toBe(true);
  });

  it("scales shot speed with power", () => {
    const soft = shotVel(0, 0);
    const hard = shotVel(0, 1);
    expect(soft.vx).toBeCloseTo(260);
    expect(hard.vx).toBeCloseTo(900);
    expect(soft.vy).toBeCloseTo(0);
  });
});

describe("carrom AI and hints", () => {
  it("aims at a black coin from the top baseline", () => {
    const state = emptyState();
    state.coins = cloneCoins([{ x: 220, y: 200, c: "black" }]);
    const aim = aiAim(state, () => 0.5);
    expect(aim).not.toBeNull();
    if (!aim) return;
    expect(aim.sx).toBeGreaterThanOrEqual(70);
    expect(aim.sx).toBeLessThanOrEqual(370);
    expect(Number.isFinite(aim.angle)).toBe(true);
    expect(aim.power).toBeCloseTo(0.62 + 0.5 * 0.38);
  });

  it("returns null when there is nothing for the AI to hit", () => {
    const state = emptyState();
    state.coins = cloneCoins([{ x: 220, y: 200, c: "white" }]);
    expect(aiAim(state, () => 0.5)).toBeNull();
  });

  it("predicts a straight hit on the first coin in the path", () => {
    const state = emptyState();
    state.striker.x = 220;
    state.striker.y = BASE_Y.w;
    state.coins = cloneCoins([{ x: 220, y: 200, c: "white" }]);
    const path = predictPath(state, -Math.PI / 2);
    expect(path.hit).not.toBeNull();
    expect(path.hit?.coin.color).toBe("white");
    expect(path.pts.length).toBeGreaterThan(1);
  });

  it("keeps the seeded RNG deterministic", () => {
    const a = createSeededRandom(42);
    const b = createSeededRandom(42);
    for (let index = 0; index < 6; index += 1) expect(a()).toBe(b());
  });

  it("exposes the pocket radius used by the magnet cheat", () => {
    expect(POCKET_R).toBeGreaterThan(R_COIN);
    expect(R_STR).toBeGreaterThan(R_COIN);
  });
});
