import { describe, expect, it } from "vitest";
import {
  autoStep,
  applyAction,
  boardForSeed,
  canBuild,
  createGame,
  denoms,
  groupIdx,
  netWorth,
  rand,
  rentOf,
  validateTiles,
  type MonopolyState,
  type StartOptions,
} from "./logic";
import { levelConfig } from "./levels";

function startOptions(index = 1, overrides: Partial<StartOptions> = {}): StartOptions {
  const level = levelConfig(index);
  return {
    seed: level.seed,
    difficulty: level.difficulty,
    seatActor: [0, 2, 2],
    names: ["You", "Rex AI", "Nova AI"],
    levelNum: index,
    levelName: level.name,
    levelNote: level.note,
    objective: level.objective,
    turnLimit: level.turnLimit,
    potStart: level.potStart,
    startCash: level.startCash,
    aiCash: level.aiCash,
    ...overrides,
  };
}

function fresh(overrides: Partial<StartOptions> = {}, index = 1): MonopolyState {
  return createGame(startOptions(index, overrides));
}

describe("monopoly board generation", () => {
  it("is deterministic per seed and always passes the legacy invariants", () => {
    const a = boardForSeed(12345, 1500);
    const b = boardForSeed(12345, 1500);
    expect(a).toEqual(b);
    expect(validateTiles(a, 1500)).toBe(true);
    const c = boardForSeed(54321, 1500);
    expect(c.map((tile) => tile.name)).not.toEqual(a.map((tile) => tile.name));
    expect(validateTiles(c, 1500)).toBe(true);
  });

  it("seeds the match from the level options", () => {
    const one = fresh();
    const two = fresh();
    expect(one.tiles).toEqual(two.tiles);
    expect(one.turn).toBe(two.turn);
    expect(one.dice).toEqual(two.dice);
    expect(one.players).toHaveLength(3);
    expect(one.players[0]?.cash).toBe(2160);
    expect(one.players[1]?.cash).toBe(1220);
    expect(one.phase).toBe("roll");
  });

  it("keeps the seeded RNG sequence reproducible", () => {
    const one = fresh();
    const two = fresh();
    const first = [rand(one), rand(one), rand(one)];
    const second = [rand(two), rand(two), rand(two)];
    expect(first).toEqual(second);
  });
});

describe("monopoly rent and building rules", () => {
  it("doubles street rent for a full colour set and follows the house table", () => {
    const s = fresh();
    const group = groupIdx(s, 0).map((i) => ({ tile: s.tiles[i], i }));
    expect(group).toHaveLength(2);
    const [first, second] = group;
    if (!first?.tile || !second?.tile) throw new Error("group 0 missing");
    first.tile.owner = 0;
    expect(rentOf(s, first.i)).toBe(first.tile.rt?.[0] ?? 0);
    second.tile.owner = 0;
    expect(rentOf(s, first.i)).toBe(first.tile.rt?.[1] ?? 0);
    first.tile.level = 1;
    expect(rentOf(s, first.i)).toBe(first.tile.rt?.[2] ?? 0);
    first.tile.level = 5;
    expect(rentOf(s, first.i)).toBe(first.tile.rt?.[6] ?? 0);
  });

  it("prices railroads by count and utilities by dice", () => {
    const s = fresh();
    const rails = s.tiles.map((tile, i) => ({ tile, i })).filter(({ tile }) => tile.t === "rail");
    expect(rails).toHaveLength(4);
    rails.forEach((entry) => {
      entry.tile.owner = 0;
    });
    for (let n = 1; n <= 4; n += 1) {
      rails.forEach((entry, k) => {
        entry.tile.owner = k < n ? 0 : null;
      });
      const target = rails[n - 1];
      if (!target) continue;
      expect(rentOf(s, target.i)).toBe(25 * Math.pow(2, n - 1));
    }
    const utils = s.tiles.map((tile, i) => ({ tile, i })).filter(({ tile }) => tile.t === "util");
    const firstUtil = utils[0];
    const secondUtil = utils[1];
    if (!firstUtil || !secondUtil) throw new Error("utilities missing");
    firstUtil.tile.owner = 0;
    secondUtil.tile.owner = null;
    expect(rentOf(s, firstUtil.i, 7)).toBe(28);
    secondUtil.tile.owner = 0;
    expect(rentOf(s, firstUtil.i, 7)).toBe(70);
  });

  it("builds evenly across a colour set", () => {
    const s = fresh();
    const group = groupIdx(s, 0);
    for (const i of group) {
      const tile = s.tiles[i];
      if (tile) tile.owner = 0;
    }
    const p = s.players[0];
    if (!p) throw new Error("player missing");
    p.cash = 10000;
    s.phase = "roll";
    s.turn = 0;
    const [a, b] = group;
    if (a === undefined || b === undefined) throw new Error("group missing");
    expect(canBuild(s, 0, a)).toBe(true);
    expect(applyAction(s, { type: "build", i: a }, 0)).toBe(true);
    expect(s.tiles[a]?.level).toBe(1);
    expect(canBuild(s, 0, a)).toBe(false);
    expect(canBuild(s, 0, b)).toBe(true);
  });
});

