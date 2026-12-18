import { describe, expect, it } from "vitest";
import {
  EMPTY_IN,
  FOCUS_COST,
  FOCUS_GAIN_HIT,
  GROUND,
  HEROES,
  MAX_JUMP_HEIGHT,
  type InputState,
  type SimState,
  type StyleId,
  botInput,
  clampLevel,
  createMatch,
  genArena,
  heroIndex,
  hintLine,
  hit,
  isLevelSolvable,
  levelProblems,
  makeFighter,
  sanitizeIn,
  startMatch,
  stepSim,
} from "./logic";
import { FighterSession } from "./session";
import { levelConfig } from "./levels";

const STEP = 1 / 60;

function newMatch(levelNumber = 1): SimState {
  const level = levelConfig(levelNumber);
  const S = createMatch({
    seed: 123456789,
    heroes: [0, heroIndex(level.enemy.hero)],
    names: ["Kamu", level.enemy.name],
    diff: level.enemy.diff,
    hostSlot: 0,
    vsBot: true,
    levelDef: level,
  });
  startMatch(S);
  S.phase = "fight";
  S.f[0].lock = 0;
  S.f[1].lock = 0;
  return S;
}

describe("stickman-fighter arena", () => {
  it("generates deterministic arenas with reachable platforms", () => {
    const arena = genArena(42);
    expect(arena).toEqual(genArena(42));
    expect(arena.worldW).toBeGreaterThanOrEqual(1500);
    expect(arena.worldW).toBeLessThanOrEqual(2200);
    expect(arena.plats.length).toBeGreaterThanOrEqual(3);
    for (const p of arena.plats) {
      expect(p.y).toBeLessThanOrEqual(GROUND - 52);
      expect(p.y).toBeGreaterThanOrEqual(GROUND - 87);
      expect(p.y).toBeGreaterThanOrEqual(GROUND - MAX_JUMP_HEIGHT);
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w).toBeLessThanOrEqual(arena.worldW);
    }
  });

  it("clamps level numbers and sanitizes input", () => {
    expect(clampLevel(0)).toBe(1);
    expect(clampLevel(-3)).toBe(1);
    expect(clampLevel(2.9)).toBe(2);
    expect(sanitizeIn({ a: true, j: true })).toEqual({ ...EMPTY_IN, a: true, j: true });
  });

  it("builds fighters from hero definitions", () => {
    const f = makeFighter(1, 100, 1, "Frost", 1.2, 1.3, 90);
    expect(f.color).toBe(HEROES[1]?.color);
    expect(f.spMax).toBe(HEROES[1]?.spCd);
    expect(f.maxHp).toBe(90);
    expect(f.spd).toBeGreaterThan(0);
  });
});

describe("stickman-fighter match setup", () => {
  it("applies the level enemy tuning and rules", () => {
    const level = levelConfig(10);
    const S = createMatch({
      seed: 7,
      heroes: [1, 1],
      names: ["Kamu", "CPU"],
      diff: 1,
      hostSlot: 0,
      vsBot: true,
      levelDef: level,
    });
    expect(S.f[1].name).toBe(level.enemy.name);
    expect(S.f[1].maxHp).toBe(level.enemy.hp);
    expect(S.heroes[1]).toBe(heroIndex(level.enemy.hero));
    expect(S.winsNeeded).toBe(level.rules.wins);
    expect(S.roundTime).toBe(level.rules.time);
  });

  it("starts the first round with an intro and the level timer", () => {
    const level = levelConfig(3);
    const S = createMatch({
      seed: 99,
      heroes: [0, 1],
      names: ["Kamu", "CPU"],
      diff: level.enemy.diff,
      hostSlot: 0,
      vsBot: true,
      levelDef: level,
    });
    startMatch(S);
    expect(S.phase).toBe("intro");
    expect(S.round).toBe(1);
    expect(S.timer).toBe(level.rules.time);
    expect(S.banner).toBe("RONDE 1");
  });
});

