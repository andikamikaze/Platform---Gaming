import { describe, expect, it } from "vitest";
import {
  AIM_MAX,
  AIM_MIN,
  GROUND,
  PICKABLE,
  TANKS,
  ZONE,
  aimClamp,
  applyCheat,
  beginBattle,
  beginRun,
  botFire,
  botManeuver,
  buildEnemies,
  createRun,
  effDamage,
  findSolution,
  fire,
  fireShot,
  genWave,
  isLevelSolvable,
  levelProblems,
  makeProjs,
  pickTank,
  placeMix,
  playerStats,
  resolveShot,
  rng,
  setPose,
  simulateShot,
  toggleCheat,
  type EnemyPlan,
  type TankCombatLevel,
} from "./logic";

const TEST_LEVEL: TankCombatLevel = {
  id: 1,
  name: "Test Range",
  terrain: 101,
  target: "eliminate",
  mods: { hp: 105, dmg: 105, ehp: 85, edmg: 85 },
  mix: [{ t: "light", elite: 0 }],
};

function planOf(level: TankCombatLevel): EnemyPlan {
  return { mix: level.mix, mods: level.mods, terrain: level.terrain, endless: Boolean(level.endless) };
}

function battleState(level: TankCombatLevel = TEST_LEVEL, veh: "light" | "medium" | "mortar" | "mbt" | "rocket" | "artillery" = "medium") {
  const state = createRun();
  expect(pickTank(state, veh)).toBe(true);
  expect(beginRun(state, level, rng(11))).toBe(true);
  expect(beginBattle(state)).toBe(true);
  // Pin the turn so the rules tests do not depend on the coin toss.
  state.turn = 0;
  state.turnStartX = state.player?.x ?? 0;
  return state;
}

function aimAtFirstEnemy(state: ReturnType<typeof battleState>): void {
  const enemy = state.enemies[0];
  if (!enemy || !state.player) throw new Error("missing enemy or player");
  const ty = enemy.type === "bunker" ? GROUND - 30 : GROUND - 24;
  const tr = enemy.type === "bunker" ? 48 : 24;
  const sol = findSolution(1, state.player.veh, enemy.x, ty, tr, ZONE[0]);
  if (!sol) throw new Error("no firing solution");
  state.player.x = sol.x;
  state.player.aim = sol.aim;
}

describe("tank-combat roster and math", () => {
  it("keeps the legacy tank classes", () => {
    expect(Object.keys(TANKS)).toHaveLength(7);
    expect(TANKS.light.hp).toBe(70);
    expect(TANKS.bunker.boss).toBe(true);
    expect(PICKABLE).toHaveLength(6);
    expect(PICKABLE).not.toContain("bunker");
  });

  it("applies the armor damage formula", () => {
    expect(effDamage(20, 0)).toBe(20);
    expect(effDamage(20, 10)).toBe(10);
    expect(effDamage(0, 5)).toBe(0);
    expect(effDamage(1, 100)).toBe(1);
  });

  it("clamps aim into the legacy envelope", () => {
    expect(aimClamp(0)).toBe(AIM_MIN);
    expect(aimClamp(9)).toBe(AIM_MAX);
    expect(aimClamp(Number.NaN)).toBe(0.6);
  });

  it("scales player stats with the level and modifiers", () => {
    expect(playerStats("medium", 1, {})).toEqual({ hp: 260, dmg: 48 });
    expect(playerStats("medium", 1, { hp: 200 }).hp).toBe(520);
    expect(playerStats("medium", 100, {})).toEqual({ hp: Math.round(100 * 2.6 * 1.9), dmg: 20 * 2.4 * 2.2 });
  });

  it("spawns one projectile per salvo", () => {
    expect(makeProjs(200, 0.6, 1, "medium")).toHaveLength(1);
    const salvo = makeProjs(200, 0.6, 1, "rocket");
    expect(salvo).toHaveLength(2);
    for (const p of salvo) expect(p.vx).toBeGreaterThan(0);
  });
});

