import { describe, expect, it } from "vitest";
import {
  COLS,
  NO_INPUT,
  SKILLS,
  arenaConnected,
  castAbility,
  cheatAction,
  computeStats,
  createRun,
  damagePlayer,
  generateLevel,
  hitZombie,
  inSwingArc,
  mulberry32,
  pickDraft,
  pickDraftOption,
  stepRun,
  tryDash,
  type InputState,
  type RunState,
} from "./logic";
import { CAMPAIGN_LEVELS, generateEndlessLevel, levelConfig } from "./levels";

/** Simple reference bot: close in, swing, back off during a wind-up. */
function botInput(run: RunState): InputState {
  const me = run.players[0];
  if (!me) return NO_INPUT;
  let target: { x: number; y: number } | null = null;
  let best = 400;
  for (const zombie of run.zombies) {
    if (zombie.dead) continue;
    const d = Math.hypot(zombie.x - me.x, zombie.y - me.y);
    if (d < best) {
      best = d;
      target = zombie;
    }
  }
  if (!target) return NO_INPUT;
  const dx = target.x - me.x;
  const dy = target.y - me.y;
  const d = Math.hypot(dx, dy) || 1;
  const winding = run.zombies.some(
    (zombie) => !zombie.dead && zombie.st === "windup" && Math.hypot(zombie.x - me.x, zombie.y - me.y) < 90,
  );
  const flee = winding || me.hp < 25;
  return {
    mx: (flee ? -dx : dx) / d,
    my: (flee ? -dy : dy) / d,
    aim: null,
    atk: d < 90,
    aimMode: "auto",
    cast: null,
  };
}

