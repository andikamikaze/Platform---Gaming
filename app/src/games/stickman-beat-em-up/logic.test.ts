import { describe, expect, it } from "vitest";
import {
  COMBO_NEED,
  EMPTY_INPUT,
  type FoeState,
  GROUND_Y,
  type InputState,
  PLAYER_HP,
  type SimEvent,
  applyCheatAction,
  beginRun,
  clamp,
  createInitialState,
  damagePlayer,
  expandCampaignLevel,
  generateEndlessLevel,
  generateLevel,
  isLevelSolvable,
  levelProblems,
  levelSeed,
  mulberry32,
  parseFoeTable,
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
        return { l: dx < -24, r: dx > 24, j: false, a: true, s: false };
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
