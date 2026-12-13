import { describe, expect, it } from "vitest";
import {
  DIRS4,
  FRUIT_STARS,
  MAX_LEVEL,
  START_STARS,
  TECHS,
  TRIBES,
  UNITS,
  WORKSHOP_COST,
  applyAction,
  cityAt,
  doCheat,
  endTurnFor,
  generateMap,
  hashSeed,
  hasTech,
  hintMove,
  incomeOf,
  isPassable,
  mkUnit,
  mulberry32,
  myCityCount,
  newState,
  previewDamage,
  reachableTiles,
  runBot,
  setChar,
  starsOf,
  tileAt,
  unitAt,
  unitCostOf,
} from "./logic";
import type { PolyLevelData } from "./logic";
import { generateEndlessLevel, levelFor } from "./levels";

function makeLevel(overrides: Partial<PolyLevelData> = {}): PolyLevelData {
  return {
    id: 1,
    name: "Test Field",
    size: "s",
    seed: "TEST-SEED-1",
    playerTribe: "imperius",
    aiTribe: "bardur",
    first: 0,
    objective: { type: "capture_capital" },
    turnLimit: 0,
    bonusStars: 0,
    ai: { aggr: 1, train: 1, techRush: false },
    ...overrides,
  };
}

function revealAll(st: ReturnType<typeof newState>): void {
  st.explored[0] = Array.from({ length: st.h }, () => "1".repeat(st.w));
  st.explored[1] = Array.from({ length: st.h }, () => "1".repeat(st.w));
}

function freeNeighbor(st: ReturnType<typeof newState>, x: number, y: number): { x: number; y: number } | null {
  for (const [dx, dy] of DIRS4) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= st.w || ny >= st.h) continue;
    if (!isPassable(tileAt(st, nx, ny))) continue;
    if (unitAt(st, nx, ny)) continue;
    return { x: nx, y: ny };
  }
  return null;
}

describe("poly-tribes seeded rng", () => {
  it("matches the legacy string hash and mulberry32 stream", () => {
    const seed = hashSeed("PT001-PANTAIPERT");
    expect(seed).toBe(3746373752);
    const rng = mulberry32(seed);
    const values = [rng(), rng(), rng(), rng(), rng()];
    const expected = [
      0.6572449509985745, 0.12795298546552658, 0.6400631822180003, 0.02978618280030787,
      0.7862023590132594,
    ];
    values.forEach((value, i) => expect(value).toBeCloseTo(expected[i] ?? -1, 12));
  });

  it("is deterministic for the same seed and different for another", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    const c = mulberry32(43);
    expect(c()).not.toBe(mulberry32(42)());
  });
});

describe("poly-tribes map generation", () => {
  it("matches the legacy map exactly for level 1 (small)", () => {
    const map = generateMap("PT001-PANTAIPERT", "s");
    expect(map.rows).toEqual([
      "......fff.FF",
      "........f..f",
      "...F...m..wf",
      ".......m..wf",
      "mm.....m.mw.",
      "ww......mm..",
      "wwfffF....R.",
      "w.f.F....R..",
      "........f..F",
    ]);
    expect(map.cities.map((c) => [c.x, c.y, c.owner, c.cap])).toEqual([
      [3, 1, 0, true],
      [10, 7, 1, true],
      [1, 2, -1, false],
      [7, 8, -1, false],
      [2, 8, -1, false],
      [9, 0, -1, false],
    ]);
  });

  it("matches the legacy map exactly for level 51 (medium)", () => {
    const map = generateMap("PT051-KERAJAANUT", "m");
    expect(map.rows).toEqual([
      ".F.F..m.......",
      "f...f.mm.R.m.R",
      "f.......ffmm..",
      "f........f.wF.",
      "f....F...f.w..",
      ".ff..wf..ffwww",
      "ffffwwf..f.Fwf",
      "...ff......F.F",
      "...f........m.",
      "............m.",
      "R.w.....f.m.F.",
    ]);
  });

  it("matches the legacy map exactly for level 100 (large)", () => {
    const map = generateMap("PT100-PENAKLUKPO", "l");
    expect(map.rows).toEqual([
      "F...fF..........",
      "...m..ff.....F..",
      "..Fmm.....m.....",
      "......ff.Fm..m..",
      ".F...ff..Fm.ffmm",
      ".f.F.....f..fmw.",
      "ff...w...fff.mwm",
      ".fR..w.fffm..Rww",
      "...Rww......f.ww",
      "...mwwf......ww.",
      "...mmff.........",
      "....R.......F...",
    ]);
  });

  it("is deterministic and puts two opposed capitals plus villages on the map", () => {
    for (const size of ["s", "m", "l"] as const) {
      const a = generateMap("DETERMINISM", size);
      const b = generateMap("DETERMINISM", size);
      expect(a.rows).toEqual(b.rows);
      expect(a.cities).toEqual(b.cities);
      expect(a.cities.filter((c) => c.cap)).toHaveLength(2);
      expect(a.cities.filter((c) => !c.cap).length).toBeGreaterThan(0);
      const [capA, capB] = a.cities.filter((c) => c.cap);
      expect(capA && capB && (capA.x !== capB.x || capA.y !== capB.y)).toBe(true);
      for (const city of a.cities) {
        expect(isPassable(tileAt({ rows: a.rows, w: a.w }, city.x, city.y))).toBe(true);
      }
    }
  });
});

