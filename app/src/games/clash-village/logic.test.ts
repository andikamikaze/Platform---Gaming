import { describe, expect, it } from "vitest";
import {
  DEFAULT_WEIGHTS,
  DEF,
  GRID,
  analyze,
  armyCapOf,
  armyTotal,
  battleConfidence,
  battleFromLayout,
  battleStatus,
  buildCost,
  buildingHp,
  collides,
  countOf,
  deploy,
  finishBattle,
  generateLayout,
  getDef,
  hallLevelOf,
  layoutKey,
  makeBattle,
  maxAt,
  normalizeLayout,
  optimizeLayout,
  resourceCapOf,
  ringCell,
  seeded,
  starsFor,
  tickBattle,
  upCost,
  weakestRingCell,
  type CheatFlags,
  type PlacedBuilding,
} from "./logic";

const NO_CHEATS: CheatFlags = { god: false, onehit: false, freeze: false };

function overlapping(list: readonly PlacedBuilding[]): boolean {
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const a = list[i];
      const b = list[j];
      if (!a || !b) continue;
      if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) return true;
    }
  }
  return false;
}

describe("clash-village catalog", () => {
  it("registers halls and defenses for every mode", () => {
    expect(getDef("hv", "townhall")?.cat).toBe("spec");
    expect(getDef("bb", "builderhall")?.cat).toBe("spec");
    expect(getDef("cc", "capitalhall")?.cat).toBe("spec");
    expect(getDef("cc", "districthall")?.cat).toBe("spec");
    expect(getDef("hv", "cannon")?.range).toBeGreaterThan(0);
    expect(getDef("hv", "missing")).toBeNull();
  });

  it("scales max counts with the hall level", () => {
    const cannon = getDef("hv", "cannon");
    expect(cannon).not.toBeNull();
    if (!cannon) return;
    expect(maxAt(cannon, 1)).toBe(1);
    expect(maxAt(cannon, 6)).toBe(3);
    expect(maxAt(cannon, 17)).toBe(7);
  });

  it("gates capital halls by district", () => {
    const capital = getDef("cc", "capitalhall");
    const district = getDef("cc", "districthall");
    if (!capital || !district) throw new Error("missing halls");
    expect(maxAt(capital, 3, "peak")).toBe(1);
    expect(maxAt(capital, 3, "balloon")).toBe(0);
    expect(maxAt(district, 3, "peak")).toBe(0);
    expect(maxAt(district, 3, "balloon")).toBe(1);
  });
});

describe("clash-village layout operations", () => {
  it("detects out-of-bounds, overlaps and the builder-base river", () => {
    expect(collides([], -1, 0, 1, 1, 44, 44)).toBe(true);
    expect(collides([], 43, 43, 2, 2, 44, 44)).toBe(true);
    const wall: PlacedBuilding = { id: "w1", def: "wall", x: 5, y: 5, w: 1, h: 1, rot: 0, lvl: 1 };
    expect(collides([wall], 5, 5, 1, 1, 44, 44)).toBe(true);
    expect(collides([wall], 5, 5, 1, 1, 44, 44, "w1")).toBe(false);
    expect(collides([], 23, 0, 2, 2, 48, 24, null, "bb")).toBe(true);
    expect(collides([], 24, 0, 2, 2, 48, 24, null, "bb")).toBe(false);
  });

  it("normalizes a raw layout, dropping unknown, overlapping and over-limit entries", () => {
    const { buildings, skipped } = normalizeLayout(
      [
        { def: "townhall", x: 0, y: 0, lvl: 1 },
        { def: "townhall", x: 10, y: 10, lvl: 1 },
        { def: "cannon", x: 0, y: 0, lvl: 1 },
        { def: "nope", x: 5, y: 5 },
        { def: "wall", x: 20, y: 20 },
      ],
      "hv",
      6,
    );
    expect(buildings).toHaveLength(2);
    expect(skipped).toBe(3);
    expect(countOf(buildings, "townhall")).toBe(1);
  });

  it("builds layout keys per mode and district", () => {
    expect(layoutKey("hv", 6)).toBe("hv-6");
    expect(layoutKey("bb", 4)).toBe("bb-4");
    expect(layoutKey("cc", 2, "balloon")).toBe("cc-2-balloon");
  });

  it("finds the highest hall level across saved layouts", () => {
    const layouts = {
      "hv-6": {
        buildings: [{ id: "a", def: "townhall", x: 0, y: 0, w: 4, h: 4, rot: 0, lvl: 3 }],
      },
      "hv-8": {
        buildings: [{ id: "b", def: "townhall", x: 0, y: 0, w: 4, h: 4, rot: 0, lvl: 5 }],
      },
      "bb-6": {
        buildings: [{ id: "c", def: "builderhall", x: 0, y: 0, w: 4, h: 4, rot: 0, lvl: 9 }],
      },
    };
    expect(hallLevelOf(layouts, "hv")).toBe(5);
    expect(hallLevelOf(layouts, "bb")).toBe(9);
    expect(hallLevelOf(layouts, "cc")).toBe(0);
  });
});

