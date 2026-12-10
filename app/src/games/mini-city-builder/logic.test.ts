import { describe, expect, it } from "vitest";
import {
  BUILDINGS,
  GRID,
  MIN_FRONTAGE,
  applyEvent,
  canPlace,
  capacityOf,
  cellAt,
  counts,
  demands,
  demolish,
  economy,
  emptyGrid,
  endlessLevel,
  fallbackMap,
  frontageCells,
  generateBase,
  greedyAction,
  makeCity,
  makeMap,
  mulberry32,
  place,
  scoreOf,
  simulateWin,
  tickCity,
  validateCityLevel,
  type Cell,
  type CityLevel,
  type CityState,
  type Grid,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, miniCityBuilderCampaign } from "./levels";

const CELLS: Record<string, Cell> = {
  ".": null,
  r: "road",
  w: "water",
  h: "house",
  a: "apartment",
  s: "shop",
  o: "office",
  f: "factory",
  p: "park",
  l: "landmark",
};

function gridFrom(rows: string[]): Grid {
  const grid = emptyGrid();
  rows.forEach((row, y) => {
    [...row].forEach((char, x) => {
      const cell = CELLS[char];
      if (cell !== undefined && grid[y]) grid[y][x] = cell;
    });
  });
  return grid;
}

function cityWith(rows: string[], money = 100, pop = 6): CityState {
  const grid = gridFrom(rows);
  return {
    grid,
    money,
    pop,
    happy: 50,
    strikes: 0,
    cheatHappy: false,
    cheatFree: false,
    cheatUpkeep: false,
  };
}

function level(overrides: Partial<CityLevel> = {}): CityLevel {
  return {
    name: "Test",
    targetPop: 30,
    rounds: 12,
    strikes: 3,
    startMoney: 100,
    startPop: 6,
    mapSeed: 1234,
    events: [],
    ...overrides,
  };
}

const ROAD_ROW = "rrrrrrrrr";

