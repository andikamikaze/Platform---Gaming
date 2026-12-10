import { describe, expect, it } from "vitest";
import {
  MAX_LV,
  applyAction,
  atkPow,
  battleResolve,
  campAlive,
  cityNode,
  counterMul,
  endTurnFor,
  genMap,
  healTick,
  mixUnits,
  newState,
  prodTick,
  rng,
  runBotTurn,
  scoreOf,
  tot,
  zeroUnits,
} from "./logic";
import type { RoeLevelData, Units } from "./logic";
import {
  ROE_LEVELS,
  generateEndlessLevel,
  isRoeLevelSolvable,
  levelFor,
  validateRoeLevel,
} from "./levels";

function units(partial: Partial<Units>): Units {
  return { ...zeroUnits(), ...partial };
}

describe("rise-of-empires rng and map", () => {
  it("matches the legacy mulberry-style rng sequence", () => {
    const next = rng(1361);
    expect([next(), next(), next(), next(), next()]).toEqual([
      0.483492641011253, 0.8048522174358368, 0.8474606261588633, 0.7454318644013256,
      0.9549333197064698,
    ]);
    const other = rng(0x9e3779b9);
    expect([other(), other()]).toEqual([0.3588899802416563, 0.10590326134115458]);
  });

  it("builds the same battlefield for a seed and honours the map guarantees", () => {
    for (const seed of [1361, 1750, 10806, 15966]) {
      const a = genMap(seed);
      const b = genMap(seed);
      expect(a.nodes).toEqual(b.nodes);
      expect(a.nodes.filter((node) => node.type === "city")).toHaveLength(2);
      expect(a.nodes.length).toBeGreaterThanOrEqual(20);
      expect(a.nodes.filter((node) => node.type === "camp" && node.tier === 1).length).toBeGreaterThanOrEqual(2);
      for (const city of a.nodes.filter((node) => node.type === "city")) {
        const near = (type: string, radius: number): boolean =>
          a.nodes.some(
            (node) => node.type === type && Math.hypot(node.col - city.col, node.row - city.row) <= radius,
          );
        expect(near("farm", 3.5)).toBe(true);
        expect(near("forest", 3.5)).toBe(true);
        expect(near("quarry", 3.5)).toBe(true);
        expect(near("gold", 4.5)).toBe(true);
      }
    }
  });

  it("starts from the legacy level table", () => {
    expect(ROE_LEVELS).toHaveLength(100);
    const first = levelFor(1);
    const last = levelFor(100);
    expect(first.name).toBe("Perkemahan Pertama");
    expect(last.name).toBe("Kejatuhan Kaisar");
    expect(first.seed).toBe(1361);
    expect(last.seed).toBe(10806);
  });
});

describe("rise-of-empires match setup", () => {
  it("builds the legacy starting state", () => {
    const state = newState(levelFor(1), 1);
    const me = state.players[0];
    const enemy = state.players[1];
    expect(state.levelNum).toBe(1);
    expect(state.levelName).toBe("Perkemahan Pertama");
    expect(state.levelEndless).toBe(false);
    expect(state.first).toBe(0);
    expect(state.current).toBe(0);
    expect(me.hp).toBe(100);
    expect(enemy.hp).toBe(80);
    expect(tot(me.army)).toBe(20);
    expect(tot(enemy.army)).toBe(8);
    expect(me.slots[4]).toEqual({ type: "tc", level: 1 });
    expect(me.slots[0]).toEqual({ type: "farm", level: 1 });
    expect(me.slots[1]).toEqual({ type: "lumber", level: 1 });
    expect(me.slots[2]).toEqual({ type: "barracks", level: 1 });
    expect(state.cheats.botPassive).toBe(true);
    expect(cityNode(state, 0).owner).toBe(0);
    expect(cityNode(state, 1).owner).toBe(1);
  });

  it("is deterministic for a coin-flip start", () => {
    const a = newState(levelFor(2), 2);
    const b = newState(levelFor(2), 2);
    expect(a.first).toBe(b.first);
    expect(a.map.nodes).toEqual(b.map.nodes);
    expect([0, 1]).toContain(a.first);
  });
});