describe("poly-tribes match setup", () => {
  it("is deterministic, spawns both capitals and reveals around them", () => {
    const level = levelFor(1);
    const a = newState(level);
    const b = newState(level);
    expect(a.rows).toEqual(b.rows);
    expect(a.units.map((u) => [u.owner, u.t, u.x, u.y])).toEqual(
      b.units.map((u) => [u.owner, u.t, u.x, u.y]),
    );
    expect(a.cities.filter((c) => c.cap && c.owner === 0)).toHaveLength(1);
    expect(a.cities.filter((c) => c.cap && c.owner === 1)).toHaveLength(1);
    expect(a.units.filter((u) => u.owner === 0)).toHaveLength(1);
    expect(a.units.filter((u) => u.owner === 1)).toHaveLength(1);
    expect(a.turn).toBe(1);
    expect(a.phase).toBe("playing");
    const cap = a.cities.find((c) => c.cap && c.owner === 0);
    expect(cap).toBeDefined();
    if (!cap) return;
    expect(a.explored[0]?.[cap.y]?.[cap.x]).toBe("1");
    const far = a.rows.findIndex((row, y) =>
      [...row].some((_, x) => Math.abs(x - cap.x) + Math.abs(y - cap.y) > 5),
    );
    expect(far).toBeGreaterThanOrEqual(0);
  });

  it("applies tribe bonuses", () => {
    const imperius = newState(makeLevel({ playerTribe: "imperius" }));
    expect(starsOf(imperius, 0)).toBe(
      START_STARS + TRIBES.imperius.start + incomeOf(imperius, 0),
    );
    const xinxi = newState(makeLevel({ playerTribe: "xinxi" }));
    expect(incomeOf(xinxi, 0)).toBe(myCityCount(xinxi, 0) + TRIBES.xinxi.income);
    const bardur = newState(makeLevel({ playerTribe: "bardur" }));
    expect(unitCostOf(bardur, 0, "swordsman")).toBe(UNITS.swordsman.cost - 1);
    expect(unitCostOf(bardur, 0, "warrior")).toBe(1);
  });

  it("starts the coin-toss winner and adds capital income", () => {
    const st = newState(makeLevel({ first: 1 }));
    expect(st.active).toBe(1);
    expect(st.first).toBe(1);
    expect(starsOf(st, 1)).toBe(
      START_STARS + TRIBES.bardur.start + incomeOf(st, 1),
    );
  });
});