describe("stickman-fighter combat", () => {
  it("reduces damage by 80% while blocking", () => {
    const S = newMatch(3);
    const defender = S.f[1];
    defender.hp = 100;
    defender.blk = false;
    hit(S, 0, 10, 0, null);
    const open = 100 - defender.hp;
    defender.hp = 100;
    defender.blk = true;
    hit(S, 0, 10, 0, null);
    const blocked = 100 - defender.hp;
    expect(open).toBe(10);
    expect(blocked).toBe(2);
    expect(blocked).toBeLessThan(open);
  });

  it("ends the round on KO using the level's win requirement", () => {
    const S = newMatch(1);
    S.f[1].hp = 1;
    hit(S, 0, 10, 0, null);
    expect(S.phase).toBe("ko");
    expect(S.wins[0]).toBe(1);
    expect(S.matchWinner).toBe(0);

    const T = newMatch(6);
    T.f[1].hp = 1;
    hit(T, 0, 10, 0, null);
    expect(T.wins[0]).toBe(1);
    expect(T.matchWinner).toBe(-1);
  });

  it("moves to the next round after the KO pause", () => {
    const S = newMatch(6);
    S.f[1].hp = 1;
    hit(S, 0, 10, 0, null);
    let guard = 0;
    while (S.round === 1 && guard < 600) {
      stepSim(S, [EMPTY_IN, EMPTY_IN], STEP, null);
      guard += 1;
    }
    expect(S.round).toBe(2);
    expect(S.phase).toBe("intro");
    expect(S.wins[0]).toBe(1);
  });

  it("awards the round to the higher HP ratio when time runs out", () => {
    const S = newMatch(1);
    S.timer = 0.001;
    S.f[0].hp = 50;
    S.f[1].hp = 10;
    stepSim(S, [EMPTY_IN, EMPTY_IN], STEP, null);
    expect(S.phase).toBe("ko");
    expect(S.wins[0]).toBe(1);
  });

  it("chains punch, punch, kick while attack is held", () => {
    const S = newMatch(1);
    S.f[0].x = 400;
    S.f[1].x = 460;
    const attack: InputState = { ...EMPTY_IN, a: true };
    const steps: number[] = [];
    let last = -1;
    for (let i = 0; i < 240 && steps.length < 3; i += 1) {
      stepSim(S, [attack, EMPTY_IN], STEP, null);
      const atk = S.f[0].atk;
      if (atk && atk.step !== last) {
        last = atk.step;
        steps.push(atk.step);
      }
    }
    expect(steps).toEqual([0, 1, 2]);
  });

  it("fires hero specials: fireball, freeze and dash", () => {
    const blaze = newMatch(1);
    blaze.f[0].hero = 0;
    blaze.f[0].sp = 0;
    blaze.f[0].focus = FOCUS_COST;
    blaze.f[0].x = 400;
    blaze.f[1].x = 900;
    stepSim(blaze, [{ ...EMPTY_IN, s: true }, EMPTY_IN], STEP, null);
    const shot = blaze.pr[0];
    expect(shot?.kind).toBe("blaze");
    if (shot) {
      blaze.f[1].x = shot.x + 8;
      const hp = blaze.f[1].hp;
      stepSim(blaze, [EMPTY_IN, EMPTY_IN], STEP, null);
      expect(blaze.f[1].hp).toBeLessThan(hp);
    }

    const frost = newMatch(2);
    frost.f[1].x = 600;
    frost.pr.push({ o: 0, x: 590, y: frost.f[1].y - 46, vx: 100, kind: "frost", dmg: 10, dead: false });
    stepSim(frost, [EMPTY_IN, EMPTY_IN], STEP, null);
    expect(frost.f[1].frz).toBe(1.1);

    const volt = newMatch(3);
    volt.f[0].hero = 2;
    volt.f[0].sp = 0;
    volt.f[0].focus = FOCUS_COST;
    volt.f[0].x = 400;
    volt.f[1].x = 430;
    stepSim(volt, [{ ...EMPTY_IN, s: true }, EMPTY_IN], STEP, null);
    expect(volt.f[0].dash).toBeGreaterThan(0);
    const hp = volt.f[1].hp;
    stepSim(volt, [EMPTY_IN, EMPTY_IN], STEP, null);
    expect(volt.f[1].hp).toBeLessThan(hp);
  });
});