describe("mini-city-builder logic", () => {
  it("generates the same map for the same seed", () => {
    const first = makeMap(123456);
    const second = makeMap(123456);
    expect(second).toEqual(first);
    expect(first.some((row) => row.includes("road"))).toBe(true);
  });

  it("exposes a seeded RNG in [0, 1)", () => {
    const random = mulberry32(99);
    for (let index = 0; index < 20; index += 1) {
      const value = random();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("starts a city only when the map has enough road frontage", () => {
    const open = fallbackMap();
    expect(frontageCells(open).length).toBeGreaterThanOrEqual(MIN_FRONTAGE);
    const city = makeCity(open, 120, 4);
    expect(city).not.toBeNull();
    expect(city ? counts(city.grid).house : 0).toBe(1);
    expect(city ? counts(city.grid).shop : 0).toBe(1);

    const sealed = gridFrom([ROAD_ROW]);
    expect(frontageCells(sealed).length).toBeLessThan(MIN_FRONTAGE);
    expect(makeCity(sealed)).toBeNull();
  });

  it("only allows buildings beside a road, on empty land, with enough cash", () => {
    const city = cityWith([
      ".........",
      ".........",
      ".........",
      ".........",
      "....r....",
      ".........",
      ".........",
      ".........",
      ".........",
    ]);
    expect(canPlace(city, "house", 4, 4)).toMatchObject({ ok: false, reason: "occupied" });
    expect(canPlace(city, "house", 3, 4)).toMatchObject({ ok: true });
    expect(canPlace(city, "house", 0, 0)).toMatchObject({ ok: false, reason: "road" });
    city.money = 0;
    expect(canPlace(city, "house", 3, 4)).toMatchObject({ ok: false, reason: "money" });
    city.money = 100;
    city.grid[4]![3] = "water";
    expect(canPlace(city, "house", 3, 4)).toMatchObject({ ok: false, reason: "water" });
  });

  it("charges the build cost and refunds half on demolish", () => {
    const city = cityWith([ROAD_ROW, ...Array.from({ length: 8 }, () => ".........")], 100);
    expect(place(city, "house", 0, 1)).toBe(true);
    expect(city.money).toBe(100 - BUILDINGS.house.cost);
    expect(cellAt(city.grid, 0, 1)).toBe("house");
    expect(demolish(city, 0, 1)).toBe(true);
    expect(city.money).toBe(100 - BUILDINGS.house.cost + BUILDINGS.house.cost / 2);
    expect(demolish(city, 0, 1)).toBe(false);
    expect(demolish(city, 8, 8)).toBe(false);
    city.grid[8]![8] = "water";
    expect(demolish(city, 8, 8)).toBe(false);
  });

  it("computes capacity, demand and the economy from the grid", () => {
    const city = cityWith([ROAD_ROW, "ha......", "........."], 100, 10);
    const c = counts(city.grid);
    expect(capacityOf(c)).toBe(BUILDINGS.house.cap + BUILDINGS.apartment.cap);
    const d = demands(c, 10);
    expect(d.R).toBeGreaterThanOrEqual(0);
    expect(d.R).toBeLessThanOrEqual(100);
    expect(d.jobs).toBe(0);

    city.grid[1]![7] = "shop";
    const withShop = economy(city);
    expect(withShop.counts.shop).toBe(1);
    expect(withShop.demand.jobs).toBe(BUILDINGS.shop.jobs);
    expect(withShop.income).toBeGreaterThan(0);
  });

  it("grows population toward capacity and charges upkeep", () => {
    const city = cityWith([ROAD_ROW, "a........", "........."], 100, 0);
    const before = city.money;
    tickCity(city);
    expect(city.pop).toBeGreaterThan(0);
    expect(city.pop).toBeLessThanOrEqual(capacityOf(counts(city.grid)));
    expect(city.money).toBe(before - BUILDINGS.apartment.upkeep);
  });

  it("adds a strike and clamps cash when upkeep is unaffordable", () => {
    const city = cityWith([ROAD_ROW, "f........", "........."], -100, 6);
    tickCity(city);
    expect(city.strikes).toBe(1);
    expect(city.money).toBe(0);
  });

  it("keeps happiness up with parks and down with factories", () => {
    const green = cityWith([ROAD_ROW, "ppp......", "........."]);
    const smoky = cityWith([ROAD_ROW, "fff......", "........."]);
    expect(economy(green).happy).toBeGreaterThan(economy(smoky).happy);
  });

  it("applies scenario events deterministically", () => {
    const city = cityWith([ROAD_ROW], 50, 3);
    applyEvent(city, { atRound: 1, type: "grant", amount: 25, text: "" });
    expect(city.money).toBe(75);
    applyEvent(city, { atRound: 1, type: "tax", amount: 100, text: "" });
    expect(city.money).toBe(0);
    applyEvent(city, { atRound: 1, type: "pop_drop", amount: 2, text: "" });
    expect(city.pop).toBe(1);

    const housed = cityWith([ROAD_ROW, "aa.......", "........."], 0, 0);
    applyEvent(housed, { atRound: 1, type: "pop_boom", amount: 5, text: "" });
    expect(housed.pop).toBe(5);
    applyEvent(housed, { atRound: 1, type: "pop_boom", amount: 500, text: "" });
    expect(housed.pop).toBe(capacityOf(counts(housed.grid)));
  });

  it("scores a finished city", () => {
    const city = cityWith([ROAD_ROW], 50, 20);
    expect(scoreOf(city, 10)).toBe(Math.round(20 * 10 + 50 - 20));
  });

  it("produces legal greedy actions and proves the tutorial level", () => {
    const tutorial = levelConfig(1);
    const generated = generateBase(tutorial.mapSeed >>> 0, tutorial);
    expect(simulateWin(generated.base, tutorial)).toBe(true);
    const city = makeCity(generated.base, tutorial.startMoney, tutorial.startPop);
    expect(city).not.toBeNull();
    if (!city) return;
    const action = greedyAction(city, tutorial);
    expect(["build", "demolish", "pass"]).toContain(action.t);
    if (action.t === "build") expect(canPlace(city, action.b, action.x, action.y).ok).toBe(true);
  });

  it("keeps generated maps deterministic per seed", () => {
    const scenario = level({ targetPop: 25, rounds: 40 });
    const first = generateBase(scenario.mapSeed, scenario);
    const second = generateBase(scenario.mapSeed, scenario);
    expect(second).toEqual(first);
    expect(first.base).toHaveLength(GRID);
  });

  it("ports the endless generator formulas for 101+", () => {
    const endless = endlessLevel(101);
    expect(endless.name).toBe("Endless 1");
    expect(endless.targetPop).toBe(173);
    expect(endless.rounds).toBe(34);
    expect(endless.strikes).toBe(2);
    expect(endless.startMoney).toBe(128);
    expect(endless.startPop).toBe(6);
    expect(endless.mapSeed).toBe((Math.imul(101, 1103515245) + 12345) >>> 0);
    expect(endless.events).toHaveLength(1);
    expect(endless.events[0]?.type).toBe("pop_boom");
    expect(endlessLevel(101)).toEqual(endless);
    expect(endlessLevel(120).targetPop).toBeGreaterThan(endless.targetPop);
  });

  it("validates level payloads and rejects malformed data", () => {
    expect(validateCityLevel(level())).toEqual([]);
    const broken = level({
      name: " ",
      targetPop: 0,
      rounds: 0,
      strikes: 0,
      startMoney: -1,
      startPop: -1,
      mapSeed: 1.5,
      events: [{ atRound: -1, type: "boom" as never, amount: -2, text: "" }],
    });
    expect(validateCityLevel(broken).length).toBeGreaterThan(0);
  });

  it("keeps the 100-level campaign and falls through to the generator", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(miniCityBuilderCampaign.levels).toHaveLength(100);
    expect(miniCityBuilderCampaign.levels[0]?.id).toBe("mini-city-builder-001");
    expect(miniCityBuilderCampaign.levels[99]?.data.name).toBe("Metropolis");
    expect(levelConfig(101).name).toBe("Endless 1");
  });
});
