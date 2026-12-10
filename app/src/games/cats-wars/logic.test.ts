import { describe, expect, it } from "vitest";
import {
  DT,
  WEAPONS,
  WEAPON_CATEGORIES,
  W,
  aliveCats,
  applyAction,
  buildTerrain,
  canPlayLevel,
  carve,
  clamp,
  createBattleState,
  explode,
  generateHeights,
  mulberry32,
  newBotMemory,
  previewTrajectory,
  solid,
  solveRocket,
  stepGame,
  surfaceY,
  teamCats,
  WL,
  type CatsWarsState,
} from "./logic";
import { levelConfig } from "./levels";

function freshState(level = 1): { state: CatsWarsState; random: () => number } {
  const random = mulberry32(0xc0ffee + level);
  const state = createBattleState(levelConfig(level), random);
  return { state, random };
}

describe("seeded random", () => {
  it("is deterministic for the same seed", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let i = 0; i < 20; i += 1) expect(a()).toBe(b());
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });
});

describe("terrain", () => {
  it("generates deterministic, clamped heights", () => {
    const first = generateHeights(1101);
    const second = generateHeights(1101);
    expect(Array.from(first.heights)).toEqual(Array.from(second.heights));
    for (let x = 0; x < W; x += 1) {
      const value = first.heights[x] ?? 0;
      expect(value).toBeGreaterThanOrEqual(150);
      expect(value).toBeLessThanOrEqual(WL - 50);
      if (x > 0) expect(Math.abs(value - (first.heights[x - 1] ?? 0))).toBeLessThanOrEqual(1);
    }
  });

  it("builds a solid mask below the surface", () => {
    const terrain = buildTerrain(1101);
    for (const x of [10, 240, 480, 720, 950]) {
      const top = surfaceY(terrain, x);
      expect(top).toBeLessThan(WL);
      expect(solid(terrain, x, top)).toBe(true);
      if (top > 0) expect(solid(terrain, x, top - 1)).toBe(false);
      expect(solid(terrain, x, terrain.height - 1)).toBe(true);
    }
  });

  it("carves craters out of the mask", () => {
    const terrain = buildTerrain(1101);
    const x = 400;
    const top = surfaceY(terrain, x);
    expect(carve(terrain, x, top + 4, 10)).toBe(true);
    expect(solid(terrain, x, top + 4)).toBe(false);
  });

  it("accepts every static level as playable", () => {
    for (let index = 1; index <= 100; index += 1) {
      const level = levelConfig(index);
      expect(canPlayLevel(level), `level ${index}`).toBe(true);
    }
  });
});

describe("weapon roster", () => {
  it("keeps 60 unique weapons in 12 lines of 5", () => {
    expect(WEAPONS).toHaveLength(60);
    expect(new Set(WEAPONS.map((weapon) => weapon.id)).size).toBe(60);
    for (let line = 1; line <= 12; line += 1) {
      expect(WEAPONS.filter((weapon) => weapon.line === line)).toHaveLength(5);
    }
    expect(WEAPONS[0]?.id).toBe("bazooka");
    expect(WEAPONS[20]?.id).toBe("dynamite");
    expect(WEAPONS[41]?.id).toBe("holy_grenade");
    expect(WEAPONS[59]?.id).toBe("magic_bullet");
  });

  it("maps every weapon to exactly one category tab", () => {
    const seen = new Set<number>();
    for (const indices of Object.values(WEAPON_CATEGORIES)) {
      for (const index of indices) {
        expect(seen.has(index)).toBe(false);
        seen.add(index);
      }
    }
    expect(seen.size).toBe(60);
    for (let index = 0; index < 60; index += 1) expect(seen.has(index)).toBe(true);
  });
});

describe("battle setup", () => {
  it("spawns both teams with the campaign loadout", () => {
    const { state } = freshState(6);
    expect(state.cats).toHaveLength(4);
    expect(teamCats(state, 0)).toHaveLength(2);
    expect(teamCats(state, 1)).toHaveLength(2);
    expect(state.mission?.name).toBe("Kucing Kembar");
    expect(state.mission?.turnsTotal).toBe(20);
    expect(state.phase).toBe("aim");
    expect(state.turnTeam).toBe(0);
    for (const cat of teamCats(state, 1)) expect(cat.maxHp).toBe(70);
    expect(state.terrain.mask.length).toBe(W * 540);
  });

  it("adds the campaign enemy ammo on top of the defaults", () => {
    const { state } = freshState(3);
    const grenade = WEAPONS.findIndex((weapon) => weapon.id === "grenade");
    expect(state.ammo[1][grenade]).toBe((WEAPONS[grenade]?.ammo ?? 0) + 1);
    expect(state.ammo[0][grenade]).toBe(WEAPONS[grenade]?.ammo);
  });
});