describe("stickman-fighter bot", () => {
  it("is deterministic for identical match states", () => {
    const make = (): SimState => {
      const S = newMatch(20);
      S.f[0].x = 500;
      S.f[1].x = 620;
      return S;
    };
    const A = make();
    const B = make();
    for (let i = 0; i < 120; i += 1) {
      const ia = botInput(A, STEP);
      const ib = botInput(B, STEP);
      expect(ia).toEqual(ib);
      stepSim(A, [EMPTY_IN, ia], STEP, null);
      stepSim(B, [EMPTY_IN, ib], STEP, null);
    }
  });

  it("lets a scripted player win level 1", () => {
    const autoPlayer = (S: SimState): InputState => {
      const me = S.f[0];
      const foe = S.f[1];
      const dist = Math.abs(foe.x - me.x);
      const dir = foe.x >= me.x ? 1 : -1;
      const threat = foe.atk !== null && dist < 110;
      return {
        l: dir < 0 && dist > 44 && !threat,
        r: dir > 0 && dist > 44 && !threat,
        j: false,
        a: dist < 74 && !threat,
        b: threat,
        s: false,
        spare: false,
        finish: false,
      };
    };
    const S = newMatch(1);
    S.f[0].x = 300;
    S.f[1].x = 420;
    let steps = 0;
    while (S.phase !== "matchend" && steps < 60 * 120) {
      if (S.phase === "fight") stepSim(S, [autoPlayer(S), botInput(S, STEP)], STEP, null);
      else stepSim(S, [EMPTY_IN, EMPTY_IN], STEP, null);
      steps += 1;
    }
    expect(S.phase).toBe("matchend");
    expect(S.matchWinner).toBe(0);
  });
});

describe("stickman-fighter levels", () => {
  it("rejects broken level definitions", () => {
    const base = levelConfig(1);
    const broken = {
      ...base,
      id: 0,
      name: "",
      arena: { worldW: 100, plats: [{ x: -1, y: 100, w: 10 }] },
      enemy: { ...base.enemy, hp: 0, spd: 9, mul: 9, diff: 5 },
      rules: { wins: 9, time: 1 },
    };
    expect(levelProblems(broken).length).toBeGreaterThan(0);
    expect(isLevelSolvable(broken)).toBe(false);
  });

  it("accepts the legacy level table", () => {
    for (let index = 1; index <= 100; index += 1) {
      const level = levelConfig(index);
      expect(levelProblems(level), `level ${index}`).toEqual([]);
      expect(isLevelSolvable(level), `level ${index}`).toBe(true);
    }
  });

  it("has a hint for every phase", () => {
    for (const phase of ["menu", "intro", "fight", "ko", "roundend", "matchend"] as const) {
      const S = newMatch(1);
      S.phase = phase;
      expect(hintLine(S).length).toBeGreaterThan(0);
    }
  });
});

