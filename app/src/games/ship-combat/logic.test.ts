import { describe, expect, it } from "vitest";
import {
  type FoeState,
  type InputState,
  type LegacyWaveRow,
  NO_INPUT,
  SEA_W,
  SHIPS,
  type ShipKey,
  type SoloState,
  WATER,
  type WaveDefinition,
  aimClamp,
  bandDir,
  beginWave,
  buildCampaignWave,
  canHit,
  createSoloState,
  doSpecial,
  effDamage,
  fullPlayer,
  generateWave,
  rng,
  shellStep,
  startBattle,
  stepWorld,
  torpedoStep,
  turretGeom,
} from "./logic";

const STEP = 1 / 60;

function mission(overrides: Partial<LegacyWaveRow> = {}): WaveDefinition {
  return buildCampaignWave(
    { name: "Test Waters", foes: 1, hp: 40, gun: 6, rate: 2.4, aim: 0.5, gap: 28, torp: 0, ...overrides },
    1,
  );
}

function newRun(ship: ShipKey = "frigate", def: WaveDefinition = mission(), seed = 7): SoloState {
  const st = createSoloState("Tester");
  st.players = [fullPlayer(ship, "Tester", 40)];
  beginWave(st, 1, def, rng(seed));
  return st;
}

function battleRun(ship: ShipKey = "frigate", def: WaveDefinition = mission()): SoloState {
  const st = newRun(ship, def);
  startBattle(st);
  return st;
}

function dummyFoe(overrides: Partial<FoeState> = {}): FoeState {
  return {
    id: 900,
    x: SEA_W - 100,
    hp: 500,
    maxHp: 500,
    aim: 0.4,
    cd: 99,
    torpCd: 99,
    wake: 99,
    ...overrides,
  };
}

function run(st: SoloState, steps: number, input: InputState = NO_INPUT, seed = 11): void {
  const r = rng(seed);
  for (let i = 0; i < steps; i += 1) stepWorld(st, input, STEP, r);
}

describe("ship-combat rules", () => {
  it("applies the legacy armor formula", () => {
    expect(effDamage(16, 2)).toBe(13);
    expect(effDamage(10, 0)).toBe(10);
    expect(effDamage(1, 10)).toBe(1);
    expect(effDamage(0, 5)).toBe(0);
  });

  it("lets torpedoes and depth charges hit dived subs only", () => {
    expect(canHit("shell", true)).toBe(false);
    expect(canHit("bomb", true)).toBe(false);
    expect(canHit("torpedo", true)).toBe(true);
    expect(canHit("depth", true)).toBe(true);
    expect(canHit("shell", false)).toBe(true);
  });

  it("keeps raiders inside their engagement band", () => {
    expect(bandDir(100)).toBe(1);
    expect(bandDir(200)).toBe(0);
    expect(bandDir(500)).toBe(-1);
  });

  it("clamps gun elevation to the legacy range", () => {
    expect(aimClamp(-5)).toBe(0.12);
    expect(aimClamp(0.5)).toBe(0.5);
    expect(aimClamp(9)).toBe(1.25);
  });

  it("steps shells with gravity and torpedoes at the waterline", () => {
    const shell = { x: 0, y: 0, vx: 100, vy: -100 };
    shellStep(shell, 0.1);
    expect(shell.x).toBeCloseTo(10);
    expect(shell.vy).toBeCloseTo(-76);
    expect(shell.y).toBeCloseTo(-7.6);

    const torp = { x: 10, y: 0, vx: 100, arm: 0 };
    torpedoStep(torp, 0.5);
    expect(torp.x).toBe(60);
    expect(torp.y).toBe(WATER + 16);
    expect(torp.arm).toBeCloseTo(0.5);
  });

  it("points the turret barrel up and forward", () => {
    const geom = turretGeom(100, Math.PI / 4, false);
    expect(geom.bx).toBeGreaterThan(100);
    expect(geom.by).toBeLessThan(WATER - 18);
    const flipped = turretGeom(100, Math.PI / 4, true);
    expect(flipped.bx).toBeLessThan(100);
  });
});