describe("monopoly actions", () => {
  it("buys a pending deed and settles", () => {
    const s = fresh();
    s.phase = "buy";
    s.turn = 0;
    s.pending = 1;
    const p = s.players[0];
    if (!p) throw new Error("player missing");
    p.cash = 1000;
    expect(applyAction(s, { type: "buy" }, 0)).toBe(true);
    expect(s.tiles[1]?.owner).toBe(0);
    expect(s.phase).toBe("settle");
  });

  it("pays the jail fine and frees the player", () => {
    const s = fresh();
    s.phase = "roll";
    s.turn = 0;
    const p = s.players[0];
    if (!p) throw new Error("player missing");
    p.jail = 2;
    p.cash = 1000;
    expect(applyAction(s, { type: "jailPay" }, 0)).toBe(true);
    expect(p.jail).toBe(0);
    expect(p.cash).toBe(950);
  });

  it("applies a drawn card through the state machine", () => {
    const s = fresh();
    s.phase = "card";
    s.turn = 0;
    s.card = { deck: "C", i: 0 };
    s.auto = { type: "cardOk", seat: 0 };
    const p = s.players[0];
    if (!p) throw new Error("player missing");
    const cash = p.cash;
    expect(applyAction(s, { type: "cardOk" }, 0)).toBe(true);
    expect(s.card).toBeNull();
    expect(p.cash).toBe(cash + 200);
    expect(s.phase).toBe("moving");
  });

  it("bankrupts a player who cannot pay rent and ends the match", () => {
    const s = fresh();
    const prop = s.tiles.findIndex((tile) => tile.t === "prop");
    const tile = s.tiles[prop];
    const p = s.players[0];
    if (!tile || !p) throw new Error("setup missing");
    tile.owner = 1;
    p.cash = 0;
    p.pos = prop;
    s.phase = "moving";
    s.turn = 0;
    expect(applyAction(s, { type: "arrive" }, "sys")).toBe(true);
    expect(p.bankrupt).toBe(true);
    expect(s.phase).toBe("over");
    expect(s.campaignResult).toBe("lose");
  });

  it("ends on the turn limit with the richest player", () => {
    const s = fresh();
    s.turnLimit = 60;
    s.turns = 60;
    s.phase = "settle";
    expect(applyAction(s, { type: "settle" }, "sys")).toBe(true);
    expect(s.phase).toBe("over");
    expect(s.reason).toContain("Turn limit");
    expect(s.winner).not.toBeNull();
  });

  it("completes a non-win objective", () => {
    const s = fresh();
    s.objective = { type: "cash", value: 100, text: "Reach cash $100" };
    const p = s.players[0];
    if (!p) throw new Error("player missing");
    p.cash = 500;
    s.phase = "roll";
    s.turn = 0;
    expect(applyAction(s, { type: "roll" }, 0)).toBe(true);
    expect(s.phase).toBe("over");
    expect(s.campaignResult).toBe("win");
    expect(s.reason).toContain("Objective complete");
  });
});

describe("monopoly helpers", () => {
  it("breaks cash into bills", () => {
    expect(denoms(1234)).toEqual([2, 2, 0, 1, 1, 0, 4]);
    expect(denoms(0)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it("counts net worth as cash plus half of deeds and buildings", () => {
    const s = fresh();
    const p = s.players[0];
    const tile = s.tiles.find((t) => t.t === "prop");
    if (!p || !tile) throw new Error("setup missing");
    p.cash = 300;
    tile.owner = 0;
    tile.price = 200;
    tile.level = 2;
    tile.hc = 100;
    expect(netWorth(s, 0)).toBe(500);
  });

  it("autoplays an all-AI match to completion inside the turn cap", () => {
    const s = fresh({ seatActor: [2, 2, 2] });
    let steps = 0;
    while (s.phase !== "over" && steps < 20000) {
      if (!autoStep(s)) break;
      steps += 1;
    }
    expect(s.phase).toBe("over");
    expect(s.winner).not.toBeNull();
    expect(steps).toBeLessThan(20000);
  });
});
