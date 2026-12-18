import { describe, expect, it } from "vitest";
import {
  COMBO_NEED,
  EMPTY_INPUT,
  type FoeState,
  GROUND_Y,
  type InputState,
  PLAYER_HP,
  type SimEvent,
  applyBoons,
  applyCheatAction,
  applyDifficulty,
  applyPower,
  beginRun,
  bossKindFor,
  clamp,
  createInitialState,
  damagePlayer,
  decorateLevel,
  expandCampaignLevel,
  generateEndlessLevel,
  generateLevel,
  isLevelSolvable,
  killFoe,
  levelProblems,
  levelSeed,
  mulberry32,
  parseFoeTable,
  rankFor,
  resolvePlayerHit,
  spawnArea,
  stepSim,
} from "./logic";
import { LEGACY_LEVELS } from "./levels";

function level1(): ReturnType<typeof expandCampaignLevel> {
  return expandCampaignLevel(LEGACY_LEVELS[0]!, false);
}

function readyState(): { L: ReturnType<typeof expandCampaignLevel>; S: ReturnType<typeof createInitialState> } {
  const L = level1();
  const S = createInitialState(L, false, ["Tester"]);
  beginRun(S, L, []);
  return { L, S };
}

function testFoe(x: number, hp = 100): FoeState {
  return {
    id: 999,
    type: "punk",
    area: 0,
    x,
    y: GROUND_Y,
    vy: 0,
    vx: 0,
    hp,
    maxHp: hp,
    dmg: 1,
    spd: 0,
    dmgMul: 1,
    dir: -1,
    walk: 0,
    stun: 0,
    state: "idle",
    stateT: 10,
    atkT: 1,
    chargeDir: 0,
    elite: null,
    summons: 0,
    thrown: 0,
  };
}

function run(S: ReturnType<typeof createInitialState>, L: ReturnType<typeof expandCampaignLevel>, steps: number, input = EMPTY_INPUT): void {
  for (let i = 0; i < steps; i += 1) {
    stepSim(S, L, [input, EMPTY_INPUT], 1 / 60, []);
  }
}