describe("ship-combat wave data", () => {
  it("generates deterministic, budget-repaired endless waves", () => {
    for (const index of [101, 110, 150, 500]) {
      const seed = (index * 2654435761) >>> 0;
      const first = generateWave(index, seed, "frigate");
      const second = generateWave(index, seed, "frigate");
      expect(first, `level ${index}`).toEqual(second);
      expect(first.solvable, `level ${index}`).toBe(true);
      expect(first.foes.length).toBeGreaterThanOrEqual(1);
      expect(first.foes.length).toBeLessThanOrEqual(5);
      for (const foe of first.foes) {
        expect(foe.hp).toBe(first.hp);
        expect(foe.maxHp).toBe(first.hp);
        expect(foe.x).toBeGreaterThanOrEqual(600);
        expect(foe.x).toBeLessThanOrEqual(SEA_W - 60);
      }
    }
  });

  it("changes the wave when the seed changes", () => {
    expect(generateWave(101, 1, "frigate")).not.toEqual(generateWave(101, 2, "frigate"));
  });

  it("builds a campaign wave from one legacy row", () => {
    const def = mission({ foes: 3, hp: 55, gun: 12, rate: 2, aim: 0.5, gap: 20, torp: 4, boss: true });
    expect(def.foes).toHaveLength(3);
    expect(def.foes[0]?.hp).toBe(55);
    expect(def.foes[0]?.torpCd).toBe(4);
    expect(def.foes[1]?.x).toBeGreaterThan(def.foes[0]?.x ?? 0);
    expect(def.boss).toBe(true);
    expect(def.torp).toBe(4);
    expect(def.name).toBe("Test Waters");
  });

  it("sets sail for SAIL_DUR seconds before the battle starts", () => {
    const st = newRun();
    expect(st.phase).toBe("sailing");
    expect(st.toast?.text).toContain("LEVEL 1");
    const r = rng(3);
    let guard = 0;
    while (st.phase === "sailing" && guard < 300) {
      stepWorld(st, NO_INPUT, STEP, r);
      guard += 1;
    }
    expect(st.phase).toBe("battle");
    expect(guard).toBeGreaterThan(120);
    expect(guard).toBeLessThan(140);
  });

  it("carries hull damage into the next consecutive wave", () => {
    const st = newRun();
    const player = st.players[0];
    if (!player) throw new Error("missing player");
    player.hp = 50;
    beginWave(st, 2, mission(), rng(1));
    expect(st.players[0]?.hp).toBe(50);
    beginWave(st, 9, mission(), rng(1));
    expect(st.players[0]?.hp).toBe(SHIPS.frigate.hp);
  });
});