describe("clash-village generator", () => {
  it("is deterministic and stays inside the grid without overlaps", () => {
    for (const mode of ["hv", "bb", "cc"] as const) {
      const level = mode === "hv" ? 8 : mode === "bb" ? 5 : 4;
      const district = mode === "cc" ? "balloon" : "peak";
      const first = generateLayout(mode, level, district, "ring", "seed-1");
      const second = generateLayout(mode, level, district, "ring", "seed-1");
      expect(second).toEqual(first);
      expect(first.length).toBeGreaterThan(3);
      expect(overlapping(first)).toBe(false);
      for (const building of first) {
        expect(building.x).toBeGreaterThanOrEqual(0);
        expect(building.y).toBeGreaterThanOrEqual(0);
        expect(building.x + building.w).toBeLessThanOrEqual(GRID[mode].w);
        expect(building.y + building.h).toBeLessThanOrEqual(GRID[mode].h);
        const def = getDef(mode, building.def);
        expect(def).not.toBeNull();
        if (def) expect(countOf(first, building.def)).toBeLessThanOrEqual(maxAt(def, level, district));
      }
      expect(first.some((b) => b.def === "townhall" || b.def === "builderhall" || b.def === "capitalhall" || b.def === "districthall")).toBe(true);
    }
  });

  it("changes the layout when the seed changes", () => {
    const a = generateLayout("hv", 6, "peak", "ring", "seed-a");
    const b = generateLayout("hv", 6, "peak", "ring", "seed-b");
    expect(a).not.toEqual(b);
  });
});

describe("clash-village analysis", () => {
  it("scores a generated base in 0..100 with a grade", () => {
    const layout = generateLayout("hv", 6, "peak", "comp", "analysis-1");
    const analysis = analyze(layout, "hv", 6, "peak", DEFAULT_WEIGHTS.hvWar);
    expect(analysis.ok).toBe(true);
    expect(analysis.rating).toBeGreaterThanOrEqual(0);
    expect(analysis.rating).toBeLessThanOrEqual(100);
    expect(analysis.grade[0]).toMatch(/[SABCD]/);
    for (const value of Object.values(analysis.scores)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(100);
    }
    expect(analysis.ground).toHaveLength(GRID.hv.w * GRID.hv.h);
    expect(analysis.recs.length).toBeGreaterThan(0);
  });

  it("reports an empty layout as not analyzable", () => {
    const analysis = analyze([], "hv", 1, "peak", DEFAULT_WEIGHTS.hvWar);
    expect(analysis.ok).toBe(false);
    expect(analysis.rating).toBe(0);
    expect(analysis.hull).toBeNull();
  });

  it("finds a weakest deploy cell on the outer ring", () => {
    const layout = generateLayout("hv", 6, "peak", "ring", "weak-1");
    const cell = weakestRingCell(layout, "hv");
    expect(cell).not.toBeNull();
    if (!cell) return;
    expect(ringCell(cell.x, cell.y, GRID.hv.w, GRID.hv.h)).toBe(true);
  });
});