describe("stickman-fighter pencak mechanics", () => {
  it("charges stamina per attack and regenerates it", () => {
    const S = newMatch(1);
    S.f[0].x = 400;
    S.f[1].x = 460;
    const before = S.f[0].stam;
    stepSim(S, [{ ...EMPTY_IN, a: true }, EMPTY_IN], STEP, null);
    expect(S.f[0].stam).toBeLessThan(before);
    const spent = S.f[0].stam;
    for (let i = 0; i < 60; i += 1) stepSim(S, [EMPTY_IN, EMPTY_IN], STEP, null);
    expect(S.f[0].stam).toBeGreaterThan(spent);
  });

  it("blocks attacks when stamina is empty", () => {
    const S = newMatch(1);
    S.f[0].x = 400;
    S.f[1].x = 460;
    S.f[0].stam = 0;
    stepSim(S, [{ ...EMPTY_IN, a: true }, EMPTY_IN], STEP, null);
    expect(S.f[0].atk).toBeNull();
  });

  it("builds focus on landed hits and spends it on the special", () => {
    const S = newMatch(1);
    S.f[0].hero = 0;
    S.f[0].sp = 0;
    S.f[0].focus = 0;
    hit(S, 0, 8, 0, null);
    expect(S.f[0].focus).toBe(FOCUS_GAIN_HIT);
    S.f[0].focus = FOCUS_COST;
    S.f[1].x = S.f[0].x + 400;
    stepSim(S, [{ ...EMPTY_IN, s: true }, EMPTY_IN], STEP, null);
    expect(S.f[0].focus).toBe(0);
    expect(S.pr.length).toBe(1);
  });

  const styled = (style: StyleId): SimState =>
    createMatch({
      seed: 42,
      heroes: [0, 0],
      names: ["Kamu", "CPU"],
      diff: 0,
      hostSlot: 0,
      vsBot: true,
      style,
    });

  it("applies aliran stats: gesit moves faster, kuat hits harder", () => {
    expect(styled("gesit").f[0].spd).toBeGreaterThan(styled("kuat").f[0].spd);
    const punchDamage = (style: StyleId): number => {
      const S = styled(style);
      startMatch(S);
      S.phase = "fight";
      S.f[0].x = 400;
      S.f[1].x = 430;
      S.f[0].lock = 0;
      S.f[1].lock = 0;
      const hp = S.f[1].hp;
      for (let i = 0; i < 40 && S.f[1].hp === hp; i += 1) {
        stepSim(S, [{ ...EMPTY_IN, a: true }, EMPTY_IN], STEP, null);
      }
      return hp - S.f[1].hp;
    };
    expect(punchDamage("kuat")).toBeGreaterThan(punchDamage("tenang"));
  });

  it("sparing raises reputation, finishing lowers it", () => {
    const S = newMatch(1);
    S.f[1].hp = 1;
    hit(S, 0, 10, 0, null);
    expect(S.pendingSpare).toBe(true);
    const before = S.rep;
    stepSim(S, [{ ...EMPTY_IN, spare: true }, EMPTY_IN], STEP, null);
    expect(S.rep).toBe(before + 12);
    expect(S.spareResult).toBe("spare");

    const T = newMatch(1);
    T.f[1].hp = 1;
    hit(T, 0, 10, 0, null);
    const beforeT = T.rep;
    stepSim(T, [{ ...EMPTY_IN, finish: true }, EMPTY_IN], STEP, null);
    expect(T.rep).toBe(beforeT - 10);
    expect(T.spareResult).toBe("finish");
  });

  it("runs the Jalanan gauntlet through minions, boss and the next area", () => {
    const session = new FighterSession();
    session.setMode("jalanan");
    session.start();
    const seen: string[] = [];
    while (seen.length < 5) {
      seen.push(session.jalananLabel);
      const label = session.jalananLabel;
      let guard = 0;
      while (session.state.phase !== "fight" && guard < 600) {
        session.advance(STEP, EMPTY_IN);
        guard += 1;
      }
      session.cheatWinRound();
      guard = 0;
      while (session.jalananLabel === label && guard < 600) {
        session.advance(STEP, EMPTY_IN);
        guard += 1;
      }
      expect(guard).toBeLessThan(600);
    }
    expect(seen).toEqual(["Pasar 1/4", "Pasar 2/4", "Pasar 3/4", "Pasar 4/4", "Terminal 1/4"]);
  });
});
