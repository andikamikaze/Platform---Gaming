import { describe, expect, it } from "vitest";
import {
  EMPTY_INPUT,
  GROUND,
  SPAWN,
  STEP,
  WEAPONS,
  type InputState,
  type MatchState,
  type ShooterCheats,
  type SimEnv,
  applyCheats,
  arenaForLevel,
  beginRound,
  botThink,
  cheatHeal,
  createMatch,
  diffFor,
  freshCheats,
  generateEndlessLevel,
  genArena,
  hurt,
  isLevelSolvable,
  levelProblems,
  rng,
  sanitizeInput,
  stanceArm,
  stanceCenter,
  stepSim,
} from "./logic";
import { levelConfig } from "./levels";
import { ShooterSession, type ShooterResult } from "./session";

function env(cheats: ShooterCheats = freshCheats()): SimEnv {
  return { vsBot: true, cheats, diff: diffFor(1, null) };
}

function playing(levelNumber = 1): MatchState {
  const state = createMatch({ level: levelConfig(levelNumber), seed: 123456789 });
  beginRound(state, 1);
  state.phase = "play";
  state.initT = 0;
  state.roundT = state.roundTime;
  return state;
}

const IDLE: InputState = EMPTY_INPUT;
const FIRE: InputState = { ...EMPTY_INPUT, f: true };