describe("combat rules", () => {
  it("damages and knocks cats with explosion falloff", () => {
    const { state } = freshState(1);
    const attacker = state.cats.find((cat) => cat.team === 0);
    const enemy = state.cats.find((cat) => cat.team === 1);
    expect(attacker).toBeDefined();
    expect(enemy).toBeDefined();
    if (!attacker || !enemy) return;
    enemy.x = attacker.x + 20;
    enemy.y = attacker.y;
    const before = enemy.hp;
    explode(state, attacker.x + 10, attacker.y - 7, 40, 50, 6, { attacker: attacker.id });
    expect(enemy.hp).toBeLessThan(before);
    expect(Math.abs(enemy.vx) + Math.abs(enemy.vy)).toBeGreaterThan(0);
  });

  it("lets god mode absorb the same explosion", () => {
    const { state } = freshState(1);
    const attacker = state.cats.find((cat) => cat.team === 0);
    const enemy = state.cats.find((cat) => cat.team === 1);
    if (!attacker || !enemy) return;
    state.cheats.god = enemy.team;
    enemy.x = attacker.x + 20;
    enemy.y = attacker.y;
    const before = enemy.hp;
    explode(state, attacker.x + 10, attacker.y - 7, 40, 50, 6, { attacker: attacker.id });
    expect(enemy.hp).toBe(before);
  });

  it("clamps aim and rejects actions from the wrong team", () => {
    const { state, random } = freshState(1);
    applyAction(state, { type: "aim", dir: -1, a: 500 }, 0, random);
    expect(state.aim).toBe(85);
    expect(state.cats[state.cur]?.dir).toBe(-1);
    const before = state.aim;
    applyAction(state, { type: "aim", dir: 1, a: -500 }, 1, random);
    expect(state.aim).toBe(before);
  });

  it("kills cats that fall into the water", () => {
    const { state, random } = freshState(1);
    const cat = state.cats.find((entry) => entry.team === 0);
    if (!cat) return;
    cat.x = 480;
    cat.y = WL + 12;
    stepGame(state, { dt: DT, random });
    expect(cat.alive).toBe(false);
  });

  it("fires the bazooka and enters the resolve phase", () => {
    const { state, random } = freshState(1);
    state.phase = "aim";
    state.turnTeam = 0;
    state.cur = 0;
    state.weapon = 0;
    state.aim = 40;
    state.power = 60;
    state.charging = true;
    applyAction(state, { type: "release" }, 0, random);
    expect(state.projs.length).toBeGreaterThan(0);
    expect(state.phase).toBe("resolve");
    expect(state.charging).toBe(false);
  });

  it("resolves a fired turn back to the next team", () => {
    const { state, random } = freshState(1);
    state.turnTeam = 0;
    state.cur = 0;
    state.weapon = WEAPONS.findIndex((weapon) => weapon.id === "skip");
    applyAction(state, { type: "weapon", w: state.weapon }, 0, random);
    state.charging = true;
    applyAction(state, { type: "release" }, 0, random);
    expect(state.phase).toBe("resolve");
    for (let i = 0; i < 60 * 5 && state.phase === "resolve"; i += 1) {
      stepGame(state, { dt: DT, random });
    }
    expect(state.turnTeam).toBe(1);
  });

  it("previews a short aim trajectory", () => {
    const { state } = freshState(1);
    state.phase = "aim";
    state.cur = 0;
    const points = previewTrajectory(state);
    expect(points.length).toBeGreaterThan(0);
    expect(points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
  });
});

describe("bot AI", () => {
  it("plans a rocket solution within aim limits", () => {
    const { state } = freshState(4);
    const bot = state.cats.findIndex((cat) => cat.team === 1);
    const target = aliveCats(state, 0)[0];
    if (bot < 0 || !target) return;
    const cat = state.cats[bot];
    if (!cat) return;
    const plan = solveRocket(state, bot, target.x >= cat.x ? 1 : -1, target.x, target.y, state.wind);
    expect(plan.angle).toBeGreaterThanOrEqual(-15);
    expect(plan.angle).toBeLessThanOrEqual(80);
    expect(plan.power).toBeGreaterThanOrEqual(20);
    expect(plan.power).toBeLessThanOrEqual(100);
  });

  it("aims, charges and fires on the bot turn", () => {
    const { state, random } = freshState(2);
    const bot = newBotMemory();
    state.turnTeam = 1;
    state.cur = state.cats.findIndex((cat) => cat.team === 1);
    state.phase = "aim";
    state.timer = 10;
    for (let i = 0; i < 60 * 40 && state.phase === "aim"; i += 1) {
      stepGame(state, { dt: DT, random, bot });
    }
    expect(state.phase).not.toBe("aim");
  });
});

describe("helpers", () => {
  it("clamps numbers", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-5, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });
});