describe("rise-of-empires actions", () => {
  it("enforces turn order and the central town-center slot", () => {
    const state = newState(levelFor(1), 1);
    state.players[0].res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
    expect(applyAction(state, 1, { type: "build", slot: 3, btype: "quarry" })).toBe(false);
    expect(applyAction(state, 0, { type: "build", slot: 4, btype: "farm" })).toBe(false);
    expect(applyAction(state, 0, { type: "build", slot: 3, btype: "quarry" })).toBe(true);
    expect(state.players[0].slots[3]).toEqual({ type: "quarry", level: 1 });
    expect(applyAction(state, 0, { type: "build", slot: 3, btype: "farm" })).toBe(false);
  });

  it("upgrades the town center first, then other buildings", () => {
    const state = newState(levelFor(1), 1);
    const me = state.players[0];
    me.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
    expect(applyAction(state, 0, { type: "upgrade", slot: 3 })).toBe(false);
    expect(applyAction(state, 0, { type: "upgrade", slot: 4 })).toBe(true);
    expect(me.slots[4]?.level).toBe(2);
    expect(applyAction(state, 0, { type: "upgrade", slot: 0 })).toBe(true);
    expect(me.slots[0]?.level).toBe(2);
    me.slots[4] = { type: "tc", level: MAX_LV };
    expect(applyAction(state, 0, { type: "upgrade", slot: 4 })).toBe(false);
  });

  it("trains batches only with a barracks, and siege at level 2", () => {
    const state = newState(levelFor(1), 1);
    const me = state.players[0];
    me.res = { food: 9000, wood: 9000, stone: 9000, gold: 9000 };
    const inf = me.army.inf;
    expect(applyAction(state, 0, { type: "train", kind: "inf", n: 1 })).toBe(true);
    expect(me.army.inf).toBe(inf + 5);
    expect(applyAction(state, 0, { type: "train", kind: "sie", n: 1 })).toBe(false);
    me.slots[2] = { type: "barracks", level: 2 };
    expect(applyAction(state, 0, { type: "train", kind: "sie", n: 3 })).toBe(true);
    expect(me.army.sie).toBe(15);
  });

  it("marches, gathers and returns home", () => {
    const state = newState(levelFor(1), 1);
    state.cheats.botPassive = true;
    const home = cityNode(state, 0);
    const farm = state.map.nodes
      .filter((node) => node.type === "farm")
      .sort((a, b) => Math.hypot(a.col - home.col, a.row - home.row) - Math.hypot(b.col - home.col, b.row - home.row))[0];
    expect(farm).toBeDefined();
    if (!farm) return;
    const before = state.players[0].res.food;
    const army = { ...state.players[0].army };
    expect(applyAction(state, 0, { type: "march", target: farm.id, units: army })).toBe(true);
    expect(state.players[0].marches).toHaveLength(1);
    for (let turn = 0; turn < 12 && state.players[0].marches.length > 0; turn += 1) {
      endTurnFor(state, 0);
      endTurnFor(state, 1);
    }
    expect(state.players[0].marches).toHaveLength(0);
    expect(state.log.some((entry) => entry.m.includes("mengumpulkan"))).toBe(true);
    expect(state.players[0].res.food).toBeGreaterThan(before);
  });

  it("fights a camp for loot and marks it cleared", () => {
    const state = newState(levelFor(1), 1);
    state.cheats.botPassive = true;
    const camp = state.map.nodes.find((node) => node.type === "camp" && node.tier === 1);
    expect(camp).toBeDefined();
    if (!camp) return;
    state.players[0].army = units({ inf: 300 });
    expect(applyAction(state, 0, { type: "march", target: camp.id, units: { ...state.players[0].army } })).toBe(true);
    for (let turn = 0; turn < 12 && state.players[0].stats.wins === 0; turn += 1) {
      endTurnFor(state, 0);
      endTurnFor(state, 1);
    }
    expect(state.players[0].stats.wins).toBe(1);
    expect(state.log.some((entry) => entry.m.includes("menang di camp"))).toBe(true);
    expect(camp.clearedUntil).toBeGreaterThan(0);
    expect(campAlive(state, camp)).toBe(false);
  });

  it("sieges the enemy city and wins at zero HP", () => {
    const state = newState(levelFor(1), 1);
    state.cheats.botPassive = true;
    const enemyCity = cityNode(state, 1);
    state.players[1].army = zeroUnits();
    state.players[1].hp = 20;
    state.players[0].army = units({ inf: 100, sie: 50 });
    expect(applyAction(state, 0, { type: "march", target: enemyCity.id, units: { ...state.players[0].army } })).toBe(true);
    for (let turn = 0; turn < 20 && state.winner === null; turn += 1) {
      endTurnFor(state, 0);
      if (state.winner === null) endTurnFor(state, 1);
    }
    expect(state.winner).toBe(0);
    expect(state.reason).toContain("rata dengan tanah");
  });

  it("recalls a march and blocks actions after the match ends", () => {
    const state = newState(levelFor(1), 1);
    const farm = state.map.nodes.find((node) => node.type === "farm");
    expect(farm).toBeDefined();
    if (!farm) return;
    applyAction(state, 0, {
      type: "march",
      target: farm.id,
      units: mixUnits(state.players[0].army, 0.5),
    });
    const march = state.players[0].marches[0];
    expect(march).toBeDefined();
    if (!march) return;
    expect(applyAction(state, 0, { type: "recall", id: march.id })).toBe(true);
    expect(march.phase).toBe("back");
    expect(applyAction(state, 0, { type: "surrender" })).toBe(true);
    expect(state.winner).toBe(1);
    expect(applyAction(state, 0, { type: "end" })).toBe(false);
  });
});

