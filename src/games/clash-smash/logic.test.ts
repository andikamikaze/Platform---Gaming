import { describe, expect, it } from "vitest";
import {
  H,
  HERO_SPAWN,
  SHOCK,
  W,
  type RunState,
  beginDash,
  cheatKillAll,
  createRun,
  finishRun,
  generateLevel,
  heroInBush,
  isLevelSolvable,
  levelProblems,
  makeRng,
  stepRun,
  useShockwave,
} from "./logic";
import { levelConfig } from "./levels";

function runFor(levelIndex: number, seed = 7): RunState {
  return createRun(levelConfig(levelIndex), { random: makeRng(seed) });
}

function tick(run: RunState, frames: number): void {
  for (let i = 0; i < frames; i += 1) stepRun(run, 1 / 60);
}

describe("run setup", () => {
  it("spawns the first wave and the hero at the bottom", () => {
    const run = runFor(1);
    expect(run.phase).toBe("play");
    expect(run.levelNum).toBe(1);
    expect(run.enemies).toHaveLength(3);
    expect(
      run.enemies.every((enemy) => enemy.type === "bee" || enemy.type === "dummy"),
    ).toBe(true);
    expect(run.enemies.some((enemy) => enemy.type === "bee")).toBe(true);
    expect(run.hero.x).toBe(HERO_SPAWN.x);
    expect(run.hero.y).toBe(HERO_SPAWN.y);
    expect(run.hero.hp).toBe(100);
    expect(run.hero.maxHp).toBe(100);
    expect(run.hero.dmg).toBe(24);
    expect(run.gateOpen).toBe(false);
  });

  it("applies hero upgrades from the save", () => {
    const run = createRun(levelConfig(1), { random: makeRng(1), upHp: 2, upDmg: 3 });
    expect(run.hero.maxHp).toBe(130);
    expect(run.hero.hp).toBe(130);
    expect(run.hero.dmg).toBe(36);
  });
});

describe("dash combat", () => {
  it("dashes into an enemy, damaging it, and respects the cooldown", () => {
    const run = runFor(1);
    run.hero.x = 360;
    run.hero.y = 400;
    const enemy = run.enemies[0];
    expect(enemy).toBeDefined();
    if (!enemy) return;
    enemy.x = 360;
    enemy.y = 360;
    enemy.hp = 100;
    enemy.maxHp = 100;
    expect(beginDash(run, 0, -1, 1)).toBe(true);
    expect(beginDash(run, 0, -1, 1)).toBe(false);
    stepRun(run, 1 / 60);
    expect(enemy.hp).toBeLessThan(100);
  });

  it("awards score, coins and a combo for multi-kills in one dash", () => {
    const run = runFor(1);
    run.hero.x = 360;
    run.hero.y = 360;
    for (const enemy of run.enemies) {
      enemy.x = 360;
      enemy.y = 360;
      enemy.hp = 10;
    }
    const expectedScore = run.enemies.reduce((sum, enemy) => sum + enemy.score, 0);
    const expectedCoins = run.enemies.reduce((sum, enemy) => sum + enemy.coins, 0);
    beginDash(run, 0, -1, 1);
    stepRun(run, 1 / 60);
    expect(run.enemies.every((enemy) => enemy.dead)).toBe(true);
    expect(run.score).toBe(expectedScore);
    expect(run.coinsRun).toBeGreaterThanOrEqual(expectedCoins);
    expect(run.comboHits).toBe(3);
    expect(run.combo).toBeCloseTo(1.2);
  });

  it("hides the hero in a bush and boosts the dash out", () => {
    const run = runFor(5);
    const bush = run.obstacles.find((obstacle) => obstacle.type === "bush");
    expect(bush).toBeDefined();
    if (!bush) return;
    run.hero.x = bush.x;
    run.hero.y = bush.y;
    stepRun(run, 1 / 60);
    expect(heroInBush(run)).toBe(true);
    expect(run.hero.inBush).toBe(true);

    const enemy = run.enemies[0];
    expect(enemy).toBeDefined();
    if (!enemy) return;
    enemy.x = run.hero.x + 10;
    enemy.y = run.hero.y;
    enemy.hp = 100;
    enemy.maxHp = 100;
    beginDash(run, 1, 0, 1);
    expect(run.hero.bushBoost).toBeGreaterThan(0);
    stepRun(run, 1 / 60);
    expect(enemy.hp).toBeCloseTo(100 - 24 * 1.25);
  });

  it("breaks destructible blocks with dashes", () => {
    const run = runFor(14);
    run.god = true;
    const block = run.obstacles.find((obstacle) => obstacle.type === "block");
    expect(block).toBeDefined();
    if (!block) return;
    for (let attempt = 0; attempt < 4 && !block.dead; attempt += 1) {
      run.hero.x = block.x;
      run.hero.y = block.y + block.h / 2 + 10;
      run.hero.dashCd = 0;
      run.hero.dashing = false;
      beginDash(run, 0, -1, 1);
      tick(run, 45);
    }
    expect(block.dead).toBe(true);
  });
});