describe("tank-combat ballistics", () => {
  it("simulates hits, dirt and out-of-world shots", () => {
    const hit = simulateShot({ x: 0, y: 100, vx: 0, vy: 0, g: 1 }, [{ x: 0, y: 100, r: 10, idx: 2 }]);
    expect(hit.kind).toBe("hit");
    expect(hit.idx).toBe(2);

    const dirt = simulateShot({ x: 0, y: GROUND + 40, vx: 10, vy: 0, g: 1 }, []);
    expect(dirt.kind).toBe("dirt");
    expect(dirt.y).toBe(GROUND - 4);

    const out = simulateShot({ x: 1400, y: 100, vx: 400, vy: 0, g: 1 }, []);
    expect(out.kind).toBe("out");
  });

  it("finds a real firing solution for an enemy position", () => {
    const sol = findSolution(1, "medium", 900, GROUND - 24, 24, ZONE[0]);
    expect(sol).not.toBeNull();
    if (!sol) return;
    const projectile = makeProjs(sol.x, sol.aim, 1, "medium")[0];
    expect(projectile).toBeDefined();
    if (!projectile) return;
    expect(simulateShot(projectile, [{ x: 900, y: GROUND - 24, r: 24, idx: 0 }]).kind).toBe("hit");
  });

  it("places the bunker at the back of the line", () => {
    const placed = placeMix([
      { t: "light", elite: 0 },
      { t: "bunker", elite: 0 },
      { t: "medium", elite: 1 },
    ]);
    expect(placed.find((e) => e.t === "bunker")?.x).toBe(1290);
    const line = placed.filter((e) => e.t !== "bunker").map((e) => e.x);
    expect(line).toEqual([880, 1170]);
  });
});