describe("beat-em-up rules", () => {
  it("uses a deterministic seeded RNG", () => {
    const a = mulberry32(1337);
    const b = mulberry32(1337);
    const values = Array.from({ length: 5 }, () => a());
    expect(values).toEqual(Array.from({ length: 5 }, () => b()));
    expect(levelSeed(5)).toBe(levelSeed(5));
    expect(levelSeed(5)).not.toBe(levelSeed(6));
  });

  it("parses the legacy foe tables", () => {
    expect(parseFoeTable("punk*2 slinger brute")).toEqual(["punk", "punk", "slinger", "brute"]);
    expect(parseFoeTable("boss")).toEqual([]);
    expect(parseFoeTable("dragon*2")).toEqual([]);
    expect(parseFoeTable("punk*99")).toHaveLength(12);
    expect(parseFoeTable("")).toEqual([]);
  });

  it("expands static levels deterministically", () => {
    const first = expandCampaignLevel(LEGACY_LEVELS[0]!, false);
    const second = expandCampaignLevel(LEGACY_LEVELS[0]!, false);
    expect(first).toEqual(second);
    expect(first.world).toBe(first.areas[first.areas.length - 1]?.x1);
    expect(first.areas[first.areas.length - 1]?.foes.some((foe) => foe.type === "boss")).toBe(true);
    expect(first.crates.length).toBeGreaterThanOrEqual(first.areas.length);
    expect(first.apples.length).toBeGreaterThan(0);
  });

  it("generates deterministic endless levels", () => {
    const first = generateEndlessLevel(101, false);
    const second = generateEndlessLevel(101, false);
    expect(first).toEqual(second);
    expect(first.endless).toBe(true);
    expect(first.levelNum).toBe(101);
    expect(first.target.par).toBe(92);
    expect(first.areas.length).toBeGreaterThanOrEqual(4);
  });

  it("builds a run in the ready phase and spawns the first block on start", () => {
    const L = level1();
    const S = createInitialState(L, false, ["Tester"]);
    expect(S.phase).toBe("ready");
    expect(S.foes).toHaveLength(0);
    const ev: SimEvent[] = [];
    beginRun(S, L, ev);
    expect(S.phase).toBe("play");
    expect(S.spawned[0]).toBe(true);
    expect(S.foes.length).toBeGreaterThan(0);
    expect(ev.some((event) => event.type === "first")).toBe(true);
    expect(ev.some((event) => event.type === "area")).toBe(true);
  });

  it("applies the level-100 modifiers", () => {
    const L = expandCampaignLevel(LEGACY_LEVELS[99]!, false);
    const S = createInitialState(L, false, ["Tester"]);
    expect(S.players[0]?.maxHp).toBe(PLAYER_HP + 30);
    expect(S.firstStrike).toBe("foes");
  });

  it("chains attacks and damages a foe in front", () => {
    const { L, S } = readyState();
    const player = S.players[0]!;
    S.foes = [testFoe(player.x + 30)];
    const hp = S.foes[0]!.hp;
    run(S, L, 24, { ...EMPTY_INPUT, a: true });
    expect(S.foes[0]?.hp ?? 0).toBeLessThan(hp);
  });

  it("charges the special after five landed hits", () => {
    const { L, S } = readyState();
    const player = S.players[0]!;
    S.foes = [testFoe(player.x + 30, 500)];
    for (let i = 0; i < 400 && player.combo < COMBO_NEED; i += 1) {
      stepSim(S, L, [{ ...EMPTY_INPUT, a: true }, EMPTY_INPUT], 1 / 60, []);
    }
    expect(player.combo).toBeGreaterThanOrEqual(COMBO_NEED);
  });

  it("opens the gate and scores when a block is cleared", () => {
    const { L, S } = readyState();
    for (const foe of S.foes) foe.hp = 0;
    const ev: SimEvent[] = [];
    stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, ev);
    expect(S.cleared[0]).toBe(true);
    expect(S.score).toBeGreaterThanOrEqual(150);
    expect(ev.some((event) => event.type === "gate")).toBe(true);
  });

  it("spawns the next block when the player walks into it", () => {
    const { L, S } = readyState();
    for (const foe of S.foes) foe.hp = 0;
    stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, []);
    const player = S.players[0]!;
    player.x = (L.areas[1]?.x0 ?? 0) + 60;
    stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, []);
    expect(S.areaIdx).toBe(1);
    expect(S.spawned[1]).toBe(true);
  });

  it("blocks damage in god mode and drops players at zero HP", () => {
    const { S } = readyState();
    const player = S.players[0]!;
    const ev: SimEvent[] = [];
    S.cheats.god = true;
    damagePlayer(S, player, 20, 1, ev);
    expect(player.hp).toBe(player.maxHp);
    expect(ev).toHaveLength(0);

    S.cheats.god = false;
    damagePlayer(S, player, 9999, 1, ev);
    expect(player.down).toBe(true);
    expect(S.phase).toBe("lose");
  });

  it("heals from apples and equips crate weapons", () => {
    const { L, S } = readyState();
    const player = S.players[0]!;
    const apple = S.apples[0];
    expect(apple).toBeDefined();
    player.hp = 40;
    player.x = apple?.x ?? 0;
    stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, []);
    expect(player.hp).toBeGreaterThan(40);

    const crate = S.crates[0];
    expect(crate).toBeDefined();
    player.x = crate?.x ?? 0;
    stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, []);
    expect(player.weapon).not.toBeNull();
  });

  it("applies cheat-card actions to the live run", () => {
    const { L, S } = readyState();
    const ev: SimEvent[] = [];
    const score = S.score;
    applyCheatAction(S, L, "score", ev);
    expect(S.score).toBe(score + 1000);
    applyCheatAction(S, L, "weapon", ev);
    expect(S.players[0]?.weapon?.key).toBe("sword");
    applyCheatAction(S, L, "boss", ev);
    expect(S.areaIdx).toBe(L.areas.length - 1);
    expect(S.spawned[L.areas.length - 1]).toBe(true);
  });

  it("rejects malformed levels", () => {
    const broken = level1();
    const last = broken.areas[broken.areas.length - 1];
    if (last) last.foes = last.foes.filter((foe) => foe.type !== "boss");
    expect(levelProblems(broken).length).toBeGreaterThan(0);
    expect(isLevelSolvable(broken)).toBe(false);
    const valid = level1();
    expect(levelProblems(valid)).toEqual([]);
    expect(isLevelSolvable(valid)).toBe(true);
  });

  it("keeps generated levels structurally fair", () => {
    const level = generateLevel(0xbeef, false);
    level.levelNum = 1;
    level.name = "Generated";
    level.target.par = 120;
    expect(levelProblems(level)).toEqual([]);
    expect(isLevelSolvable(level)).toBe(true);
    for (const area of level.areas) {
      expect(area.foes.length).toBeGreaterThan(0);
      expect(area.foes.every((foe) => foe.x >= area.x0 - 40 && foe.x <= area.x1 + 40)).toBe(true);
    }
  });

  it("clamps helpers like the legacy game", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect(GROUND_Y).toBe(376);
  });

  it(
    "can clear level 1 end-to-end under god mode",
    () => {
      const { L, S } = readyState();
      S.cheats.god = true;
      const player = S.players[0]!;
      const input = (): InputState => {
        const foe = S.foes
          .filter((f) => f.hp > 0)
          .sort((a, b) => Math.abs(a.x - player.x) - Math.abs(b.x - player.x))[0];
        const dx = foe ? foe.x - player.x : 1;
        return { l: dx < -24, r: dx > 24, j: false, a: true, s: false, g: false };
      };
      for (let i = 0; i < 10800 && S.phase === "play"; i += 1) {
        stepSim(S, L, [input(), EMPTY_INPUT], 1 / 60, []);
      }
      expect(S.phase).toBe("win");
      // Legacy marks the boss room cleared only after a non-boss wipe: the
      // Kingpin's death ends the run first. Every earlier block is cleared.
      expect(S.cleared.slice(0, -1).every(Boolean)).toBe(true);
      expect(S.kos).toBeGreaterThan(0);
      expect(S.score).toBeGreaterThan(0);
    },
    120_000,
  );
});

