import { describe, expect, it } from "vitest";
import {
  BOSS_ACTIVATE,
  BOSS_SPEC,
  CHARGE,
  G,
  IDLE_INPUT,
  JUMP,
  MAX_LIVES,
  SPECIAL,
  SPELLS,
  SPD,
  SUPER,
  autoRun,
  beginRound,
  botInput,
  canReachPath,
  clamp,
  comboMul,
  createSim,
  genLevel,
  generateCampaignLevel,
  isLevelSolvable,
  levelProblems,
  mulberry32,
  stepSim,
  syncAbilities,
  abilitiesFor,
} from "./logic";
import { LEGACY_LEVELS, levelConfig } from "./levels";

function firstLevel() {
  const level = LEGACY_LEVELS[0];
  if (!level) throw new Error("missing level 1");
  return level;
}

/** Starts a round with every ability unlocked and skips the countdown. */
function playingSim(seed = 1, level = levelConfig(100)) {
  const sim = createSim(level, { seed });
  beginRound(sim);
  for (let i = 0; i < 120; i += 1) stepSim(sim, 1 / 60);
  return sim;
}

/** Walks the player into the arena so the boss wakes up. */
function engageBoss(sim: ReturnType<typeof playingSim>) {
  const me = sim.players[0];
  if (!me) throw new Error("missing player");
  me.x = sim.level.arenaX + BOSS_ACTIVATE + 20;
  me.y = sim.level.bossY;
  me.pi = sim.level.lastPi;
  me.onGround = true;
  stepSim(sim, 1 / 60);
  expect(sim.bossActive).toBe(true);
  return me;
}

describe("stickman-hack-slash helpers", () => {
  it("keeps the seeded RNG deterministic", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let i = 0; i < 20; i += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("clamps and scales combo damage like the legacy game", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
    expect(comboMul(0)).toBe(1);
    expect(comboMul(1)).toBeCloseTo(1.06);
    expect(comboMul(10)).toBeCloseTo(1.6);
    expect(comboMul(99)).toBeCloseTo(1.6);
    expect(comboMul(Number.NaN)).toBe(1);
  });

  it("uses the legacy jump envelope", () => {
    // apex = JUMP^2 / (2G) ~= 152.8px
    const apex = (JUMP * JUMP) / (2 * G);
    expect(canReachPath([{ x: 0, y: 470, w: 100 }, { x: 200, y: 470 - 120, w: 100 }])).toBe(true);
    expect(canReachPath([{ x: 0, y: 470, w: 100 }, { x: 120, y: 470 - (apex + 20), w: 100 }])).toBe(false);
    expect(canReachPath([{ x: 0, y: 470, w: 100 }, { x: 1000, y: 300, w: 100 }])).toBe(false);
  });
});

describe("stickman-hack-slash campaign math", () => {
  it("builds deterministic, reachable geometry with a boss arena at the end", () => {
    for (const index of [1, 2, 50, 100]) {
      const def = levelConfig(index);
      const a = genLevel(def);
      const b = genLevel(def);
      expect(a).toEqual(b);
      expect(a.plats.length).toBeGreaterThan(1);
      expect(canReachPath(a.plats.slice(0, a.lastPi + 1))).toBe(true);
      const last = a.plats[a.lastPi];
      expect(last).toBeDefined();
      if (!last) continue;
      expect(a.arenaX).toBe(last.x);
      expect(a.arenaW).toBe(last.w);
      expect(a.bossX).toBeGreaterThan(a.arenaX);
      expect(a.bossX).toBeLessThan(a.arenaX + a.arenaW);
      expect(a.bossY).toBe(last.y);
      expect(a.cpPi).toBeGreaterThan(0);
      expect(a.cpPi).toBeLessThan(a.plats.length);
    }
  });

  it("varies the arena layout deterministically per level", () => {
    const layouts = new Set<string>();
    for (let index = 1; index <= 20; index += 1) {
      const def = levelConfig(index);
      const a = genLevel(def);
      const b = genLevel(def);
      expect(a.arenaLayout).toBe(b.arenaLayout);
      layouts.add(a.arenaLayout);
      for (const plat of a.plats.slice(a.lastPi + 1)) {
        expect(plat.x).toBeGreaterThanOrEqual(a.arenaX);
        expect(plat.x + plat.w).toBeLessThanOrEqual(a.arenaX + a.arenaW);
        expect(plat.y).toBeLessThan(a.bossY);
      }
    }
    expect(layouts.size).toBeGreaterThan(1);
  });

  it("generates deterministic endless levels", () => {
    for (const index of [101, 102, 137, 500]) {
      const first = generateCampaignLevel(index);
      const second = generateCampaignLevel(index);
      expect(first).toEqual(second);
      expect(first.id).toBe(index);
      expect(first.endless).toBe(true);
      expect(first.name.startsWith("Endless Siege ")).toBe(true);
      expect(levelProblems(first)).toEqual([]);
    }
  });

  it("flags broken level definitions", () => {
    expect(levelProblems(firstLevel())).toEqual([]);
    expect(levelProblems({ ...firstLevel(), target: 99999 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...firstLevel(), hearts: 0 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...firstLevel(), botSpd: 3 }).length).toBeGreaterThan(0);
    expect(levelProblems({ ...firstLevel(), name: "  " }).length).toBeGreaterThan(0);
  });

  it("proves the boss can be beaten headlessly", () => {
    expect(isLevelSolvable(firstLevel())).toBe(true);
    const result = autoRun(firstLevel());
    expect(result.won).toBe(true);
    expect(result.time).toBeLessThan(240);
  });
});