describe("waves, gate and stars", () => {
  it("opens the gate after the last wave and wins on touch", () => {
    const run = runFor(1);
    for (const enemy of run.enemies) enemy.dead = true;
    stepRun(run, 1 / 60);
    expect(run.gateOpen).toBe(true);
    run.hero.x = run.gate.x;
    run.hero.y = run.gate.y;
    stepRun(run, 1 / 60);
    expect(run.phase).toBe("win");
    expect(run.starsEarned).toBe(3);
  });

  it("wins boss levels without a gate once the boss wave is cleared", () => {
    const run = runFor(67);
    expect(run.level.gate).toBe(false);
    for (const enemy of run.enemies) enemy.dead = true;
    stepRun(run, 1 / 60);
    expect(run.enemies.some((enemy) => !enemy.dead && enemy.type === "boss")).toBe(true);
    for (const enemy of run.enemies) enemy.dead = true;
    stepRun(run, 1 / 60);
    expect(run.phase).toBe("win");
  });

  it("scores stars from clear, HP and time", () => {
    const full = runFor(1);
    full.time = 10;
    full.hero.hp = full.hero.maxHp;
    finishRun(full, true);
    expect(full.starsEarned).toBe(3);

    const hurt = runFor(1);
    hurt.time = 999;
    hurt.hero.hp = 10;
    finishRun(hurt, true);
    expect(hurt.starsEarned).toBe(1);

    const lost = runFor(1);
    finishRun(lost, false);
    expect(lost.starsEarned).toBe(0);
    expect(lost.phase).toBe("lose");
  });

  it("killing enemies with the cheat still advances the wave", () => {
    const run = runFor(13);
    const wave = run.waveIndex;
    cheatKillAll(run);
    expect(run.cheated).toBe(true);
    stepRun(run, 1 / 60);
    expect(run.waveIndex).toBe(wave + 1);
  });
});

describe("simulation stability", () => {
  it("stays deterministic for the same seed", () => {
    const simulate = (): unknown => {
      const run = runFor(40, 123);
      tick(run, 600);
      return {
        hero: [run.hero.x, run.hero.y, run.hero.hp].map((value) => Math.round(value * 1e6)),
        enemies: run.enemies.map((enemy) => [
          enemy.type,
          Math.round(enemy.x * 1e6),
          Math.round(enemy.y * 1e6),
          Math.round(enemy.hp * 1e6),
        ]),
        score: run.score,
        time: Math.round(run.time * 1e6),
        phase: run.phase,
      };
    };
    expect(simulate()).toEqual(simulate());
  });

  it("keeps the hero and enemies inside the arena during a long run", () => {
    const run = runFor(50, 9);
    run.god = true;
    tick(run, 1200); // 20 simulated seconds
    expect(run.hero.x).toBeGreaterThanOrEqual(0);
    expect(run.hero.x).toBeLessThanOrEqual(W);
    expect(run.hero.y).toBeGreaterThanOrEqual(0);
    expect(run.hero.y).toBeLessThanOrEqual(H);
    for (const enemy of run.enemies) {
      expect(Number.isFinite(enemy.x)).toBe(true);
      expect(Number.isFinite(enemy.y)).toBe(true);
      expect(enemy.x).toBeGreaterThanOrEqual(0);
      expect(enemy.x).toBeLessThanOrEqual(W);
    }
  });
});