describe("ship-combat battle simulation", () => {
  it("fires a shell from the frigate turret", () => {
    const st = battleRun();
    const player = st.players[0];
    if (!player) throw new Error("missing player");
    player.cd = 0;
    run(st, 1, { ...NO_INPUT, f: true });
    expect(st.shells).toHaveLength(1);
    expect(st.shells[0]?.who).toBe(0);
    expect(player.cd).toBeGreaterThan(0);
  });

  it("fires torpedoes from the submarine", () => {
    const st = battleRun("submarine");
    const player = st.players[0];
    if (!player) throw new Error("missing player");
    player.cd = 0;
    run(st, 1, { ...NO_INPUT, f: true });
    expect(st.torps).toHaveLength(1);
    expect(st.shells).toHaveLength(0);
  });

  it("applies rapid fire and overcharged cheats", () => {
    const st = battleRun();
    const player = st.players[0];
    if (!player) throw new Error("missing player");
    st.cheats.rapid = true;
    st.cheats.power = true;
    player.cd = 0;
    run(st, 1, { ...NO_INPUT, f: true });
    expect(st.shells[0]?.dmg).toBe(SHIPS.frigate.gun * 3);
    expect(player.cd).toBeCloseTo(SHIPS.frigate.grate * 0.25, 4);
  });

  it("damages the player with an enemy shell", () => {
    const st = battleRun();
    const player = st.players[0];
    if (!player) throw new Error("missing player");
    st.foes = [dummyFoe()];
    st.shells = [{ id: 99, x: player.x, y: WATER - 4, vx: 0, vy: 0, who: "e", dmg: 20 }];
    run(st, 1);
    expect(player.hp).toBeLessThan(player.maxHp);
  });

  it("keeps dived subs safe from shells but not torpedoes", () => {
    const st = battleRun("submarine");
    const player = st.players[0];
    if (!player) throw new Error("missing player");
    player.dived = true;
    player.diveT = 10;
    st.foes = [dummyFoe()];
    st.shells = [{ id: 1, x: player.x, y: WATER + 16, vx: 0, vy: 0, who: "e", dmg: 30 }];
    run(st, 1);
    expect(player.hp).toBe(player.maxHp);

    st.torps = [{ id: 2, x: player.x, y: WATER + 16, vx: 0, arm: 1, who: "e", dmg: 30 }];
    run(st, 1);
    expect(player.hp).toBeLessThan(player.maxHp);
  });

  it("blocks damage in god mode", () => {
    const st = battleRun();
    const player = st.players[0];
    if (!player) throw new Error("missing player");
    st.cheats.god = true;
    st.foes = [dummyFoe()];
    st.shells = [{ id: 1, x: player.x, y: WATER - 4, vx: 0, vy: 0, who: "e", dmg: 99 }];
    run(st, 1);
    expect(player.hp).toBe(player.maxHp);
  });

  it("scores a raider kill and clears the level with a bonus and repair", () => {
    const st = battleRun();
    const player = st.players[0];
    const foe = st.foes[0];
    if (!player || !foe) throw new Error("missing battle pieces");
    player.hp = 40;
    foe.hp = 1;
    foe.cd = 99;
    foe.torpCd = 99;
    foe.wake = 99;
    st.shells = [{ id: 1, x: foe.x, y: WATER - 4, vx: 0, vy: 0, who: 0, dmg: 50 }];
    run(st, 1);
    expect(st.foes).toHaveLength(0);
    expect(st.phase).toBe("cleared");
    expect(st.lastBonus).toBe(125);
    expect(st.score).toBe(20 + st.wave * 3 + 125);
    expect(player.hp).toBe(Math.min(player.maxHp, 40 + Math.round(player.maxHp * 0.2)));
  });

  it("ends the run when the ship sinks", () => {
    const st = battleRun();
    const player = st.players[0];
    if (!player) throw new Error("missing player");
    player.hp = 1;
    st.foes = [dummyFoe()];
    st.shells = [{ id: 1, x: player.x, y: WATER - 4, vx: 0, vy: 0, who: "e", dmg: 999 }];
    run(st, 1);
    expect(st.phase).toBe("over");
    expect(st.reason).toContain("sank");
    expect(st.reason).toContain("Test Waters");
  });

  it("fires every ship special", () => {
    const frigate = battleRun("frigate");
    expect(doSpecial(frigate, 0)).toBe(true);
    expect(frigate.torps).toHaveLength(1);
    expect(doSpecial(frigate, 0)).toBe(false);

    const destroyer = battleRun("destroyer");
    expect(doSpecial(destroyer, 0)).toBe(true);
    expect(destroyer.charges).toHaveLength(2);

    const lsd = battleRun("lsd");
    expect(doSpecial(lsd, 0)).toBe(true);
    expect(lsd.crafts).toHaveLength(1);

    const carrier = battleRun("carrier");
    expect(doSpecial(carrier, 0)).toBe(true);
    expect(carrier.planes).toHaveLength(1);

    const submarine = battleRun("submarine");
    expect(doSpecial(submarine, 0)).toBe(true);
    expect(submarine.players[0]?.dived).toBe(true);
    expect(doSpecial(submarine, 0)).toBe(false);
  });

  it("lets the instant cheat skip the special cooldown", () => {
    const st = battleRun();
    const player = st.players[0];
    if (!player) throw new Error("missing player");
    st.cheats.instant = true;
    expect(doSpecial(st, 0)).toBe(true);
    expect(player.sCd).toBe(0);
  });

  it("drops an air-strike bomb over the target", () => {
    const st = battleRun("carrier");
    expect(doSpecial(st, 0)).toBe(true);
    run(st, 220);
    expect(st.planes.length === 0 || st.planes[0]?.dropped).toBe(true);
  });

  it("keeps the player inside the sea bounds", () => {
    const st = battleRun();
    st.cheats.god = true;
    run(st, 900, { ...NO_INPUT, r: true });
    expect(st.players[0]?.x).toBe(SEA_W - 40);
  });

  it("is deterministic for the same state, inputs and seed", () => {
    const a = battleRun();
    const b = battleRun();
    run(a, 240, { ...NO_INPUT, f: true }, 42);
    run(b, 240, { ...NO_INPUT, f: true }, 42);
    expect(a.players[0]?.hp).toBe(b.players[0]?.hp);
    expect(a.score).toBe(b.score);
    expect(a.shells.map((shell) => shell.x)).toEqual(b.shells.map((shell) => shell.x));
    expect(a.foes.map((foe) => foe.x)).toEqual(b.foes.map((foe) => foe.x));
  });

  it("uses one enemy archetype with per-wave stats", () => {
    const st = battleRun();
    expect(st.waveStats.gun).toBe(6);
    expect(st.waveStats.rate).toBe(2.4);
    expect(st.foes[0]?.aim).toBeCloseTo(0.5, 5);
  });
});