describe("tank-combat wave building", () => {
  it("generates deterministic endless waves with reachable enemies", () => {
    const first = genWave(101, "medium", 123456);
    const second = genWave(101, "medium", 123456);
    expect(first).toEqual(second);
    expect(first.enemies.length).toBeGreaterThan(0);
    expect(first.info.margin).toBeGreaterThanOrEqual(1.25);
    for (const enemy of first.enemies) {
      const ty = enemy.type === "bunker" ? GROUND - 30 : GROUND - 24;
      const tr = enemy.type === "bunker" ? 48 : 24;
      expect(findSolution(1, "medium", enemy.x, ty, tr, ZONE[0])).not.toBeNull();
    }
  });

  it("spawns a bunker boss on every fifth endless wave", () => {
    const boss = genWave(105, "medium", 999);
    expect(boss.enemies[0]?.type).toBe("bunker");
    expect(boss.info.boss).toBe(true);
  });

  it("builds a handcrafted level mix and keeps the fairness margin", () => {
    const built = buildEnemies(planOf(TEST_LEVEL), 1, "medium");
    expect(built.enemies.length).toBeGreaterThan(0);
    expect(built.info.margin).toBeGreaterThanOrEqual(1.25);
    expect(built.enemies[0]?.hp).toBeGreaterThan(0);
    expect(built.enemies[0]?.dmg).toBeGreaterThan(0);
  });

  it("rejects malformed level payloads", () => {
    expect(levelProblems(TEST_LEVEL)).toEqual([]);
    const broken: TankCombatLevel = {
      ...TEST_LEVEL,
      id: 0,
      name: " ",
      terrain: Number.NaN,
      mods: { hp: -1 },
      mix: [],
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
    expect(isLevelSolvable(broken)).toBe(false);
  });

  it("solves the first level with every pickable tank", () => {
    for (const veh of PICKABLE) {
      expect(isLevelSolvable(TEST_LEVEL, veh), veh).toBe(true);
    }
  });
});

describe("tank-combat combat flow", () => {
  it("goes from pick to roll-out to battle", () => {
    const state = createRun();
    expect(state.phase).toBe("pick");
    expect(beginRun(state, TEST_LEVEL, rng(1))).toBe(false);
    expect(pickTank(state, "medium")).toBe(true);
    expect(beginRun(state, TEST_LEVEL, rng(1))).toBe(true);
    expect(state.phase).toBe("rollout");
    expect(state.player?.hp).toBeGreaterThan(0);
    expect(state.enemies.length).toBeGreaterThan(0);
    expect(beginBattle(state)).toBe(true);
    expect(state.phase).toBe("battle");
  });

  it("fires, resolves and damages the enemy", () => {
    const state = battleState();
    aimAtFirstEnemy(state);
    const enemy = state.enemies[0];
    if (!enemy) throw new Error("missing enemy");
    const hpBefore = enemy.hp;
    fire(state);
    expect(state.phase).toBe("flight");
    expect(state.shot?.side).toBe(0);
    resolveShot(state);
    expect(enemy.hp).toBeLessThan(hpBefore);
    expect(state.shot).toBeNull();
    expect(state.fx).not.toBeNull();
  });

  it("clears the level when every enemy is destroyed", () => {
    const state = battleState();
    const enemy = state.enemies[0];
    if (!enemy) throw new Error("missing enemy");
    enemy.hp = 1;
    state.cheats.onehit = true;
    aimAtFirstEnemy(state);
    fire(state);
    resolveShot(state);
    expect(state.phase).toBe("clear");
    expect(state.score).toBeGreaterThan(0);
    expect(state.waveInfo?.bonus).toBe(100 + state.wave * 25);
  });

  it("loses when the player tank is destroyed, unless god mode absorbs it", () => {
    const state = battleState();
    const player = state.player;
    const enemy = state.enemies[0];
    if (!player || !enemy) throw new Error("missing tank");
    state.turn = 1;
    const sol = findSolution(-1, enemy.type, player.x, GROUND - 24, 24, [Math.max(200, player.x + 150), ZONE[1][1]]);
    expect(sol).not.toBeNull();
    if (!sol) return;
    enemy.x = sol.x;
    enemy.aim = sol.aim;
    player.hp = 1;
    fireShot(state, 1);
    resolveShot(state);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(1);

    const guarded = battleState();
    const gp = guarded.player;
    const ge = guarded.enemies[0];
    if (!gp || !ge) throw new Error("missing tank");
    guarded.cheats.god = true;
    guarded.turn = 1;
    const gsol = findSolution(-1, ge.type, gp.x, GROUND - 24, 24, [Math.max(200, gp.x + 150), ZONE[1][1]]);
    if (!gsol) throw new Error("no enemy solution");
    ge.x = gsol.x;
    ge.aim = gsol.aim;
    gp.hp = 1;
    fireShot(guarded, 1);
    resolveShot(guarded);
    expect(guarded.phase).toBe("battle");
    expect(gp.hp).toBe(1);
  });

  it("clamps movement to the fuel budget and the driving zone", () => {
    const state = battleState();
    const player = state.player;
    if (!player) throw new Error("missing player");
    state.turnStartX = player.x;
    const fuel = TANKS[player.veh].fuel;
    setPose(state, player.x + 10_000, 0.5);
    expect(player.x).toBeLessThanOrEqual(state.turnStartX + fuel);
    expect(player.aim).toBe(0.5);
    setPose(state, player.x, 99);
    expect(player.aim).toBe(AIM_MAX);
  });

  it("runs the bot maneuver and shot", () => {
    const state = battleState();
    state.turn = 1;
    botManeuver(state);
    botFire(state, rng(7));
    const turnAfter: number = state.turn;
    expect(state.phase === "flight" || turnAfter === 0).toBe(true);
    if (state.phase === "flight") expect(state.shot?.side).toBe(1);
  });

  it("applies cheat toggles, healing and bonus score", () => {
    const state = battleState();
    expect(toggleCheat(state, "god")).toBe(true);
    expect(state.cheats.god).toBe(true);
    expect(state.cheated).toBe(true);
    if (state.player) state.player.hp = 1;
    applyCheat(state, "heal");
    expect(state.player?.hp).toBe(state.player?.maxHp);
    const before = state.score;
    applyCheat(state, "score");
    expect(state.score).toBe(before + 500);
  });
});