describe("poly-tribes movement and capture", () => {
  it("moves within reach, spends the move and rejects a second move", () => {
    const st = newState(levelFor(1));
    const unit = st.units.find((u) => u.owner === 0);
    expect(unit).toBeDefined();
    if (!unit) return;
    const reach = reachableTiles(st, unit);
    expect(reach.length).toBeGreaterThan(0);
    const spot = reach[0];
    if (!spot) return;
    expect(applyAction(st, 0, { type: "move", unitId: unit.id, x: spot.x, y: spot.y })).toBe(true);
    expect([unit.x, unit.y]).toEqual([spot.x, spot.y]);
    expect(unit.moved).toBe(true);
    const reach2 = reachableTiles(st, unit);
    expect(applyAction(st, 0, { type: "move", unitId: unit.id, x: reach2[0]?.x ?? 0, y: reach2[0]?.y ?? 0 })).toBe(false);
  });

  it("captures a neutral village by stepping on it", () => {
    const st = newState(makeLevel());
    const village = st.cities.find((c) => !c.cap);
    expect(village).toBeDefined();
    if (!village) return;
    const unit = st.units.find((u) => u.owner === 0);
    expect(unit).toBeDefined();
    if (!unit) return;
    st.units = st.units.filter((u) => u.id === unit.id);
    const spot = freeNeighbor(st, village.x, village.y);
    expect(spot).not.toBeNull();
    if (!spot) return;
    unit.x = spot.x;
    unit.y = spot.y;
    unit.moved = false;
    unit.attacked = false;
    st.active = 0;
    expect(applyAction(st, 0, { type: "move", unitId: unit.id, x: village.x, y: village.y })).toBe(true);
    expect(village.owner).toBe(0);
    expect(st.phase).toBe("playing");
  });

  it("captures the enemy capital and wins the level", () => {
    const st = newState(makeLevel());
    const unit = st.units.find((u) => u.owner === 0);
    const enemyCap = st.cities.find((c) => c.cap && c.owner === 1);
    expect(unit).toBeDefined();
    expect(enemyCap).toBeDefined();
    if (!unit || !enemyCap) return;
    st.units = st.units.filter((u) => u.id === unit.id);
    const spot = freeNeighbor(st, enemyCap.x, enemyCap.y);
    expect(spot).not.toBeNull();
    if (!spot) return;
    unit.x = spot.x;
    unit.y = spot.y;
    unit.moved = false;
    unit.attacked = false;
    st.active = 0;
    expect(applyAction(st, 0, { type: "move", unitId: unit.id, x: enemyCap.x, y: enemyCap.y })).toBe(true);
    expect(enemyCap.owner).toBe(0);
    expect(st.phase).toBe("over");
    expect(st.winner).toBe(0);
  });

  it("picks up fruit for stars and clears the tile", () => {
    const st = newState(makeLevel());
    const unit = st.units.find((u) => u.owner === 0);
    expect(unit).toBeDefined();
    if (!unit) return;
    const spot = freeNeighbor(st, unit.x, unit.y);
    expect(spot).not.toBeNull();
    if (!spot) return;
    setChar(st.rows, spot.x, spot.y, "F");
    const before = starsOf(st, 0);
    expect(applyAction(st, 0, { type: "move", unitId: unit.id, x: spot.x, y: spot.y })).toBe(true);
    expect(starsOf(st, 0)).toBe(before + FRUIT_STARS);
    expect(tileAt(st, spot.x, spot.y)).toBe(".");
  });
});

describe("poly-tribes combat", () => {
  it("deals preview damage and counter-attacks at melee range", () => {
    const st = newState(makeLevel());
    revealAll(st);
    const mine = st.units.find((u) => u.owner === 0);
    const foe = st.units.find((u) => u.owner === 1);
    expect(mine).toBeDefined();
    expect(foe).toBeDefined();
    if (!mine || !foe) return;
    st.units = st.units.filter((u) => u.id === mine.id || u.id === foe.id);
    mine.x = foe.x - 1 >= 0 ? foe.x - 1 : foe.x + 1;
    mine.y = foe.y;
    st.active = 0;
    const preview = previewDamage(st, mine, foe);
    const foeHp = foe.hp;
    const myHp = mine.hp;
    expect(applyAction(st, 0, { type: "attack", unitId: mine.id, targetId: foe.id })).toBe(true);
    expect(foe.hp).toBe(foeHp - preview.hit);
    expect(mine.hp).toBe(myHp - preview.back);
    expect(mine.attacked).toBe(true);
  });

  it("lets an archer strike from range 2 without a counter", () => {
    const st = newState(makeLevel());
    revealAll(st);
    const foe = st.units.find((u) => u.owner === 1);
    expect(foe).toBeDefined();
    if (!foe) return;
    st.units = st.units.filter((u) => u.id === foe.id);
    const x = foe.x + 2 < st.w ? foe.x + 2 : foe.x - 2;
    const archer = mkUnit(st, 0, "archer", x, foe.y);
    st.active = 0;
    const hp = archer.hp;
    expect(applyAction(st, 0, { type: "attack", unitId: archer.id, targetId: foe.id })).toBe(true);
    expect(archer.hp).toBe(hp);
  });
});