describe("rise-of-empires battle math", () => {
  it("applies rock-paper-scissors counters", () => {
    expect(counterMul("inf", "cav")).toBe(1.5);
    expect(counterMul("cav", "arc")).toBe(1.5);
    expect(counterMul("arc", "inf")).toBe(1.5);
    expect(counterMul("cav", "inf")).toBe(1);
    expect(atkPow(units({ inf: 1 }), units({ cav: 1 }), 0)).toBeGreaterThan(
      atkPow(units({ inf: 1 }), units({ inf: 1 }), 0),
    );
    expect(atkPow(units({ sie: 1 }), null, 40)).toBeGreaterThan(atkPow(units({ sie: 1 }), null, 0));
  });

  it("resolves battles deterministically from the state rng", () => {
    const a = battleResolve(units({ inf: 10 }), units({ cav: 5 }), 0, rng(7));
    const b = battleResolve(units({ inf: 10 }), units({ cav: 5 }), 0, rng(7));
    expect(a).toEqual(b);
    expect(a.win).toBe(true);
    expect(a.rounds).toBeLessThanOrEqual(10);
    expect(tot(a.attSurv) + tot(a.attLoss)).toBe(10);
    expect(tot(a.defSurv) + tot(a.defLoss)).toBe(5);
  });

  it("mixes army fractions and never sends zero when an army exists", () => {
    const army = units({ inf: 10, cav: 5, arc: 5 });
    expect(mixUnits(army, 0.25)).toEqual({ inf: 2, cav: 1, arc: 1, sie: 0 });
    expect(mixUnits(army, 1)).toEqual(army);
    expect(tot(mixUnits(units({ inf: 1 }), 0.25))).toBe(1);
  });
});

describe("rise-of-empires economy and bot", () => {
  it("produces resources and heals wounded at the hospital", () => {
    const state = newState(levelFor(1), 1);
    const me = state.players[0];
    me.slots = Array.from({ length: 9 }, (_, i) =>
      i === 4
        ? { type: "tc", level: 1 }
        : i === 0
          ? { type: "farm", level: 2 }
          : i === 1
            ? { type: "hospital", level: 1 }
            : null,
    );
    me.res = { food: 200, wood: 0, stone: 0, gold: 0 };
    me.wounded = units({ inf: 10 });
    me.army = zeroUnits();
    prodTick(me);
    expect(me.res.food).toBe(260);
    healTick(me);
    expect(me.army.inf).toBe(6);
    expect(me.wounded.inf).toBe(4);
    expect(me.res.food).toBe(248);
  });

  it("runs a deterministic bot turn and hands the turn back", () => {
    const state = newState(levelFor(3), 3);
    state.current = 1;
    state.first = 0;
    const round = state.round;
    runBotTurn(state, 1);
    expect(state.current).toBe(0);
    expect(state.round).toBe(round + 1);
    expect(state.log.length).toBeGreaterThan(0);
  });

  it("supports the legacy cheats", () => {
    const state = newState(levelFor(1), 1);
    const me = state.players[0];
    const food = me.res.food;
    expect(applyAction(state, 0, { type: "cheat", cheat: "res" })).toBe(true);
    expect(me.res.food).toBeGreaterThan(food);
    const inf = me.army.inf;
    expect(applyAction(state, 0, { type: "cheat", cheat: "troops" })).toBe(true);
    expect(me.army.inf).toBe(inf + 20);
    expect(applyAction(state, 0, { type: "cheat", cheat: "passive" })).toBe(true);
    expect(state.cheats.botPassive).toBe(false);
    expect(applyAction(state, 0, { type: "cheat", cheat: "win" })).toBe(true);
    expect(state.winner).toBe(0);
    expect(applyAction(state, 1, { type: "cheat", cheat: "res" })).toBe(false);
  });

  it("scores a finished match", () => {
    const state = newState(levelFor(1), 1);
    expect(scoreOf(state, 0)).toBeGreaterThanOrEqual(0);
  });
});

describe("rise-of-empires levels", () => {
  it("flags broken level data", () => {
    const broken = {
      id: 0,
      name: " ",
      seed: -1,
      first: "nope",
      botCap: 0,
      botAggro: 99,
      pRes: { food: -1 },
      pSlots: ["tc"],
      pLv: 9,
    } as unknown as RoeLevelData;
    const problems = validateRoeLevel(broken, 5);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.every((problem) => problem.severity === "error")).toBe(true);
  });

  it("accepts the legacy campaign and generated levels", () => {
    expect(validateRoeLevel(levelFor(1), 1)).toEqual([]);
    expect(validateRoeLevel(levelFor(100), 100)).toEqual([]);
    expect(validateRoeLevel(generateEndlessLevel(101), 101)).toEqual([]);
  });

  it("finds levels 1 and 100 playable", () => {
    expect(isRoeLevelSolvable(levelFor(1))).toBe(true);
    expect(isRoeLevelSolvable(levelFor(100))).toBe(true);
  });
});