describe("beat-em-up v2 mechanics", () => {
  it("dashes on a guard tap with i-frames and a cooldown", () => {
    const { L, S } = readyState();
    const player = S.players[0]!;
    const before = player.x;
    stepSim(S, L, [{ ...EMPTY_INPUT, g: true }, EMPTY_INPUT], 1 / 60, []);
    expect(player.dashT).toBeGreaterThan(0);
    expect(player.dashCd).toBeGreaterThan(0);
    expect(player.invuln).toBeGreaterThan(0);
    for (let i = 0; i < 5; i += 1) stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, []);
    expect(player.x).toBeGreaterThan(before);
  });

  it("parries in the opening frames and blocks afterwards", () => {
    const parry = readyState();
    const p1 = parry.S.players[0]!;
    const attacker = testFoe(p1.x + 30);
    for (let i = 0; i < 16; i += 1) stepSim(parry.S, parry.L, [{ ...EMPTY_INPUT, g: true }, EMPTY_INPUT], 1 / 60, []);
    const hp1 = p1.hp;
    damagePlayer(parry.S, p1, 20, 1, [], attacker);
    expect(p1.hp).toBe(hp1);
    expect(attacker.stun).toBeGreaterThan(0);

    const block = readyState();
    const p2 = block.S.players[0]!;
    for (let i = 0; i < 40; i += 1) stepSim(block.S, block.L, [{ ...EMPTY_INPUT, g: true }, EMPTY_INPUT], 1 / 60, []);
    const hp2 = p2.hp;
    damagePlayer(block.S, p2, 20, 1, []);
    expect(p2.hp).toBe(hp2 - 4);
  });

  it("grabs a stunned foe and throws them for landing damage", () => {
    const { L, S } = readyState();
    const player = S.players[0]!;
    const foe = testFoe(player.x + 24, 500);
    foe.stun = 1;
    S.foes = [foe];
    stepSim(S, L, [{ ...EMPTY_INPUT, a: true }, EMPTY_INPUT], 1 / 60, []);
    expect(player.grabT).toBeGreaterThan(0);
    for (let i = 0; i < 60; i += 1) stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, []);
    expect(foe.hp).toBeLessThan(500);
  });

  it("ranks combos and scales the rank multiplier", () => {
    expect(rankFor(0)).toMatchObject({ letter: "D", mult: 1 });
    expect(rankFor(5).letter).toBe("C");
    expect(rankFor(10).letter).toBe("B");
    expect(rankFor(20).letter).toBe("A");
    expect(rankFor(35)).toMatchObject({ letter: "S", mult: 3 });
  });

  it("multiplies score by the combo rank", () => {
    const { S } = readyState();
    S.comboMult = 2;
    const foe = testFoe(100, 1);
    const before = S.score;
    killFoe(S, foe, []);
    expect(S.score - before).toBeGreaterThanOrEqual(100);
  });

  it("reduces frontal shield damage but rewards flanking", () => {
    const { S } = readyState();
    const player = S.players[0]!;
    const foe = testFoe(player.x + 30, 200);
    foe.type = "shield";
    foe.dir = -1; // facing the player on the left: frontal
    S.foes = [foe];
    const attack = (): void => {
      player.atk = { id: "jab", t: 0, dur: 0.2, dmg: 20, range: 60, knock: 0, aoe: false, hitDone: false, weapon: null };
      resolvePlayerHit(S, player, []);
    };
    attack();
    const frontal = 200 - foe.hp;
    foe.hp = 200;
    foe.dir = 1; // turns its back
    attack();
    const behind = 200 - foe.hp;
    expect(frontal).toBeLessThan(behind);
  });

  it("spawns elite modifiers deterministically", () => {
    const level = expandCampaignLevel({ ...LEGACY_LEVELS[49]!, id: 50 }, false);
    const first = createInitialState(level, false, ["Tester"]);
    const second = createInitialState(level, false, ["Tester"]);
    spawnArea(first, level, 0, []);
    spawnArea(second, level, 0, []);
    expect(first.foes.map((foe) => foe.elite)).toEqual(second.foes.map((foe) => foe.elite));
  });

  it("assigns boss variants per campaign arc", () => {
    expect(bossKindFor(1, false)).toBe("kingpin");
    expect(bossKindFor(40, false)).toBe("warden");
    expect(bossKindFor(80, false)).toBe("phantom");
    expect(bossKindFor(101, true)).toBe("kingpin");
  });

  it("runs the warden and phantom boss brains without crashing", () => {
    for (const [levelNum, kind] of [
      [40, "warden"],
      [80, "phantom"],
    ] as const) {
      const L = expandCampaignLevel({ ...LEGACY_LEVELS[0]!, id: 1 }, false);
      L.levelNum = levelNum;
      const S = createInitialState(L, false, ["Tester"]);
      S.cheats.god = true;
      beginRun(S, L, []);
      applyCheatAction(S, L, "boss", []);
      const boss = S.foes.find((foe) => foe.type === "boss");
      expect(boss?.bossKind).toBe(kind);
      const ev: SimEvent[] = [];
      for (let i = 0; i < 900 && S.phase === "play"; i += 1) {
        stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, ev);
      }
      expect(S.phase).toBe("play");
    }
  });

  it("keeps every boss variant moving and attacking", () => {
    for (const [kind, expected] of [
      ["kingpin", "charge"],
      ["warden", "throw"],
      ["phantom", "blink"],
    ] as const) {
      const L = expandCampaignLevel({ ...LEGACY_LEVELS[0]!, id: 1 }, false);
      const S = createInitialState(L, false, ["Tester"]);
      beginRun(S, L, []);
      const player = S.players[0]!;
      const boss = testFoe(player.x + 300, 500);
      boss.type = "boss";
      boss.bossKind = kind;
      boss.stateT = 0.4;
      boss.atkT = 0.4;
      S.foes = [boss];
      const ev: SimEvent[] = [];
      const startX = boss.x;
      for (let i = 0; i < 480 && S.phase === "play"; i += 1) {
        stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, ev);
      }
      expect(ev.some((event) => event.type === expected), `${kind} should act`).toBe(true);
      if (kind !== "warden") expect(boss.x).not.toBe(startX);
    }
  });

  it("lands the kingpin basic attack at close range", () => {
    const L = expandCampaignLevel({ ...LEGACY_LEVELS[0]!, id: 1 }, false);
    const S = createInitialState(L, false, ["Tester"]);
    beginRun(S, L, []);
    const player = S.players[0]!;
    const boss = testFoe(player.x + 40, 500);
    boss.type = "boss";
    boss.bossKind = "kingpin";
    boss.stateT = 5;
    boss.atkT = 0.1;
    S.foes = [boss];
    const hp = player.hp;
    for (let i = 0; i < 120 && S.phase === "play"; i += 1) {
      stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, []);
    }
    expect(player.hp).toBeLessThan(hp);
  });

  it("blinks ninjas behind the player", () => {
    const { L, S } = readyState();
    const player = S.players[0]!;
    const ninja = testFoe(player.x + 120);
    ninja.type = "ninja";
    ninja.stateT = 0.2;
    S.foes = [ninja];
    const ev: SimEvent[] = [];
    for (let i = 0; i < 120; i += 1) stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, ev);
    expect(ev.some((event) => event.type === "blink")).toBe(true);
  });

  it("applies power-ups to the player", () => {
    const { S } = readyState();
    const player = S.players[0]!;
    applyPower(S, player, "shield", []);
    expect(player.shieldT).toBeGreaterThan(0);
    const hp = player.hp;
    damagePlayer(S, player, 50, 1, []);
    expect(player.hp).toBe(hp);
    const score = S.score;
    applyPower(S, player, "gem", []);
    expect(S.score).toBeGreaterThan(score);
  });

  it("breaks barrels into a drop or an explosion", () => {
    const { S } = readyState();
    const player = S.players[0]!;
    S.barrels = [{ x: player.x + 20, taken: false }];
    player.atk = { id: "jab", t: 0, dur: 0.2, dmg: 10, range: 60, knock: 0, aoe: false, hitDone: false, weapon: null };
    resolvePlayerHit(S, player, []);
    expect(S.barrels[0]?.taken).toBe(true);
  });

  it("decorates levels without touching the legacy layout", () => {
    const base = level1();
    const decorated = decorateLevel(base);
    expect(decorated.areas).toEqual(base.areas);
    expect(decorated.crates.length).toBe(base.crates.length + 1);
    expect(decorated.crates.some((crate) => crate.secret)).toBe(true);
    expect((decorated.barrels ?? []).length).toBeGreaterThan(0);
    expect(decorateLevel(base)).toEqual(decorated);
  });

  it("scales difficulty on a clone and applies boons", () => {
    const base = level1();
    const hp = base.hpMul;
    const hard = applyDifficulty(base, "hard");
    expect(hard.hpMul).toBeGreaterThan(hp);
    expect(base.hpMul).toBe(hp);
    const S = createInitialState(base, false, ["Tester"]);
    applyBoons(S, ["vitality", "fortune"]);
    expect(S.players[0]?.maxHp).toBe(PLAYER_HP + 20);
    expect(S.scoreMul).toBeCloseTo(1.1);
    expect(S.boons).toContain("vitality");
  });

  it("damages grounded fighters with steam vents", () => {
    const { L, S } = readyState();
    const player = S.players[0]!;
    S.hazards = [{ x: player.x, period: 10, phase: 0 }];
    S.t = 0;
    const hp = player.hp;
    stepSim(S, L, [EMPTY_INPUT, EMPTY_INPUT], 1 / 60, []);
    expect(player.hp).toBeLessThan(hp);
  });
});