describe("poly-tribes economy", () => {
  it("trains units for their cost and gates them behind tech", () => {
    const st = newState(makeLevel());
    const cap = st.cities.find((c) => c.cap && c.owner === 0);
    expect(cap).toBeDefined();
    if (!cap) return;
    st.stars[0] = 20;
    const before = st.units.filter((u) => u.owner === 0).length;
    expect(applyAction(st, 0, { type: "train", x: cap.x, y: cap.y, unit: "warrior" })).toBe(true);
    expect(st.units.filter((u) => u.owner === 0).length).toBe(before + 1);
    expect(starsOf(st, 0)).toBe(20 - unitCostOf(st, 0, "warrior"));
    expect(applyAction(st, 0, { type: "train", x: cap.x, y: cap.y, unit: "swordsman" })).toBe(false);
  });

  it("researches techs once, spending stars", () => {
    const st = newState(makeLevel());
    st.stars[0] = 20;
    expect(applyAction(st, 0, { type: "tech", tech: "riding" })).toBe(true);
    expect(hasTech(st, 0, "riding")).toBe(true);
    expect(starsOf(st, 0)).toBe(20 - TECHS.riding.cost);
    expect(applyAction(st, 0, { type: "tech", tech: "riding" })).toBe(false);
  });

  it("builds workshops only with Farming and below max level", () => {
    const st = newState(makeLevel());
    const cap = st.cities.find((c) => c.cap && c.owner === 0);
    expect(cap).toBeDefined();
    if (!cap) return;
    st.stars[0] = 20;
    expect(applyAction(st, 0, { type: "workshop", x: cap.x, y: cap.y })).toBe(false);
    st.techs[0].farming = true;
    expect(applyAction(st, 0, { type: "workshop", x: cap.x, y: cap.y })).toBe(true);
    expect(cap.level).toBe(2);
    expect(starsOf(st, 0)).toBe(20 - WORKSHOP_COST);
    cap.level = MAX_LEVEL;
    expect(applyAction(st, 0, { type: "workshop", x: cap.x, y: cap.y })).toBe(false);
  });

  it("ends turns, flips the active player and counts full rounds", () => {
    const st = newState(makeLevel({ first: 0 }));
    const turn = st.turn;
    expect(applyAction(st, 0, { type: "end" })).toBe(true);
    expect(st.active).toBe(1);
    expect(st.turn).toBe(turn);
    endTurnFor(st);
    expect(st.active).toBe(0);
    expect(st.turn).toBe(turn + 1);
  });
});

describe("poly-tribes objectives", () => {
  it("wins capture_cities when the target is reached", () => {
    const st = newState(makeLevel({ objective: { type: "capture_cities", count: 2 } }));
    const village = st.cities.find((c) => !c.cap);
    expect(village).toBeDefined();
    if (!village) return;
    village.owner = 0;
    // checkObjective runs on turn end; call it through an action.
    st.active = 0;
    endTurnFor(st);
    endTurnFor(st);
    expect(st.phase).toBe("over");
    expect(st.winner).toBe(0);
  });

  it("wins survive_turns once past the target turn", () => {
    const st = newState(makeLevel({ objective: { type: "survive_turns", turns: 3 } }));
    st.turn = 4;
    st.active = 0;
    endTurnFor(st);
    endTurnFor(st);
    expect(st.winner).toBe(0);
  });

  it("loses when the turn limit is exceeded", () => {
    const st = newState(makeLevel({ turnLimit: 2 }));
    st.turn = 3;
    st.active = 0;
    endTurnFor(st);
    endTurnFor(st);
    expect(st.phase).toBe("over");
    expect(st.winner).toBe(1);
  });

  it("wins eliminate_units when the enemy army is gone", () => {
    const st = newState(makeLevel({ objective: { type: "eliminate_units" } }));
    st.units = st.units.filter((u) => u.owner === 0);
    st.active = 0;
    endTurnFor(st);
    endTurnFor(st);
    expect(st.phase).toBe("over");
    expect(st.winner).toBe(0);
  });
});

