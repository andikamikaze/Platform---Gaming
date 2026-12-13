import { describe, expect, it } from "vitest";
import {
  CELL,
  COLS,
  MAPS,
  ROWS,
  TOWERS,
  WAVES,
  applyAction,
  baseWaveDef,
  bestBuildOption,
  botAction,
  canBuild,
  enemySpec,
  geometryFor,
  newMatch,
  pathCellsOf,
  posAt,
  stepSim,
  waveBonus,
  waveCleared,
  waveDef,
  type TowerGuardLevelData,
} from "./logic";
import { levelData } from "./levels";

const level1 = (): TowerGuardLevelData => levelData(1);

describe("tower-guard logic", () => {
  it("keeps the legacy arena dimensions and tower table", () => {
    expect([COLS, ROWS, CELL]).toEqual([16, 10, 44]);
    expect(TOWERS.arrow.cost).toBe(30);
    expect(TOWERS.arrow.dmg).toBe(6);
    expect(TOWERS.frost.slow).toBe(0.55);
    expect(TOWERS.frost.slowMs).toBe(1300);
    expect(TOWERS.cannon.splash).toBe(46);
    expect(MAPS).toHaveLength(16);
    expect(WAVES).toBe(8);
  });

  it("ports the legacy path helpers", () => {
    expect(pathCellsOf([[0, 0], [2, 0], [2, 2]])).toEqual([
      "0,0",
      "1,0",
      "2,0",
      "2,1",
      "2,2",
    ]);
    const geometry = geometryFor([[0, 2], [13, 2], [13, 5]]);
    expect(geometry.total).toBe((13 + 3) * CELL);
    expect(posAt(geometry, 0)).toEqual({ x: CELL / 2, y: 2 * CELL + CELL / 2 });
    const end = posAt(geometry, geometry.total);
    expect(end).toEqual({ x: 13 * CELL + CELL / 2, y: 5 * CELL + CELL / 2 });
  });

  it("builds wave definitions from the level plan", () => {
    const level = level1();
    expect(waveDef(level, 1)).toEqual(level.wavePlan[0]);
    expect(waveDef({ ...level, wavePlan: [] }, 1)).toEqual(baseWaveDef(1));
  });

  it("spawns runners and tanks on the legacy cadence", () => {
    const level = level1();
    const tuned: TowerGuardLevelData = {
      ...level,
      wavePlan: level.wavePlan.map((wave) => ({ ...wave, runners: true, tanks: true })),
    };
    expect(enemySpec(tuned, 1, 0).kind).toBe("grunt");
    expect(enemySpec(tuned, 1, 3).kind).toBe("runner");
    expect(enemySpec(tuned, 1, 4).kind).toBe("tank");
    expect(enemySpec(tuned, 1, 4).hp).toBe(Math.round(waveDef(tuned, 1).hp * 2.4));
  });

  it("creates deterministic matches without Math.random", () => {
    const first = newMatch(level1(), 1);
    const second = newMatch(level1(), 1);
    expect(first.firstSeat).toBe(second.firstSeat);
    expect(first.seed).toBe(second.seed);
    expect(first.gold).toEqual([90, 90]);
    expect(first.lives).toBe(16);
  });

  it("enforces build turns, costs and 60% refunds", () => {
    const state = newMatch(level1(), 1);
    const first = state.firstSeat;
    const other = first === 0 ? 1 : 0;
    const before = state.gold[first];
    expect(canBuild(state, 2, 0)).toBe(true);
    expect(canBuild(state, 0, 2)).toBe(false); // path cell
    expect(applyAction(state, { type: "build", c: 2, r: 0, t: "arrow" }, first)).toContain(
      "built Arrow",
    );
    expect(state.gold[first]).toBe(before - TOWERS.arrow.cost);
    expect(state.towers).toHaveLength(1);
    expect(state.turn).toBe(other);
    expect(applyAction(state, { type: "build", c: 3, r: 0, t: "arrow" }, first)).toBe(
      "Not your turn yet",
    );
    const tower = state.towers[0]!;
    const ownerGold = state.gold[tower.owner];
    applyAction(state, { type: "sell", id: tower.id }, tower.owner);
    expect(state.gold[tower.owner]).toBe(ownerGold + 18);
    expect(state.towers).toHaveLength(0);
  });

  it("starts the wave when both seats are ready", () => {
    const state = newMatch(level1(), 1);
    applyAction(state, { type: "ready" }, 0);
    expect(state.phase).toBe("build");
    applyAction(state, { type: "ready" }, 1);
    expect(state.phase).toBe("wave");
    expect(state.wave).toBe(1);
    expect(state.waveCount).toBe(level1().wavePlan[0]!.count);
  });

  it("steps the simulation deterministically", () => {
    const state = newMatch(level1(), 1);
    state.phase = "wave";
    state.wave = 1;
    state.waveCount = 5;
    state.spacingMs = 1000;
    state.spawned = 0;
    state.spawnT = 0;
    let first = state;
    let second = state;
    for (let index = 0; index < 20; index += 1) {
      first = stepSim(first, 40);
      second = stepSim(second, 40);
    }
    expect(first.enemies).toEqual(second.enemies);
    expect(first.lives).toBe(second.lives);
    expect(first.enemies.length).toBeGreaterThan(0);
  });

  it("loses a life per leak", () => {
    const state = newMatch(level1(), 1);
    const geometry = geometryFor(state.waypoints);
    state.phase = "wave";
    state.wave = 1;
    state.waveCount = 1;
    state.spawned = 1;
    state.spawnT = 999;
    state.enemies = [
      { id: 1, d: geometry.total - 1, hp: 10, maxHp: 10, speed: 100, gold: 1, kind: "grunt", slowT: 0, hitBy: 0 },
    ];
    const next = stepSim(state, 100);
    expect(next.lives).toBe(state.lives - 1);
    expect(next.enemies).toHaveLength(0);
  });

  it("frost slows enemies and kills pay the tower owner", () => {
    const state = newMatch(level1(), 1);
    state.cheats.free = true;
    applyAction(state, { type: "build", c: 1, r: 1, t: "frost" }, 0);
    state.phase = "wave";
    state.wave = 1;
    state.waveCount = 1;
    state.spawned = 1;
    state.spawnT = 999;
    state.enemies = [
      { id: 1, d: 0, hp: 100, maxHp: 100, speed: 5, gold: 7, kind: "grunt", slowT: 0, hitBy: 0 },
    ];
    const slowed = stepSim(state, 100);
    expect(slowed.enemies[0]?.slowT ?? 0).toBeGreaterThan(0);
    expect(slowed.enemies[0]?.hp ?? 0).toBeLessThan(100);

    const lethal = newMatch(level1(), 1);
    lethal.cheats.free = true;
    applyAction(lethal, { type: "build", c: 1, r: 1, t: "arrow" }, 0);
    lethal.phase = "wave";
    lethal.wave = 1;
    lethal.waveCount = 1;
    lethal.spawned = 1;
    lethal.spawnT = 999;
    lethal.enemies = [
      { id: 1, d: 0, hp: 1, maxHp: 10, speed: 5, gold: 9, kind: "grunt", slowT: 0, hitBy: 0 },
    ];
    const killed = stepSim(lethal, 100);
    expect(killed.enemies).toHaveLength(0);
    expect(killed.earned[0]).toBe(9);
  });

  it("awards the wave bonus and flips the first builder", () => {
    const state = newMatch(level1(), 1);
    state.wave = 1;
    state.phase = "wave";
    const gold: [number, number] = [state.gold[0], state.gold[1]];
    waveCleared(state);
    expect(state.gold).toEqual([gold[0] + waveBonus(1), gold[1] + waveBonus(1)]);
    expect(state.phase).toBe("build");
    expect(state.ready).toEqual([false, false]);
    expect(state.firstSeat).toBe(state.turn);
  });

  it("wins after wave 8 and loses all lives", () => {
    const win = newMatch(level1(), 1);
    win.wave = WAVES;
    win.phase = "wave";
    win.earned = [12, 8];
    waveCleared(win);
    expect(win.over).toBe(true);
    expect(win.won).toBe(true);
    expect(win.winner).toBe(0);

    const lose = newMatch(level1(), 1);
    lose.phase = "wave";
    lose.wave = 1;
    lose.waveCount = 1;
    lose.spawned = 1;
    lose.spawnT = 999;
    lose.lives = 1;
    const geometry = geometryFor(lose.waypoints);
    lose.enemies = [
      { id: 1, d: geometry.total - 1, hp: 10, maxHp: 10, speed: 100, gold: 1, kind: "grunt", slowT: 0, hitBy: 0 },
    ];
    const next = stepSim(lose, 100);
    expect(next.over).toBe(true);
    expect(next.won).toBe(false);
  });

  it("applies cheats and marks the run", () => {
    const state = newMatch(level1(), 1);
    const gold = state.gold[0];
    applyAction(state, { type: "cheat", kind: "gold" }, 0);
    expect(state.gold[0]).toBe(gold + 150);
    expect(state.cheatsUsed).toBe(true);
    applyAction(state, { type: "cheat", kind: "free" }, 0);
    expect(state.cheats.free).toBe(true);
  });

  it("gives the bot a legal build action", () => {
    const state = newMatch(level1(), 1);
    state.turn = 1;
    const action = botAction(state);
    expect(action).not.toBeNull();
    if (action?.type === "build") {
      expect(canBuild(state, action.c, action.r)).toBe(true);
    }
  });

  it("finds the best build spot for a hint", () => {
    const state = newMatch(level1(), 1);
    const option = bestBuildOption(state, 0, ["arrow"]);
    expect(option).not.toBeNull();
    expect(option!.coverage).toBeGreaterThan(0);
  });
});