describe("stickman-shooter rng and arena", () => {
  it("seeds the legacy mulberry32 stream deterministically", () => {
    const a = rng(42);
    const b = rng(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    const value = rng(7)();
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThan(1);
  });

  it("generates deterministic arenas inside the fairness invariants", () => {
    const arena = genArena(42);
    expect(arena).toEqual(genArena(42));
    expect(arena.seed).toBe(42);
    expect(arena.crates.length).toBeGreaterThanOrEqual(1);
    expect(arena.crates.length).toBeLessThanOrEqual(8);
    let previous: { x: number; w: number } | null = null;
    for (const crate of arena.crates) {
      expect([44, 88]).toContain(crate.h);
      expect(crate.w).toBeGreaterThanOrEqual(36);
      expect(crate.w).toBeLessThanOrEqual(110);
      expect(crate.x).toBeGreaterThanOrEqual(400);
      expect(crate.x + crate.w).toBeLessThanOrEqual(1600);
      expect(crate.hp).toBeGreaterThan(0);
      if (previous) expect(crate.x).toBeGreaterThanOrEqual(previous.x + previous.w + 64);
      previous = crate;
    }
  });

  it("buff crates on toughCrates levels", () => {
    const level = levelConfig(20);
    expect(level.mods).toContain("toughCrates");
    const normal = arenaForLevel({ ...level, mods: [] });
    const tough = arenaForLevel(level);
    expect(tough.crates[0]?.max).toBeGreaterThan(normal.crates[0]?.max ?? 0);
  });
});

describe("stickman-shooter levels", () => {
  it("accepts the legacy level table and rejects broken data", () => {
    const first = levelConfig(1);
    expect(levelProblems(first)).toEqual([]);
    expect(isLevelSolvable(first)).toBe(true);
    const crate = first.arena.crates[0];
    expect(crate).toMatchObject({ x: 620, w: 64, h: 44 });

    const broken = { ...first, target: { wins: 0, time: 1 }, playerHp: 10 };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
    expect(isLevelSolvable(broken)).toBe(false);
  });

  it("generates deterministic endless levels with a rising bot", () => {
    for (let index = 101; index <= 130; index += 1) {
      const level = generateEndlessLevel(index);
      expect(level, `level ${index}`).toEqual(generateEndlessLevel(index));
      expect(level.endless).toBe(true);
      expect(levelProblems(level), `level ${index}`).toEqual([]);
      expect(isLevelSolvable(level), `level ${index}`).toBe(true);
    }
    expect(generateEndlessLevel(105).mods).toContain("toughCrates");
    expect(generateEndlessLevel(107).mods).toContain("botFirst");
    expect(generateEndlessLevel(111).mods).toContain("noInitiative");
    expect(generateEndlessLevel(500).enemy.err).toBeLessThanOrEqual(generateEndlessLevel(101).enemy.err);
  });

  it("sharpens the bot every round", () => {
    const base = levelConfig(1).enemy;
    const first = diffFor(1, base);
    const third = diffFor(3, base);
    expect(third.err).toBeLessThan(first.err);
    expect(third.cd).toBeLessThan(first.cd);
    expect(third.react).toBeLessThan(first.react);
  });

  it("sanitizes network input", () => {
    expect(sanitizeInput({ l: true, f: 1 as unknown as boolean, aim: 99 })).toEqual({
      ...EMPTY_INPUT,
      l: true,
      f: true,
      aim: 3.2,
    });
  });
});

describe("stickman-shooter match", () => {
  it("starts from the lobby and sets up a countdown round", () => {
    const state = createMatch({ level: levelConfig(3), seed: 7 });
    expect(state.phase).toBe("lobby");
    expect(state.players[0].hp).toBe(100);
    expect(state.winTarget).toBe(1);
    expect(state.roundTime).toBe(60);
    beginRound(state, 1);
    expect(state.phase).toBe("countdown");
    expect(state.round).toBe(1);
    expect(state.roundT).toBe(60);
    expect(state.ev.some((event) => event.k === "round")).toBe(true);
  });

  it("forces the bot to strike first on botFirst levels", () => {
    const state = createMatch({ level: levelConfig(10), seed: 7 });
    beginRound(state, 1);
    expect(state.first).toBe(1);
  });

  it("transitions from countdown to play", () => {
    const state = createMatch({ level: levelConfig(1), seed: 7 });
    beginRound(state, 1);
    for (let i = 0; i < 200 && state.phase === "countdown"; i += 1) {
      stepSim(state, [IDLE, IDLE], STEP, env());
    }
    expect(state.phase).toBe("play");
    expect(state.initT).toBeGreaterThan(0);
  });

  it("locks the non-first player during the initiative window", () => {
    const state = playing(1);
    state.first = 0;
    state.initT = 0.5;
    const lockedX = state.players[1].x;
    stepSim(state, [IDLE, { ...EMPTY_INPUT, r: true }], STEP, env());
    expect(state.players[1].x).toBe(lockedX);
    const startX = state.players[0].x;
    stepSim(state, [{ ...EMPTY_INPUT, r: true }, IDLE], STEP, env());
    expect(state.players[0].x).toBeGreaterThan(startX);
  });

  it("moves and jumps the player", () => {
    const state = playing(1);
    const startX = state.players[0].x;
    stepSim(state, [{ ...EMPTY_INPUT, r: true }, IDLE], STEP, env());
    expect(state.players[0].x).toBeGreaterThan(startX);
    stepSim(state, [{ ...EMPTY_INPUT, j: true }, IDLE], STEP, env());
    expect(state.players[0].onGround).toBe(false);
    expect(state.players[0].vy).toBeLessThan(0);
  });

  it("fires bullets that damage the opponent", () => {
    const state = playing(1);
    state.players[0].x = 300;
    state.players[1].x = 380;
    state.bot.react = 10;
    stepSim(state, [FIRE, IDLE], STEP, env());
    expect(state.bullets).toHaveLength(1);
    const hp = state.players[1].hp;
    for (let i = 0; i < 30 && state.players[1].hp === hp; i += 1) {
      stepSim(state, [IDLE, IDLE], STEP, env());
    }
    expect(state.players[1].hp).toBeLessThan(hp);
    expect(state.score[0]).toBeGreaterThan(0);
  });

  it("lets crates block bullets until they break", () => {
    const state = playing(1);
    state.arena.crates = [{ x: 400, w: 60, h: 44, hp: 6, max: 6 }];
    state.players[0].x = 300;
    state.players[1].x = 900;
    state.bot.react = 10;
    for (let i = 0; i < 12; i += 1) stepSim(state, [FIRE, IDLE], STEP, env());
    expect(state.arena.crates).toHaveLength(0);
    expect(state.ev.some((event) => event.k === "break")).toBe(true);
    expect(state.players[1].hp).toBe(100);
  });

  it("resolves the round on a K.O. and ends the match at the win target", () => {
    const state = playing(1);
    state.players[0].x = 300;
    state.players[1].x = 360;
    state.players[1].hp = 6;
    state.bot.react = 10;
    for (let i = 0; i < 30 && state.phase === "play"; i += 1) stepSim(state, [FIRE, IDLE], STEP, env());
    expect(state.phase).toBe("roundEnd");
    expect(state.wins[0]).toBe(1);
    for (let i = 0; i < 200 && state.phase !== "matchEnd"; i += 1) stepSim(state, [IDLE, IDLE], STEP, env());
    expect(state.phase).toBe("matchEnd");
    expect(state.matchWinner).toBe(0);
  });

  it("awards the round to the higher HP on timeout and repeats a draw", () => {
    const state = playing(1);
    state.roundT = 0.01;
    state.players[0].hp = 40;
    state.players[1].hp = 10;
    stepSim(state, [IDLE, IDLE], STEP, env());
    expect(state.phase).toBe("roundEnd");
    expect(state.wins[0]).toBe(1);

    const draw = playing(1);
    draw.roundT = 0.01;
    draw.players[0].hp = 50;
    draw.players[1].hp = 50;
    stepSim(draw, [IDLE, IDLE], STEP, env());
    expect(draw.phase).toBe("roundEnd");
    expect(draw.wins).toEqual([0, 0]);
    for (let i = 0; i < 200 && draw.round === 1; i += 1) stepSim(draw, [IDLE, IDLE], STEP, env());
    expect(draw.round).toBe(2);
  });

  it("god mode blocks damage to the human seat", () => {
    const state = playing(1);
    hurt(state, 0, 25, 1, 0, 0, true);
    expect(state.players[0].hp).toBe(100);
    expect(state.ev.some((event) => event.k === "shield")).toBe(true);
    hurt(state, 0, 25, 1, 0, 0, false);
    expect(state.players[0].hp).toBe(75);
  });

  it("heals and auto-aims through cheats", () => {
    const state = playing(1);
    state.players[0].hp = 20;
    cheatHeal(state);
    expect(state.players[0].hp).toBe(100);
    expect(state.ev.some((event) => event.k === "heal")).toBe(true);

    state.players[0].x = 300;
    state.players[1].x = 500;
    const aimed = applyCheats(state, IDLE, env({ ...freshCheats(), aimbot: true, trigger: true }));
    expect(aimed.f).toBe(true);
    expect(aimed.aim).not.toBeNull();
  });

  it("is deterministic for the same level, seed and inputs", () => {
    const make = (): MatchState => {
      const state = playing(20);
      state.players[0].x = 500;
      state.players[1].x = 620;
      return state;
    };
    const a = make();
    const b = make();
    for (let i = 0; i < 120; i += 1) {
      stepSim(a, [IDLE, IDLE], STEP, env());
      stepSim(b, [IDLE, IDLE], STEP, env());
    }
    expect(a.rngState).toBe(b.rngState);
    expect(a.players.map((p) => [p.x, p.y, p.hp])).toEqual(b.players.map((p) => [p.x, p.y, p.hp]));
    expect(a.bullets.map((bullet) => [bullet.x, bullet.y])).toEqual(b.bullets.map((bullet) => [bullet.x, bullet.y]));
  });
});

describe("stickman-shooter stances", () => {
  function duelEnv(): SimEnv {
    return { vsBot: false, cheats: freshCheats(), diff: diffFor(1, null) };
  }

  it("carries crouch and prone flags through sanitized input", () => {
    expect(sanitizeInput({ c: true, p: 1 as unknown as boolean, l: true })).toEqual({
      ...EMPTY_INPUT,
      c: true,
      p: true,
      l: true,
    });
  });

  it("derives the stance on the ground, prone over crouch", () => {
    const crouched = playing(1);
    stepSim(crouched, [{ ...EMPTY_INPUT, c: true }, IDLE], STEP, env());
    expect(crouched.players[0].stance).toBe("crouch");

    const prone = playing(1);
    stepSim(prone, [{ ...EMPTY_INPUT, c: true, p: true }, IDLE], STEP, env());
    expect(prone.players[0].stance).toBe("prone");
  });

  it("slows movement from stand to crouch to prone", () => {
    const dx = (extra: Partial<InputState>): number => {
      const state = playing(1);
      state.arena.crates = [];
      const start = state.players[0].x;
      stepSim(state, [{ ...EMPTY_INPUT, r: true, ...extra }, IDLE], STEP, env());
      return state.players[0].x - start;
    };
    const stand = dx({});
    const crouch = dx({ c: true });
    const prone = dx({ p: true });
    expect(crouch).toBeGreaterThan(0);
    expect(crouch).toBeLessThan(stand);
    expect(prone).toBeGreaterThan(0);
    expect(prone).toBeLessThan(crouch);
  });

  it("lowers the hitbox so head-height bullets miss a crouched or prone foe", () => {
    const shotAt = (extra: Partial<InputState>): number => {
      const state = playing(1);
      state.arena.crates = [];
      state.players[1].x = 500;
      state.bullets = [{ id: 1, x: 500, y: GROUND - 52, vx: 0, vy: 0, o: 0, d: 12 }];
      stepSim(state, [IDLE, { ...EMPTY_INPUT, ...extra }], STEP, duelEnv());
      return state.players[1].hp;
    };
    expect(shotAt({})).toBeLessThan(100);
    expect(shotAt({ c: true })).toBe(100);
    expect(shotAt({ p: true })).toBe(100);
  });

  it("stands back up when jumping", () => {
    const state = playing(1);
    stepSim(state, [{ ...EMPTY_INPUT, j: true, p: true }, IDLE], STEP, env());
    expect(state.players[0].onGround).toBe(false);
    expect(state.players[0].stance).toBe("stand");
  });

  it("aims the bot at a crouched foe's actual body", () => {
    const state = playing(1);
    state.players[0].x = 400;
    state.players[0].stance = "crouch";
    state.players[1].x = 700;
    state.bot.react = 0;
    const input = botThink(state, STEP, diffFor(1, null));
    const expected = Math.atan2(
      state.players[1].y - stanceArm("stand") - (state.players[0].y - stanceCenter("crouch")),
      state.players[0].x - state.players[1].x,
    );
    expect(input.aim).not.toBeNull();
    expect(Math.abs((input.aim ?? 0) - expected)).toBeLessThan(0.3);
  });
});

describe("stickman-shooter weapons and pickups", () => {
  it("starts with a full pistol magazine and spends a round per shot", () => {
    const state = playing(1);
    state.arena.crates = [];
    state.bot.react = 10;
    state.players[0].x = 300;
    state.players[1].x = 900;
    expect(state.players[0].weapon).toBe("pistol");
    expect(state.players[0].ammo).toBe(WEAPONS.pistol.mag);
    stepSim(state, [FIRE, IDLE], STEP, env());
    expect(state.players[0].ammo).toBe(WEAPONS.pistol.mag - 1);
    expect(state.bullets).toHaveLength(1);
  });

  it("auto-reloads an empty magazine", () => {
    const state = playing(1);
    state.arena.crates = [];
    state.bot.react = 10;
    state.players[0].x = 300;
    state.players[1].x = 900;
    const me = state.players[0];
    me.ammo = 1;
    me.cd = 0;
    stepSim(state, [FIRE, IDLE], STEP, env());
    expect(me.ammo).toBe(0);
    expect(me.reloadT).toBeGreaterThan(0);
    for (let i = 0; i < Math.ceil(WEAPONS.pistol.reload / STEP) + 2; i += 1) {
      stepSim(state, [IDLE, IDLE], STEP, env());
    }
    expect(me.ammo).toBe(WEAPONS.pistol.mag);
  });

  it("fires the shotgun as a spread of pellets", () => {
    const state = playing(1);
    state.arena.crates = [];
    state.bot.react = 10;
    state.players[0].x = 300;
    state.players[1].x = 900;
    state.players[0].weapon = "shotgun";
    state.players[0].ammo = WEAPONS.shotgun.mag;
    stepSim(state, [FIRE, IDLE], STEP, env());
    expect(state.bullets).toHaveLength(WEAPONS.shotgun.pellets);
    const angles = state.bullets.map((bullet) => Math.atan2(-bullet.vy, bullet.vx).toFixed(3));
    expect(new Set(angles).size).toBe(WEAPONS.shotgun.pellets);
  });

  it("doubles damage on a headshot", () => {
    const hpAfter = (hitY: number): number => {
      const state = playing(1);
      state.arena.crates = [];
      state.players[1].x = 500;
      state.bot.react = 10;
      state.bullets = [{ id: 1, x: 500, y: hitY, vx: 0, vy: 0, o: 0, d: 10 }];
      stepSim(state, [IDLE, IDLE], STEP, env());
      return state.players[1].hp;
    };
    expect(hpAfter(GROUND - 52)).toBe(80);
    expect(hpAfter(GROUND - 36)).toBe(90);
  });

  it("applies pickups: medkit, weapon swap and shield", () => {
    const med = playing(1);
    med.players[0].hp = 50;
    med.pickups = [{ id: 1, kind: "med", x: med.players[0].x, y: GROUND, life: 10 }];
    stepSim(med, [IDLE, IDLE], STEP, env());
    expect(med.players[0].hp).toBe(75);
    expect(med.pickups).toHaveLength(0);

    const weapon = playing(1);
    weapon.pickups = [{ id: 1, kind: "weapon", weapon: "shotgun", x: weapon.players[0].x, y: GROUND, life: 10 }];
    stepSim(weapon, [IDLE, IDLE], STEP, env());
    expect(weapon.players[0].weapon).toBe("shotgun");
    expect(weapon.players[0].ammo).toBe(WEAPONS.shotgun.mag);

    const shield = playing(1);
    shield.players[0].shieldT = 3;
    hurt(shield, 0, 25, 1, 0, 0, false);
    expect(shield.players[0].hp).toBe(100);
    expect(shield.ev.some((event) => event.k === "shield")).toBe(true);
  });
});

describe("stickman-shooter grenades, dash and bosses", () => {
  it("throws a limited grenade on the press edge", () => {
    const state = playing(1);
    state.players[0].nades = 2;
    const press = { ...EMPTY_INPUT, g: true };
    stepSim(state, [press, IDLE], STEP, env());
    expect(state.grenades).toHaveLength(1);
    expect(state.players[0].nades).toBe(1);
    stepSim(state, [press, IDLE], STEP, env());
    expect(state.grenades).toHaveLength(1);
    expect(state.players[0].nades).toBe(1);
  });

  it("explodes a grenade: crate gone, nearby foe hurt", () => {
    const state = playing(1);
    const foe = state.players[1];
    state.arena.crates = [{ x: foe.x - 20, w: 60, h: 44, hp: 10, max: 10 }];
    state.grenades = [{ id: 1, x: foe.x, y: GROUND - 10, vx: 0, vy: 0, fuse: 0.01, o: 0 }];
    stepSim(state, [IDLE, IDLE], STEP, env());
    expect(state.grenades).toHaveLength(0);
    expect(state.arena.crates).toHaveLength(0);
    expect(foe.hp).toBeLessThan(100);
    expect(state.ev.some((event) => event.k === "boom")).toBe(true);
  });

  it("dashes forward with a cooldown", () => {
    const state = playing(1);
    const me = state.players[0];
    const start = me.x;
    stepSim(state, [{ ...EMPTY_INPUT, d: true }, IDLE], STEP, env());
    expect(me.x - start).toBeGreaterThan(10);
    expect(me.dashCd).toBeGreaterThan(0);
  });

  it("makes every 10th campaign level a boss", () => {
    expect(levelConfig(10).boss).toBe(true);
    expect(levelConfig(10).enemyHp).toBe(180);
    expect(levelConfig(11).boss).toBeUndefined();
    expect(levelProblems(levelConfig(10))).toEqual([]);
    const state = createMatch({ level: levelConfig(10), seed: 7 });
    expect(state.players[1].hp).toBe(180);
    expect(state.enemyHp).toBe(180);
  });

  it("crouches the bot behind low cover while it reloads", () => {
    const state = playing(1);
    state.players[1].x = 600;
    state.arena.crates = [{ x: 570, w: 60, h: 44, hp: 10, max: 10 }];
    state.players[1].reloadT = 0.5;
    state.bot.react = 0;
    const input = botThink(state, STEP, diffFor(1, null));
    expect(input.c).toBe(true);
  });
});

describe("stickman-shooter modifiers", () => {
  it("doubles all damage with doubleDamage", () => {
    const state = playing(1);
    state.mods = ["doubleDamage"];
    hurt(state, 0, 10, 1, 0, 0, false);
    expect(state.players[0].hp).toBe(80);
  });

  it("accepts the new modifiers", () => {
    const level = levelConfig(1);
    expect(levelProblems({ ...level, mods: ["doubleDamage", "fastBot", "noPickups"] })).toEqual([]);
  });

  it("suppresses crate drops with noPickups", () => {
    const breakCrate = (mods: MatchState["mods"], seed: number): MatchState => {
      const state = playing(1);
      state.rngState = seed;
      state.mods = mods;
      state.arena.crates = [{ x: 400, w: 60, h: 44, hp: 4, max: 4 }];
      state.players[0].x = 300;
      state.players[0].cd = 0;
      state.bot.react = 10;
      for (let i = 0; i < 30 && state.arena.crates.length > 0; i += 1) {
        stepSim(state, [FIRE, IDLE], STEP, env());
      }
      return state;
    };
    let seed = 0;
    for (let candidate = 1; candidate < 200 && seed === 0; candidate += 1) {
      if (breakCrate([], candidate).pickups.length > 0) seed = candidate;
    }
    expect(seed).toBeGreaterThan(0);
    expect(breakCrate([], seed).pickups.length).toBeGreaterThan(0);
    expect(breakCrate(["noPickups"], seed).pickups).toHaveLength(0);
  });
});

describe("stickman-shooter session", () => {
  it("runs a cheated round to the match result", () => {
    const results: ShooterResult[] = [];
    const session = new ShooterSession({ onMatchEnd: (result) => results.push(result) });
    expect(session.levelIndex).toBe(1);
    session.start();
    expect(session.state.phase).toBe("countdown");
    for (let i = 0; i < 200 && session.state.phase !== "play"; i += 1) session.advance(STEP, IDLE);
    expect(session.state.phase).toBe("play");
    session.cheatWinRound();
    expect(session.state.phase).toBe("roundEnd");
    for (let i = 0; i < 400 && session.state.phase !== "matchEnd"; i += 1) session.advance(STEP, IDLE);
    expect(session.state.phase).toBe("matchEnd");
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.cheated).toBe(true);
    expect(session.takeEvents().some((event) => event.k === "ko")).toBe(true);
  });

  it("loads endless levels and clamps navigation", () => {
    const session = new ShooterSession();
    session.load(101);
    expect(session.levelIndex).toBe(101);
    expect(session.endless).toBe(true);
    expect(session.level.endless).toBe(true);
    expect(session.goTo(0)).toBe(false);
    expect(session.state.phase).toBe("lobby");
  });

  it("lets a scripted player win level 1", () => {
    const session = new ShooterSession();
    session.start();
    const autoPlayer = (state: MatchState): InputState => {
      const me = state.players[0];
      const foe = state.players[1];
      const dx = foe.x - me.x;
      const dist = Math.abs(dx);
      const dir = dx >= 0 ? 1 : -1;
      return {
        l: dir < 0 && dist > 140,
        r: dir > 0 && dist > 140,
        j: false,
        f: dist < 500,
        c: false,
        p: false,
        g: false,
        d: false,
        aim: null,
      };
    };
    let steps = 0;
    while (!session.over && steps < 60 * 120) {
      session.advance(STEP, autoPlayer(session.state));
      steps += 1;
    }
    expect(session.over).toBe(true);
    expect(session.state.matchWinner).toBe(0);
  });

  it("starts with a full player and a frozen lobby match", () => {
    const session = new ShooterSession();
    expect(session.state.phase).toBe("lobby");
    expect(session.state.players[0].x).toBe(SPAWN[0]);
    expect(session.state.players[0].y).toBe(GROUND);
    expect(session.cheated).toBe(false);
  });

  it("reads only the gamespace.v2 progress namespace", () => {
    const legacy = ["stickmanShooterCampaignV1", JSON.stringify({ schema: 1, unlocked: 90, bestLevel: 89, bestScore: 999 })];
    const current = [
      "gamespace.v2.stickman-shooter",
      JSON.stringify({ schema: 1, unlocked: 12, bestLevel: 11, bestScore: 345 }),
    ];
    withFakeStorage(new Map([legacy as [string, string], current as [string, string]]), () => {
      const session = new ShooterSession();
      expect(session.levelIndex).toBe(12);
      expect(session.bestLevel).toBe(11);
      expect(session.bestScore).toBe(345);
    });
    withFakeStorage(new Map([legacy as [string, string]]), () => {
      const session = new ShooterSession();
      expect(session.levelIndex).toBe(1);
      expect(session.bestLevel).toBe(0);
      expect(session.bestScore).toBe(0);
    });
  });
});

function withFakeStorage(store: Map<string, string>, run: () => void): void {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const fake = {
    getItem: (key: string): string | null => store.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      store.set(key, value);
    },
    removeItem: (key: string): void => {
      store.delete(key);
    },
  };
  Object.defineProperty(globalThis, "localStorage", { value: fake, configurable: true });
  try {
    run();
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
}