describe("poly-tribes cheats and hints", () => {
  it("applies every legacy cheat", () => {
    const st = newState(makeLevel());
    const stars = starsOf(st, 0);
    doCheat(st, "stars");
    expect(starsOf(st, 0)).toBe(stars + 25);
    doCheat(st, "reveal");
    expect(st.explored[0]?.every((row) => row === "1".repeat(st.w))).toBe(true);
    for (const unit of st.units.filter((u) => u.owner === 0)) {
      unit.moved = true;
      unit.attacked = true;
    }
    doCheat(st, "refresh");
    expect(st.units.filter((u) => u.owner === 0).every((u) => !u.moved && !u.attacked)).toBe(true);
    doCheat(st, "level");
    expect(st.cities.filter((c) => c.owner === 0).every((c) => c.level >= 2)).toBe(true);
    doCheat(st, "smite");
    expect(st.units.filter((u) => u.owner === 1).every((u) => u.hp > 0)).toBe(true);
  });

  it("suggests a ready unit and a valid target tile", () => {
    const st = newState(levelFor(1));
    const hint = hintMove(st, 0);
    expect(hint).not.toBeNull();
    if (!hint) return;
    const unit = st.units.find((u) => u.id === hint.unitId);
    expect(unit?.owner).toBe(0);
    expect(st.rows[hint.y]?.[hint.x]).toBeDefined();
  });
});

describe("poly-tribes bot", () => {
  it("plays deterministically and keeps the state healthy", () => {
    const a = newState(levelFor(5));
    const b = newState(levelFor(5));
    a.active = 1;
    b.active = 1;
    runBot(a);
    runBot(b);
    expect(a.units.map((u) => [u.t, u.owner, u.x, u.y, u.hp])).toEqual(
      b.units.map((u) => [u.t, u.owner, u.x, u.y, u.hp]),
    );
    expect(a.stars).toEqual(b.stars);
    for (const unit of a.units) {
      expect(Number.isFinite(unit.hp)).toBe(true);
      expect(unit.hp).toBeGreaterThan(0);
    }
  });

  it("runs every campaign level for a few rounds without corrupting state", () => {
    for (let index = 1; index <= 100; index += 1) {
      const st = newState(levelFor(index));
      for (let step = 0; step < 6 && st.phase === "playing"; step += 1) {
        if (st.active === 1) {
          runBot(st);
          if (st.phase === "playing") endTurnFor(st);
        } else {
          endTurnFor(st);
        }
      }
      expect(["playing", "over"]).toContain(st.phase);
      for (const unit of st.units) {
        expect(Number.isFinite(unit.hp), `level ${index}`).toBe(true);
        expect(unit.hp, `level ${index}`).toBeGreaterThan(0);
      }
      expect(Number.isFinite(st.stars[0])).toBe(true);
      expect(Number.isFinite(st.stars[1])).toBe(true);
    }
  });

  it("keeps endless levels playable deep into the generator", () => {
    for (const index of [101, 500]) {
      expect(levelFor(index)).toEqual(generateEndlessLevel(index));
      const st = newState(levelFor(index));
      for (let step = 0; step < 6 && st.phase === "playing"; step += 1) {
        if (st.active === 1) {
          runBot(st);
          if (st.phase === "playing") endTurnFor(st);
        } else {
          endTurnFor(st);
        }
      }
      for (const unit of st.units) {
        expect(Number.isFinite(unit.hp)).toBe(true);
        expect(unit.hp).toBeGreaterThan(0);
      }
    }
  });
});

describe("poly-tribes city helpers", () => {
  it("finds cities and units by tile", () => {
    const st = newState(makeLevel());
    const cap = st.cities.find((c) => c.cap && c.owner === 0);
    expect(cap).toBeDefined();
    if (!cap) return;
    expect(cityAt(st, cap.x, cap.y)?.id).toBe(cap.id);
    expect(unitAt(st, cap.x, cap.y)?.owner).toBe(0);
  });
});
