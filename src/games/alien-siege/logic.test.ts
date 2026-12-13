import { describe, expect, it } from "vitest";
import {
  type AlienSiegeConfig,
  type AlienSiegeLevel,
  type GameState,
  DEFS,
  MW,
  STEP,
  TS,
  applyAction,
  canPlaceBuilding,
  createGame,
  findPath,
  generateMap,
  isLevelSolvable,
  levelProblems,
  stepGame,
} from "./logic";
import { levelConfig } from "./levels";

function configFor(index = 1): AlienSiegeConfig {
  const level = levelConfig(index);
  return {
    seed: level.seed,
    diff: level.diff,
    mission: level.mission,
    first: level.first,
    coop: false,
    base: "shared",
    slots: [0, 0],
    levelNum: index,
    levelDef: level,
  };
}

function newGame(index = 1): GameState {
  return createGame(configFor(index));
}

function step(S: GameState, steps: number): void {
  for (let i = 0; i < steps; i += 1) stepGame(S, STEP);
}

function count(S: GameState, type: string, faction?: "h" | "a"): number {
  return S.ents.filter((e) => e.t === type && !e.dead && (!faction || e.tm === faction)).length;
}

describe("alien-siege map generation", () => {
  it("is deterministic for the same seed", () => {
    const a = generateMap(108230);
    const b = generateMap(108230);
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    expect(Array.from(a!.t)).toEqual(Array.from(b!.t));
    expect(a!.hq).toEqual(b!.hq);
    expect(a!.land.length).toBeGreaterThan(0);
    expect(a!.sea.length).toBeGreaterThan(0);
    expect(a!.node.length).toBeGreaterThanOrEqual(3);
    expect(a!.spotNs).not.toBeNull();
    expect(a!.spotAb).not.toBeNull();
  });

  it("keeps every legacy level solvable", () => {
    for (let index = 1; index <= 100; index += 1) {
      const level = levelConfig(index);
      expect(levelProblems(level), `level ${index}`).toEqual([]);
      expect(isLevelSolvable(level), `level ${index}`).toBe(true);
    }
  });
});

describe("alien-siege simulation", () => {
  it("starts with an HQ, starter units and resources", () => {
    const S = newGame();
    expect(S.over).toBeNull();
    expect(count(S, "hq")).toBe(1);
    expect(S.ents.filter((e) => e.k === "u" && e.tm === "h").length).toBeGreaterThan(0);
    expect(S.res[0]!.c).toBeGreaterThan(0);
    expect(S.map.hq.length).toBeGreaterThan(0);
  });

  it("is deterministic when stepped from the same config", () => {
    const a = newGame();
    const b = newGame();
    step(a, 240);
    step(b, 240);
    expect(a.ents.length).toBe(b.ents.length);
    expect(a.kills).toBe(b.kills);
    expect(Math.round(a.res[0]!.m)).toBe(Math.round(b.res[0]!.m));
    expect(Math.round(a.res[0]!.c)).toBe(Math.round(b.res[0]!.c));
    expect(a.wave.n).toBe(b.wave.n);
  });

  it("places a Power Generator near the HQ and spends resources", () => {
    const S = newGame();
    const hq = S.ents.find((e) => e.t === "hq")!;
    let spot: { ox: number; oy: number } | null = null;
    for (let radius = 2; radius <= 6 && !spot; radius += 1) {
      for (let oy = -radius; oy <= radius && !spot; oy += 1) {
        for (let ox = -radius; ox <= radius && !spot; ox += 1) {
          const bx = Math.floor(hq.x / TS) + ox;
          const by = Math.floor(hq.y / TS) + oy;
          if (canPlaceBuilding(S, DEFS.pg!, bx, by, 0)) spot = { ox: bx, oy: by };
        }
      }
    }
    expect(spot).not.toBeNull();
    const credits = S.res[0]!.c;
    applyAction(S, { t: "build", k: "pg", x: spot!.ox, y: spot!.oy }, 0);
    expect(count(S, "pg")).toBe(1);
    expect(S.res[0]!.c).toBe(credits - (DEFS.pg!.c.c ?? 0));
  });

  it("trains infantry from the HQ queue", () => {
    const S = newGame();
    const hq = S.ents.find((e) => e.t === "hq")!;
    const before = count(S, "inf");
    applyAction(S, { t: "prod", b: hq.id, u: "inf" }, 0);
    expect(hq.q.length).toBe(1);
    step(S, 170);
    expect(count(S, "inf")).toBeGreaterThan(before);
  });

  it("moves ordered units across the map", () => {
    const S = newGame();
    const unit = S.ents.find((e) => e.k === "u" && e.tm === "h" && DEFS[e.t]!.d === "l")!;
    const target = S.map.land[0]!;
    const start = { x: unit.x, y: unit.y };
    applyAction(S, { t: "order", ids: [unit.id], o: { k: "move", x: (target.x + 0.5) * TS, y: (target.y + 0.5) * TS } }, 0);
    step(S, 90);
    const moved = Math.hypot(unit.x - start.x, unit.y - start.y);
    expect(moved).toBeGreaterThan(10);
  });

  it("finds a land path from the HQ", () => {
    const S = newGame();
    const scout = S.ents.find((e) => e.k === "u" && e.tm === "h" && DEFS[e.t]!.d === "l")!;
    const goal = S.map.land[0]!;
    const path = findPath(S, "l", scout.x, scout.y, (goal.x + 0.5) * TS, (goal.y + 0.5) * TS, false);
    expect(path).not.toBeNull();
    expect(path!.length).toBeGreaterThan(0);
  });

  it("launches waves and fights", () => {
    const S = newGame();
    S.wave.timer = 0.01;
    step(S, 3);
    expect(S.wave.n).toBe(1);
    const aliens = S.ents.filter((e) => e.tm === "a" && e.k === "u");
    expect(aliens.length).toBeGreaterThan(0);
    const hq = S.ents.find((e) => e.t === "hq")!;
    const alien = aliens[0]!;
    alien.x = hq.x + 90;
    alien.y = hq.y;
    const hp = alien.hp;
    step(S, 120);
    expect(alien.hp).toBeLessThan(hp);
  });

  it("wins a survive mission after the last wave is held", () => {
    const level: AlienSiegeLevel = { ...levelConfig(1), tot: 1, waves: ["ground"] };
    const S = createGame({ ...configFor(1), levelDef: level });
    S.wave.n = 1;
    step(S, 2);
    expect(S.over).toBe("win");
    expect(S.score).toBeGreaterThan(0);
  });

  it("loses when the HQ is destroyed", () => {
    const S = newGame();
    const hq = S.ents.find((e) => e.t === "hq")!;
    hq.dead = true;
    step(S, 2);
    expect(S.over).toBe("lose");
  });

  it("applies cheat actions", () => {
    const S = newGame();
    const before = S.res[0]!.m;
    applyAction(S, { t: "cheat", c: "res" }, 0);
    expect(S.res[0]!.m).toBeGreaterThan(before);
    expect(S.cheated).toBe(1);
    applyAction(S, { t: "cheat", c: "god" }, 0);
    expect(S.cheats.god).toBe(true);
  });

  it("keeps the battlefield grid dimensions", () => {
    const S = newGame();
    expect(S.map.t.length).toBe(MW * 44);
  });
});