describe("zombie-survival rules", () => {
  it("generates deterministic connected arenas", () => {
    for (const seed of [1, 42, 0xc0de001, 0xdeadbeef]) {
      const first = generateLevel(seed);
      expect(generateLevel(seed)).toEqual(first);
      expect(arenaConnected(first)).toBe(true);
      expect(first.open).toHaveLength(COLS * (480 / 40));
      expect(first.open.some((cell) => cell === 0)).toBe(true);
    }
  });

  it("stacks stats exactly like the legacy formulas", () => {
    const empty = computeStats({});
    expect(empty.maxHp).toBe(100);
    expect(empty.dmgMul).toBe(1);
    expect(empty.orbits).toBe(0);
    const powered = computeStats({ power: 3, vital: 2, frenzy: 2, wide: 1, dash: 2 });
    expect(powered.dmgMul).toBeCloseTo(Math.pow(1.18, 3));
    expect(powered.maxHp).toBe(140);
    expect(powered.cdMul).toBeCloseTo(0.81);
    expect(powered.arcAdd).toBe(10);
    expect(powered.rangeAdd).toBe(5);
    expect(powered.dashCd).toBeCloseTo(2 * Math.pow(0.85, 2));
  });

  it("drafts three unique skills deterministically", () => {
    const first = pickDraft(mulberry32(7));
    const second = pickDraft(mulberry32(7));
    expect(first).toEqual(second);
    expect(first).toHaveLength(3);
    expect(new Set(first).size).toBe(3);
    for (const id of first) expect(SKILLS.some((skill) => skill.id === id)).toBe(true);
  });

  it("checks swing arcs", () => {
    expect(inSwingArc(0, 0, 0, 30, 0, 50, 45)).toBe(true);
    expect(inSwingArc(0, 0, 0, 0, 30, 50, 45)).toBe(false);
    expect(inSwingArc(0, 0, 0, 60, 0, 50, 45)).toBe(false);
    expect(inSwingArc(0, 0, 0, 0, 30, 50, 90)).toBe(true);
  });

  it("keeps 100 static levels and a deterministic endless generator", () => {
    expect(CAMPAIGN_LEVELS).toBe(100);
    expect(levelConfig(1).name).toBe("First Bite");
    expect(levelConfig(101)).toEqual(generateEndlessLevel(101));
    expect(generateEndlessLevel(101)).toEqual(generateEndlessLevel(101));
    expect(generateEndlessLevel(101).endless).toBe(true);
  });

  it("clears level 1 with a kiting bot", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 12345 });
    let steps = 0;
    const maxSteps = 60 * 90;
    while (run.over === null && run.clearedLevel === null && steps < maxSteps) {
      if (run.phase === "draft" && run.draft) {
        const option = run.draft.options[0];
        if (option) pickDraftOption(run, option);
      } else {
        stepRun(run, 1 / 60, botInput(run));
        if (run.zombies.length && run.players[0] && run.players[0].dashCd <= 0 && run.players[0].hp < 60) {
          tryDash(run, run.players[0]);
        }
      }
      steps += 1;
    }
    expect(run.over).toBeNull();
    expect(run.clearedLevel).toBe(1);
    expect(run.kills).toBeGreaterThanOrEqual(4);
  });

  it("opens a skill draft after a wave is cleared and applies the pick", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 99 });
    stepRun(run, 1 / 60, NO_INPUT);
    expect(cheatAction(run, "skip")).toBe(true);
    stepRun(run, 1 / 60, NO_INPUT);
    expect(run.phase).toBe("draft");
    expect(run.draft?.options).toHaveLength(3);
    const option = run.draft?.options[0];
    expect(option).toBeDefined();
    if (!option) return;
    expect(pickDraftOption(run, option)).toBe(true);
    expect(run.phase).toBe("fight");
    expect(run.players[0]?.skills[option] ?? 0).toBeGreaterThanOrEqual(1);
  });

  it("spawns a boss through the cheat action", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 5 });
    expect(cheatAction(run, "boss")).toBe(true);
    expect(run.bossId).not.toBeNull();
    expect(run.zombies.some((zombie) => zombie.type === "boss")).toBe(true);
  });

  it("applies damage reduction from drafted armor", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 3 });
    const player = run.players[0]!;
    player.skills = { "iron-skin": 5 };
    player.stats = computeStats(player.skills);
    player.inv = 0;
    player.shield = 0;
    const before = player.hp;
    damagePlayer(run, player, 50, player.x + 10, player.y, 0);
    expect(before - player.hp).toBe(40);
  });

  it("uses the critical damage multiplier", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 4 });
    const player = run.players[0]!;
    player.stats = { ...computeStats({}), crit: 1, critMul: 3 };
    expect(cheatAction(run, "boss")).toBe(true);
    const boss = run.zombies.find((zombie) => zombie.type === "boss");
    expect(boss).toBeDefined();
    if (!boss) return;
    boss.hp = 100;
    boss.maxHp = 100;
    hitZombie(run, boss, 10, 1, 0, 0, player, { canCrit: true });
    expect(boss.hp).toBe(70);
  });

  it("stacks combo and bloodlust into hit damage", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 11 });
    const player = run.players[0]!;
    player.stats = { ...computeStats({}), comboDmg: 0.1, bloodlust: 0.1 };
    player.combo = 5;
    player.rage = 2;
    expect(cheatAction(run, "boss")).toBe(true);
    const boss = run.zombies.find((zombie) => zombie.type === "boss");
    expect(boss).toBeDefined();
    if (!boss) return;
    boss.hp = 200;
    boss.maxHp = 200;
    hitZombie(run, boss, 10, 1, 0, 0, player, { canCrit: false });
    expect(boss.hp).toBe(183);
    expect(player.combo).toBe(6);
    expect(player.comboT).toBeGreaterThan(0);
  });

  it("gains rage on a kill", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 13 });
    const player = run.players[0]!;
    player.stats = { ...computeStats({}), bloodlust: 0.1 };
    expect(cheatAction(run, "boss")).toBe(true);
    const boss = run.zombies.find((zombie) => zombie.type === "boss");
    expect(boss).toBeDefined();
    if (!boss) return;
    boss.hp = 1;
    hitZombie(run, boss, 10, 1, 0, 0, player, { canCrit: false });
    expect(player.rage).toBe(1);
    expect(player.rageT).toBeGreaterThan(0);
  });

  it("retaliates when damaged", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 14 });
    const player = run.players[0]!;
    player.stats = computeStats({ "explosive-blood": 1 });
    expect(cheatAction(run, "boss")).toBe(true);
    const boss = run.zombies.find((zombie) => zombie.type === "boss");
    expect(boss).toBeDefined();
    if (!boss) return;
    boss.x = player.x + 20;
    boss.y = player.y;
    boss.hp = 100;
    boss.maxHp = 100;
    player.inv = 0;
    player.shield = 0;
    damagePlayer(run, player, 10, player.x + 10, player.y, 0);
    expect(boss.hp).toBe(85);
  });

  it("spreads burn through chain reaction", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 12 });
    for (let i = 0; i < 180 && run.zombies.length < 2; i += 1) stepRun(run, 1 / 60, NO_INPUT);
    const [first, second] = run.zombies;
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    if (!first || !second) return;
    second.x = first.x + 20;
    second.y = first.y;
    second.burnT = 0;
    const player = run.players[0]!;
    player.stats = { ...computeStats({ burn: 1 }), chain: 1 };
    hitZombie(run, first, 1, 1, 0, 0, player, { canCrit: false });
    expect(second.burnT).toBeGreaterThan(0);
  });

  it("casts a fireball with a cooldown", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 21 });
    const player = run.players[0]!;
    player.abilities = ["fireball"];
    player.input = { ...NO_INPUT, aim: 0 };
    const before = run.shots.length;
    expect(castAbility(run, player, 0)).toBe(true);
    expect(run.shots.length).toBe(before + 1);
    expect(run.shots.at(-1)?.explode).toBeGreaterThan(0);
    expect(player.abilityCd.fireball).toBeGreaterThan(0);
    expect(castAbility(run, player, 0)).toBe(false);
  });

  it("casts a nova that damages and burns nearby zombies", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 22 });
    const player = run.players[0]!;
    player.abilities = ["flame-nova"];
    expect(cheatAction(run, "boss")).toBe(true);
    const boss = run.zombies.find((zombie) => zombie.type === "boss");
    expect(boss).toBeDefined();
    if (!boss) return;
    boss.x = player.x + 30;
    boss.y = player.y;
    boss.hp = 200;
    boss.maxHp = 200;
    expect(castAbility(run, player, 0)).toBe(true);
    expect(boss.hp).toBeLessThan(200);
    expect(boss.burnT).toBeGreaterThan(0);
  });

  it("spends overcharge on the next hit", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 31 });
    const player = run.players[0]!;
    player.stats = { ...computeStats({}), overcharge: 1 };
    player.charge = 5;
    expect(cheatAction(run, "boss")).toBe(true);
    const boss = run.zombies.find((zombie) => zombie.type === "boss");
    if (!boss) return;
    boss.hp = 200;
    boss.maxHp = 200;
    hitZombie(run, boss, 10, 1, 0, 0, player, { canCrit: false });
    expect(boss.hp).toBe(180);
    expect(player.charge).toBe(0);
  });

  it("echoes a hit through doppelganger", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 32 });
    const player = run.players[0]!;
    player.stats = { ...computeStats({}), clone: 1 };
    expect(cheatAction(run, "boss")).toBe(true);
    const boss = run.zombies.find((zombie) => zombie.type === "boss");
    if (!boss) return;
    boss.hp = 200;
    boss.maxHp = 200;
    hitZombie(run, boss, 10, 1, 0, 0, player, { canCrit: false });
    expect(boss.hp).toBe(185);
  });

  it("casts an ability twice with echo soul", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 33 });
    const player = run.players[0]!;
    player.abilities = ["fireball"];
    player.stats = { ...computeStats({}), echo: 1 };
    player.input = { ...NO_INPUT, aim: 0 };
    const before = run.shots.length;
    expect(castAbility(run, player, 0)).toBe(true);
    expect(run.shots.length).toBe(before + 2);
  });

  it("fires a fan of shots for a multi-projectile ability", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 36 });
    const player = run.players[0]!;
    player.abilities = ["triple-shot"];
    player.input = { ...NO_INPUT, aim: 0 };
    const before = run.shots.length;
    expect(castAbility(run, player, 0)).toBe(true);
    expect(run.shots.length).toBe(before + 3);
    expect(new Set(run.shots.slice(-3).map((shot) => shot.vy)).size).toBe(3);
  });

  it("freezes zombies through a buff ability", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 37 });
    const player = run.players[0]!;
    player.abilities = ["time-freeze"];
    expect(castAbility(run, player, 0)).toBe(true);
    expect(run.freezeZ).toBeGreaterThanOrEqual(3);
  });

  it("lets the spirit companion strike the nearest zombie", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 34 });
    const player = run.players[0]!;
    player.stats = { ...computeStats({}), companion: 10 };
    player.companionT = 0;
    expect(cheatAction(run, "boss")).toBe(true);
    const boss = run.zombies.find((zombie) => zombie.type === "boss");
    if (!boss) return;
    boss.x = player.x + 40;
    boss.y = player.y;
    boss.hp = 100;
    boss.maxHp = 100;
    run.zombies = [boss];
    run.spawnQueue = [];
    stepRun(run, 1 / 60, NO_INPUT);
    expect(boss.hp).toBeLessThan(100);
  });

  it("applies venom as a damage over time", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 35 });
    const player = run.players[0]!;
    player.stats = { ...computeStats({}), poisonDps: 4 };
    expect(cheatAction(run, "boss")).toBe(true);
    const boss = run.zombies.find((zombie) => zombie.type === "boss");
    if (!boss) return;
    hitZombie(run, boss, 1, 1, 0, 0, player, { canCrit: false });
    expect(boss.poisonT).toBeGreaterThan(0);
    expect(boss.poisonDps).toBeGreaterThan(0);
  });

  it("summons helpers that strike nearby zombies", () => {
    const run = createRun({ level: levelConfig(1), levelNum: 1, seed: 38 });
    const player = run.players[0]!;
    player.abilities = ["spirit-wolves"];
    player.input = { ...NO_INPUT, aim: 0 };
    expect(cheatAction(run, "boss")).toBe(true);
    const boss = run.zombies.find((zombie) => zombie.type === "boss");
    if (!boss) return;
    boss.x = player.x + 40;
    boss.y = player.y;
    boss.hp = 100;
    boss.maxHp = 100;
    run.zombies = [boss];
    run.spawnQueue = [];
    expect(castAbility(run, player, 0)).toBe(true);
    expect(player.summons.length).toBe(1);
    for (let i = 0; i < 40; i += 1) stepRun(run, 1 / 60, NO_INPUT);
    expect(boss.hp).toBeLessThan(100);
  });
});