describe("stickman-hack-slash simulation", () => {
  it("starts the run after the countdown with three lives", () => {
    const sim = createSim(firstLevel(), { seed: 1 });
    expect(sim.phase).toBe("menu");
    beginRound(sim);
    expect(sim.phase).toBe("count");
    for (let i = 0; i < 120; i += 1) stepSim(sim, 1 / 60);
    expect(sim.phase).toBe("play");
    expect(sim.players).toHaveLength(1);
    expect(sim.lives).toBe(MAX_LIVES);
    expect(sim.boss.hp).toBe(sim.boss.maxHp);
  });

  it("picks a deterministic boss type per level", () => {
    const a = createSim(firstLevel(), { seed: 1 });
    const b = createSim(firstLevel(), { seed: 2 });
    expect(a.boss.type).toBe(b.boss.type);
    expect(BOSS_SPEC[a.boss.type].name).toBe(a.boss.name);
  });

  it("jumps with the legacy impulse", () => {
    const sim = playingSim();
    const player = sim.players[0];
    expect(player).toBeDefined();
    if (!player) return;
    expect(player.onGround).toBe(true);
    sim.input = { ...IDLE_INPUT, j: true };
    stepSim(sim, 1 / 60);
    expect(player.onGround).toBe(false);
    expect(player.vy).toBeLessThan(0);
  });

  it("slashes a foe, scores and builds combo", () => {
    const sim = playingSim(2);
    const player = sim.players[0];
    const foe = sim.enemies[0];
    expect(player).toBeDefined();
    expect(foe).toBeDefined();
    if (!player || !foe) return;
    foe.x = player.x + 40;
    foe.y = player.y;
    foe.hp = 10;
    sim.input = { ...IDLE_INPUT, a: true };
    stepSim(sim, 1 / 60);
    expect(foe.hp).toBeLessThanOrEqual(0);
    expect(player.kills).toBe(1);
    expect(player.combo).toBeGreaterThan(0);
    expect(sim.score).toBeGreaterThanOrEqual(10);
  });

  it("heals from hearts and punishes pit falls", () => {
    const sim = playingSim(3);
    const player = sim.players[0];
    expect(player).toBeDefined();
    if (!player) return;
    player.hp = 50;
    sim.hearts[0] = { id: 99, x: player.x, y: player.y, taken: false };
    stepSim(sim, 1 / 60);
    expect(player.hp).toBe(75);
    expect(sim.hearts[0]?.taken).toBe(true);

    player.hp = 100;
    player.y = 700;
    player.vy = 100;
    stepSim(sim, 1 / 60);
    expect(player.hp).toBe(75);
    expect(player.y).toBe(470);
  });

  it("wakes the boss in the arena and damages it with swings", () => {
    const sim = playingSim(4);
    const me = engageBoss(sim);
    const boss = sim.boss;
    const before = boss.hp;
    me.x = boss.x - 40;
    me.y = boss.y;
    me.face = 1;
    me.atkCd = 0;
    sim.input = { ...IDLE_INPUT, a: true };
    stepSim(sim, 1 / 60);
    expect(boss.hp).toBeLessThan(before);
    expect(sim.score).toBeGreaterThan(0);
  });

  it("wins when the boss is defeated", () => {
    const sim = playingSim(5);
    const me = engageBoss(sim);
    const boss = sim.boss;
    boss.hp = 1;
    me.x = boss.x - 40;
    me.y = boss.y;
    me.face = 1;
    me.atkCd = 0;
    sim.input = { ...IDLE_INPUT, a: true };
    stepSim(sim, 1 / 60);
    expect(boss.hp).toBe(0);
    expect(sim.phase).toBe("end");
    expect(sim.winner).toBe(0);
    expect(sim.score).toBeGreaterThanOrEqual(200);
  });

  it("enrages the boss at half HP", () => {
    const sim = playingSim(6);
    engageBoss(sim);
    const boss = sim.boss;
    boss.hp = Math.floor(boss.maxHp / 2);
    stepSim(sim, 1 / 60);
    expect(boss.phase).toBe(2);
    expect(boss.action).toBe("stagger");
  });

  it("enters the final phase at a quarter HP and spawns arena hazards", () => {
    const sim = playingSim(27);
    engageBoss(sim);
    const boss = sim.boss;
    boss.hp = Math.floor(boss.maxHp * 0.4);
    stepSim(sim, 1 / 60);
    expect(boss.phase).toBe(2);
    boss.hp = Math.floor(boss.maxHp * 0.2);
    stepSim(sim, 1 / 60);
    expect(boss.phase).toBe(3);
    boss.hazardCd = 0;
    stepSim(sim, 1 / 60);
    expect(sim.hazards.length).toBeGreaterThan(0);
  });

  it("crowns a mini-boss every tenth level", () => {
    const elite = createSim(levelConfig(10), { seed: 1 });
    const normal = createSim(levelConfig(11), { seed: 1 });
    expect(elite.boss.elite).toBe(true);
    expect(elite.boss.name.startsWith("Elite ")).toBe(true);
    expect(normal.boss.elite).toBe(false);
  });

  it("loses after the third death", () => {
    const sim = playingSim(7);
    const me = sim.players[0];
    expect(me).toBeDefined();
    if (!me) return;
    for (let life = 0; life < MAX_LIVES; life += 1) {
      me.invuln = 0;
      me.hp = 1;
      me.y = 700;
      me.vy = 100;
      stepSim(sim, 1 / 60);
      if (sim.phase === "end") break;
      for (let i = 0; i < 90; i += 1) stepSim(sim, 1 / 60);
    }
    expect(sim.phase).toBe("end");
    expect(sim.winner).toBe(1);
    expect(sim.lives).toBe(0);
  });

  it("caps summoned minions at the level's maxFoes", () => {
    const sim = playingSim(8);
    const me = engageBoss(sim);
    me.hp = 100;
    const cap = Math.max(2, Math.min(6, sim.def.maxFoes));
    const initial = sim.enemies.length;
    for (let i = 0; i < 3600; i += 1) {
      me.hp = 100;
      me.invuln = 1;
      stepSim(sim, 1 / 60);
      expect(sim.enemies.length).toBeLessThanOrEqual(Math.max(initial, cap));
    }
  });

  it("steers the auto-pilot toward the boss", () => {
    const sim = playingSim(9);
    const me = engageBoss(sim);
    me.x = sim.boss.x - 120;
    const input = botInput(sim, me);
    expect(input.r || input.l).toBe(true);
  });

  it("stabs upward with the aimed slash", () => {
    const sim = playingSim(16);
    const me = sim.players[0];
    const foe = sim.enemies[0];
    if (!me || !foe) return;
    foe.x = me.x;
    foe.y = me.y - 60;
    foe.hp = 1000;
    me.atkCd = 0;
    sim.input = { ...IDLE_INPUT, a: true, up: true };
    stepSim(sim, 1 / 60);
    expect(foe.hp).toBeLessThan(1000);
    expect(me.upT).toBeGreaterThan(0);
  });

  it("clings to a wall and wall-jumps away", () => {
    const sim = playingSim(17);
    const me = sim.players[0];
    if (!me) return;
    me.x = 370;
    me.y = 500;
    me.onGround = false;
    me.vy = 0;
    sim.input = { ...IDLE_INPUT, l: true };
    stepSim(sim, 1 / 60);
    expect(me.wallDir).toBe(-1);
    sim.input = { ...IDLE_INPUT, l: true, j: true };
    stepSim(sim, 1 / 60);
    expect(me.vy).toBeLessThan(0);
    expect(me.vx).toBeGreaterThan(0);
    expect(me.face).toBe(1);
  });

  it("sprints after running in one direction", () => {
    const sim = playingSim(18);
    const me = sim.players[0];
    if (!me) return;
    me.x = 10;
    me.y = 470;
    me.onGround = true;
    sim.input = { ...IDLE_INPUT, r: true };
    for (let i = 0; i < 40; i += 1) stepSim(sim, 1 / 60);
    expect(me.vx).toBeGreaterThan(SPD);
  });

  it("phases through projectiles while dashing (Shade Cloak)", () => {
    const sim = playingSim(19);
    const me = sim.players[0];
    if (!me) return;
    me.dashT = 0.1;
    sim.shots.push({ id: 999, owner: 1, x: me.x, y: me.y - 30, vx: 0, vy: 0, t: 0, dmg: 10 });
    const hp = me.hp;
    stepSim(sim, 1 / 60);
    expect(me.hp).toBe(hp);
    expect(sim.shots.find((shot) => shot.id === 999)).toBeUndefined();
  });

  it("casts Vengeful Spirit forward", () => {
    const sim = playingSim(20);
    const me = sim.players[0];
    const foe = sim.enemies[0];
    if (!me || !foe) return;
    me.sp = 100;
    me.spT = 0;
    foe.x = me.x + 120;
    foe.y = me.y;
    foe.pi = me.pi;
    foe.hp = 1000;
    sim.input = { ...IDLE_INPUT, s: true, r: true };
    stepSim(sim, 1 / 60);
    expect(me.sp).toBe(100 - SPELLS.spirit.cost);
    expect(sim.shots.some((shot) => shot.owner === 0)).toBe(true);
    for (let i = 0; i < 30; i += 1) {
      sim.input = { ...IDLE_INPUT };
      stepSim(sim, 1 / 60);
    }
    expect(foe.hp).toBeLessThan(1000);
  });

  it("casts Howling Wraiths upward", () => {
    const sim = playingSim(21);
    const me = sim.players[0];
    const foe = sim.enemies[0];
    if (!me || !foe) return;
    me.sp = 100;
    me.spT = 0;
    foe.x = me.x;
    foe.y = me.y - 90;
    foe.pi = me.pi;
    foe.hp = 1000;
    sim.input = { ...IDLE_INPUT, s: true, up: true };
    stepSim(sim, 1 / 60);
    expect(me.sp).toBe(100 - SPELLS.wraiths.cost + SPECIAL.gain);
    expect(foe.hp).toBeLessThan(1000);
  });

  it("casts Desolate Dive and bursts on landing", () => {
    const sim = playingSim(22);
    const me = sim.players[0];
    const foe = sim.enemies[0];
    if (!me || !foe) return;
    me.sp = 100;
    me.spT = 0;
    me.y -= 60;
    me.onGround = false;
    foe.x = me.x + 40;
    foe.y = 470;
    foe.pi = me.pi;
    foe.hp = 1000;
    sim.input = { ...IDLE_INPUT, s: true, dn: true };
    stepSim(sim, 1 / 60);
    expect(me.sp).toBe(100 - SPELLS.dive.cost);
    expect(me.dive).toBe(true);
    for (let i = 0; i < 40; i += 1) {
      sim.input = { ...IDLE_INPUT };
      stepSim(sim, 1 / 60);
    }
    expect(me.dive).toBe(false);
    expect(foe.hp).toBeLessThan(1000);
  });

  it("does not jump while aiming a spell upward", () => {
    const sim = playingSim(23);
    const me = sim.players[0];
    if (!me) return;
    me.sp = 100;
    me.spT = 0;
    sim.input = { ...IDLE_INPUT, s: true, up: true, j: true };
    stepSim(sim, 1 / 60);
    expect(me.onGround).toBe(true);
  });

  it("charges and releases a Nail Art", () => {
    const sim = playingSim(24);
    const me = sim.players[0];
    const foe = sim.enemies[0];
    if (!me || !foe) return;
    foe.pi = me.pi;
    foe.x = me.x + 40;
    foe.y = me.y;
    foe.hp = 1000;
    me.atkCd = 0;
    sim.input = { ...IDLE_INPUT, a: true };
    for (let i = 0; i < 40; i += 1) stepSim(sim, 1 / 60);
    expect(me.chargeT).toBeGreaterThanOrEqual(CHARGE.t);
    foe.x = me.x + 40;
    foe.y = me.y;
    const before = foe.hp;
    sim.input = { ...IDLE_INPUT };
    stepSim(sim, 1 / 60);
    expect(foe.hp).toBeLessThan(before);
    expect(me.chargeT).toBe(0);
  });

  it("grants one air jump before landing", () => {
    const sim = playingSim(10);
    const me = sim.players[0];
    if (!me) return;
    sim.input = { ...IDLE_INPUT, j: true };
    stepSim(sim, 1 / 60);
    expect(me.onGround).toBe(false);
    expect(me.airJumps).toBe(1);
    sim.input = { ...IDLE_INPUT, j: false };
    stepSim(sim, 1 / 60);
    const falling = me.vy;
    sim.input = { ...IDLE_INPUT, j: true };
    stepSim(sim, 1 / 60);
    expect(me.airJumps).toBe(0);
    expect(me.vy).toBeLessThan(falling);
  });

  it("dashes forward with brief invulnerability and a cooldown", () => {
    const sim = playingSim(11);
    const me = sim.players[0];
    if (!me) return;
    sim.input = { ...IDLE_INPUT, d: true };
    stepSim(sim, 1 / 60);
    expect(me.dashT).toBeGreaterThan(0);
    expect(me.invuln).toBeGreaterThan(0);
    expect(me.dashCd).toBeGreaterThan(0);
    const x0 = me.x;
    for (let i = 0; i < 6; i += 1) {
      sim.input = { ...IDLE_INPUT };
      stepSim(sim, 1 / 60);
    }
    expect(me.x).toBeGreaterThan(x0 + 40);
  });

  it("charges SP on hits and spends it on the whirlwind", () => {
    const sim = playingSim(12);
    const me = sim.players[0];
    const foe = sim.enemies[0];
    if (!me || !foe) return;
    foe.x = me.x + 40;
    foe.y = me.y;
    foe.hp = 1000;
    me.atkCd = 0;
    sim.input = { ...IDLE_INPUT, a: true };
    stepSim(sim, 1 / 60);
    expect(me.sp).toBeGreaterThanOrEqual(SPECIAL.gain);
    me.sp = SPECIAL.cost;
    foe.x = me.x + 60;
    foe.y = me.y;
    foe.hp = 1000;
    sim.input = { ...IDLE_INPUT, s: true };
    stepSim(sim, 1 / 60);
    expect(me.sp).toBeLessThan(SPECIAL.cost);
    expect(foe.hp).toBeLessThan(1000);
  });

  it("bounces off a foe with a downward slash (pogo)", () => {
    const sim = playingSim(13);
    const me = sim.players[0];
    const foe = sim.enemies[0];
    if (!me || !foe) return;
    me.x = 200;
    me.y = 400;
    me.vy = 100;
    me.onGround = false;
    me.atkCd = 0;
    foe.x = me.x;
    foe.y = 470;
    foe.hp = 1000;
    sim.input = { ...IDLE_INPUT, a: true, dn: true };
    stepSim(sim, 1 / 60);
    expect(me.vy).toBeLessThan(0);
    expect(foe.hp).toBeLessThan(1000);
  });

  it("trades SP for HP with the focus heal", () => {
    const sim = playingSim(14);
    const me = sim.players[0];
    if (!me) return;
    me.hp = 50;
    me.sp = 60;
    me.onGround = true;
    for (let i = 0; i < 60; i += 1) {
      sim.input = { ...IDLE_INPUT, f: true };
      stepSim(sim, 1 / 60);
    }
    expect(me.hp).toBeGreaterThan(50);
    expect(me.sp).toBeLessThan(60);
  });

  it("restores HP and SP at the checkpoint bench", () => {
    const sim = playingSim(15);
    const me = sim.players[0];
    if (!me) return;
    me.hp = 40;
    me.sp = 10;
    me.cpSet = false;
    me.x = sim.level.cpX;
    me.y = sim.level.cpY;
    stepSim(sim, 1 / 60);
    expect(me.cpSet).toBe(true);
    expect(me.hp).toBe(me.maxHp);
    expect(me.sp).toBe(SPECIAL.max);
  });

  it("applies charm modifiers to the round", () => {
    const base = createSim(firstLevel(), { seed: 1 });
    const buffed = createSim(firstLevel(), { seed: 1, charms: { maxHp: 25, dmgMul: 1.5 } });
    const basePlayer = base.players[0];
    const player = buffed.players[0];
    expect(basePlayer).toBeDefined();
    expect(player).toBeDefined();
    if (!basePlayer || !player) return;
    expect(player.maxHp).toBe(basePlayer.maxHp + 25);
    expect(player.hp).toBe(player.maxHp);
    expect(buffed.charms.dmgMul).toBe(1.5);
  });

  it("applies the crest profile to the round", () => {
    const hunter = createSim(firstLevel(), { seed: 1 });
    const reaper = createSim(firstLevel(), { seed: 1, crest: { cdMul: 1.4, rangeMul: 1.35, dmgMul: 1.45 } });
    expect(hunter.crest.dmgMul).toBe(1);
    expect(reaper.crest.dmgMul).toBe(1.45);
    expect(reaper.crest.cdMul).toBeGreaterThan(hunter.crest.cdMul);
  });

  it("launches a super dash after holding dash in the air", () => {
    const sim = playingSim(25);
    const me = sim.players[0];
    if (!me) return;
    me.y = 300;
    me.onGround = false;
    me.vy = 0;
    me.dashT = 0;
    me.dashCd = 0;
    for (let i = 0; i < 25; i += 1) {
      sim.input = { ...IDLE_INPUT, d: true };
      stepSim(sim, 1 / 60);
    }
    expect(me.superT).toBeGreaterThan(0);
    expect(Math.abs(me.vx)).toBeGreaterThanOrEqual(SUPER.spd - 1);
  });

  it("glides while holding jump after the air jumps are gone", () => {
    const sim = playingSim(26);
    const me = sim.players[0];
    if (!me) return;
    me.y = 300;
    me.onGround = false;
    me.vy = 300;
    me.airJumps = 0;
    sim.input = { ...IDLE_INPUT, j: true };
    stepSim(sim, 1 / 60);
    expect(me.vy).toBeLessThanOrEqual(90);
  });

  it("unlocks abilities as the campaign progresses", () => {
    expect(abilitiesFor(1).dash).toBe(false);
    expect(abilitiesFor(9).dash).toBe(false);
    expect(abilitiesFor(10).dash).toBe(true);
    expect(abilitiesFor(19).doubleJump).toBe(false);
    expect(abilitiesFor(20).doubleJump).toBe(true);
    expect(abilitiesFor(30).wallJump).toBe(true);
    expect(abilitiesFor(40).spirit).toBe(true);
    expect(abilitiesFor(70).whirlwind).toBe(true);
    expect(abilitiesFor(80).nailArt).toBe(true);
    expect(abilitiesFor(100).dive).toBe(true);
    expect(createSim(firstLevel(), { seed: 1 }).abilities.dash).toBe(false);
    expect(createSim(levelConfig(100), { seed: 1 }).abilities.dash).toBe(true);
  });

  it("ignores abilities that are still locked", () => {
    const sim = playingSim(28, firstLevel());
    const me = sim.players[0];
    if (!me) return;
    sim.input = { ...IDLE_INPUT, d: true };
    stepSim(sim, 1 / 60);
    expect(me.dashT).toBe(0);
    me.sp = 100;
    sim.input = { ...IDLE_INPUT, s: true };
    stepSim(sim, 1 / 60);
    expect(me.sp).toBe(100);
  });

  it("unlocks every ability with the unlock-all cheat", () => {
    const direct = createSim(firstLevel(), { seed: 1, cheats: { unlockAll: true } });
    expect(direct.abilities.dash).toBe(true);
    expect(direct.abilities.nailArt).toBe(true);
    const sim = playingSim(29, firstLevel());
    const me = sim.players[0];
    if (!me) return;
    expect(sim.abilities.dash).toBe(false);
    expect(me.airJumps).toBe(0);
    sim.cheats.unlockAll = true;
    syncAbilities(sim);
    expect(sim.abilities.dash).toBe(true);
    expect(me.airJumps).toBe(1);
    sim.cheats.unlockAll = false;
    syncAbilities(sim);
    expect(sim.abilities.dash).toBe(false);
  });
});