describe("clash-village optimizer", () => {
  it("never lowers the rating and is deterministic for a seed", () => {
    const layout = generateLayout("hv", 6, "peak", "ring", "opt-base");
    const options = {
      buildings: layout,
      mode: "hv" as const,
      level: 6,
      weights: DEFAULT_WEIGHTS.hvWar,
      steps: 24,
      seed: "opt-test",
    };
    const first = optimizeLayout(options);
    const second = optimizeLayout(options);
    expect(first.rating).toBeGreaterThanOrEqual(first.startScore);
    expect(second.rating).toBe(first.rating);
    expect(second.buildings).toEqual(first.buildings);
  });
});

describe("clash-village battle simulation", () => {
  it("only deploys on the empty outer ring", () => {
    const layout = generateLayout("hv", 6, "peak", "ring", "battle-ring");
    const rng = seeded("battle-ring");
    const battle = makeBattle(battleFromLayout(layout, "hv", rng), { barb: 3, hero: 1 }, false, 90, {}, rng, "hv");
    expect(deploy(battle, "barb", 0, 0)).toBe(true);
    expect(deploy(battle, "barb", 22, 22)).toBe(false);
    expect(battle.troops).toHaveLength(1);
  });

  it("runs deterministically to completion", () => {
    const layout = generateLayout("hv", 6, "peak", "comp", "battle-run");
    const run = (): { pct: number; stars: number; hp: number[] } => {
      const rng = seeded("battle-run");
      const battle = makeBattle(
        battleFromLayout(layout, "hv", rng),
        { barb: 8, arch: 6, giant: 3, hero: 1 },
        false,
        90,
        {},
        rng,
        "hv",
      );
      for (let i = 0; i < 40 && !battle.done; i += 1) {
        deploy(battle, i % 3 === 0 ? "giant" : i % 3 === 1 ? "arch" : "barb", i % GRID.hv.w, 0);
        for (let step = 0; step < 20 && !battle.done; step += 1) tickBattle(battle, 0.05, NO_CHEATS);
      }
      finishBattle(battle);
      return { pct: battle.pct, stars: battle.stars, hp: battle.buildings.map((b) => b.hp) };
    };
    expect(run()).toEqual(run());
  });

  it("scores stars from destruction and hall takedown", () => {
    expect(starsFor(0, false)).toBe(0);
    expect(starsFor(50, false)).toBe(1);
    expect(starsFor(50, true)).toBe(2);
    expect(starsFor(100, true)).toBe(3);
  });
});

describe("clash-village build rules", () => {
  it("keeps costs and hp positive and growing", () => {
    const cannon = getDef("hv", "cannon");
    if (!cannon) throw new Error("missing cannon");
    expect(buildCost(cannon).gold).toBeGreaterThan(0);
    expect(upCost(cannon, 2).gold).toBeGreaterThan(buildCost(cannon).gold);
    expect(buildingHp(cannon, 2)).toBeGreaterThan(buildingHp(cannon, 1));
  });

  it("derives army and resource caps from the village", () => {
    expect(armyTotal({ barb: 2, arch: 1 })).toBe(3);
    expect(armyCapOf([])).toBe(8);
    expect(armyCapOf([{ id: "1", def: "barracks", x: 0, y: 0, w: 3, h: 3, rot: 0, lvl: 1 }])).toBe(14);
    expect(resourceCapOf({ hv: 1, bb: 0, cc: 0 })).toBe(7000);
  });
});

describe("clash-village confidence", () => {
  it("marks a layout verified after three good defenses", () => {
    const battles = [
      { key: "hv-6", result: "win" as const, defenseWin: true, dest: 10 },
      { key: "hv-6", result: "win" as const, defenseWin: true, dest: 20 },
      { key: "hv-6", result: "win" as const, defenseWin: true, dest: 30 },
    ];
    expect(battleConfidence(battles, "hv-6")).toBeGreaterThanOrEqual(70);
    expect(battleStatus(battles, "hv-6")).toBe("verified");
    expect(battleStatus(battles, "hv-7")).toBe("predicted");
    expect(battleConfidence([], "hv-6")).toBe(0);
  });

  it("keeps the catalog non-empty for every mode", () => {
    expect(Object.keys(DEF.hv).length).toBeGreaterThan(20);
    expect(Object.keys(DEF.bb).length).toBeGreaterThan(10);
    expect(Object.keys(DEF.cc).length).toBeGreaterThan(10);
  });
});