describe("enemy pursuit", () => {
  it("chases a hero standing below the old bottom clamp", () => {
    const run = runFor(1);
    run.hero.x = W / 2;
    run.hero.y = H - 40; // the old enemy clamp stopped at H - 140
    const enemy = run.enemies.find((candidate) => candidate.type !== "dummy");
    if (!enemy) throw new Error("level 1 needs a moving enemy");
    enemy.x = W / 2;
    enemy.y = H - 220;
    enemy.speed = 420;
    run.enemies = [enemy];

    const hp = run.hero.hp;
    tick(run, 240); // four simulated seconds
    expect(run.hero.hp).toBeLessThan(hp);
  });

  it("slides around a wall instead of sticking to it", () => {
    const run = runFor(1);
    run.obstacles = [
      { type: "wall", x: W / 2, y: 600, r: 0, w: 300, h: 36, hp: 0, maxHp: 0, dead: false },
    ];
    run.hero.x = W / 2;
    run.hero.y = 700;
    const enemy = run.enemies.find((candidate) => candidate.type !== "dummy");
    if (!enemy) throw new Error("level 1 needs a moving enemy");
    enemy.x = W / 2;
    enemy.y = 480;
    enemy.hp = 10_000;
    enemy.maxHp = 10_000;
    enemy.speed = 220;
    run.enemies = [enemy];

    const startX = enemy.x;
    tick(run, 180); // three simulated seconds
    expect(Math.abs(enemy.x - startX)).toBeGreaterThan(20);
  });
});

describe("shockwave", () => {
  it("damages nearby enemies, knocks them back and starts a cooldown", () => {
    const run = runFor(1);
    run.hero.x = 360;
    run.hero.y = 500;
    const enemy = run.enemies[0];
    if (!enemy) throw new Error("level 1 needs an enemy");
    enemy.x = 400;
    enemy.y = 500;
    enemy.hp = 100;
    enemy.maxHp = 100;
    const hp = enemy.hp;

    expect(useShockwave(run)).toBe(true);
    expect(enemy.hp).toBeLessThan(hp);
    expect(run.hero.shockCd).toBe(SHOCK.cooldown);
    expect(useShockwave(run)).toBe(false);
  });

  it("leaves enemies outside the radius alone", () => {
    const run = runFor(1);
    run.hero.x = 360;
    run.hero.y = 500;
    const enemy = run.enemies[0];
    if (!enemy) throw new Error("level 1 needs an enemy");
    enemy.x = 360 + SHOCK.radius + 200;
    enemy.y = 500;
    const hp = enemy.hp;

    useShockwave(run);
    expect(enemy.hp).toBe(hp);
  });

  it("recharges over time", () => {
    const run = runFor(1);
    for (const enemy of run.enemies) {
      enemy.x = 60;
      enemy.y = 60;
    }
    useShockwave(run);
    tick(run, Math.ceil(SHOCK.cooldown * 60) + 2);
    expect(run.hero.shockCd).toBe(0);
  });
});

describe("endless generator", () => {
  it("is deterministic, valid and never uses Math.random", () => {
    const first = generateLevel(101);
    const second = generateLevel(101);
    expect(first).toEqual(second);
    expect(first.endless).toBe(true);
    expect(first.id).toBe(101);
    expect(levelProblems(first)).toEqual([]);
    expect(isLevelSolvable(first)).toBe(true);

    const original = Math.random;
    Math.random = () => {
      throw new Error("Math.random() must not be used by level generation");
    };
    try {
      expect(() => generateLevel(137)).not.toThrow();
    } finally {
      Math.random = original;
    }
  });

  it("scales the arena with the level number", () => {
    const early = generateLevel(101);
    const late = generateLevel(400);
    expect(late.name).toBe("Endless 400");
    expect(late.timeTarget).toBeGreaterThanOrEqual(early.timeTarget);
    expect(levelProblems(late)).toEqual([]);
  });

  it("rejects broken level data", () => {
    const good = generateLevel(120);
    expect(levelProblems(good)).toEqual([]);
    expect(levelProblems({ ...good, name: " " }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...good, timeTarget: 1 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...good, waves: [] }).length).toBeGreaterThan(0);
    expect(
      levelProblems({ ...good, obstacles: [{ type: "bush", x: -50, y: 600, r: 40 }] }).length,
    ).toBeGreaterThan(0);
  });
});
