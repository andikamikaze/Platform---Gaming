import { describe, expect, it } from "vitest";
import {
  ARENA_H,
  ARENA_W,
  type InputState,
  type MatchMode,
  type MatchState,
  SHIP_Y,
  START_HP,
  type SpaceLevelData,
  type WaveConfig,
  type WaveLevelData,
  createMatch,
  createRng,
  generateSector,
  hintLine,
  isLevelSolvable,
  isWaveFair,
  levelProblems,
  nextRandom,
  normalizeWave,
  stepMatch,
} from "./logic";

const IDLE: InputState = { left: false, right: false, fire: false, tx: null };
const FIRE: InputState = { left: false, right: false, fire: true, tx: null };
const STEP = 1 / 60;

function wave(overrides: Partial<WaveLevelData> = {}): WaveLevelData {
  return { id: 1, type: "wave", name: "Test Sector", count: 6, interval: 1.35, evSpeed: 60, drift: 10, ...overrides };
}

function boss(overrides: Partial<Extract<SpaceLevelData, { type: "boss" }>> = {}): SpaceLevelData {
  return { id: 2, type: "boss", name: "Test Flagship", hp: 10, speed: 100, bombInt: 1, bombV: 150, ...overrides };
}

function playingMatch(level: SpaceLevelData = wave(), mode: MatchMode = "solo"): MatchState {
  const state = createMatch({ levelIndex: 1, level, mode });
  state.phase = "play";
  state.phaseT = 0;
  return state;
}

function run(state: MatchState, steps: number, input: InputState = IDLE): void {
  for (let i = 0; i < steps; i += 1) stepMatch(state, STEP, [input]);
}

describe("space-shooter rng and levels", () => {
  it("seeds the legacy mulberry32 stream deterministically", () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = [nextRandom(a), nextRandom(a), nextRandom(a)];
    const seqB = [nextRandom(b), nextRandom(b), nextRandom(b)];
    expect(seqA).toEqual(seqB);
    expect(seqA.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(a.state).not.toBe(42);
  });

  it("repairs unfair waves into the legacy fairness guard", () => {
    const repaired = normalizeWave(wave({ interval: 0.1, evSpeed: 900, drift: 500, count: 99 }));
    expect(isWaveFair(repaired)).toBe(true);
    expect(repaired.evSpeed).toBeLessThanOrEqual(140);
    expect(repaired.count).toBeLessThanOrEqual(22);
  });

  it("accepts a fair wave and rejects malformed data", () => {
    expect(levelProblems(wave())).toEqual([]);
    expect(levelProblems({ ...wave(), id: 0, name: " " })).not.toEqual([]);
    expect(levelProblems(boss())).toEqual([]);
    expect(levelProblems(boss({ bombInt: 0.1, bombV: 900 }))).not.toEqual([]);
  });

  it("keeps the generated endless sectors deterministic and solvable", () => {
    for (let index = 101; index <= 130; index += 1) {
      const first = generateSector(index);
      const second = generateSector(index);
      expect(first, `level ${index}`).toEqual(second);
      expect(levelProblems(first), `level ${index}`).toEqual([]);
      expect(isLevelSolvable(first), `level ${index}`).toBe(true);
      expect(first.id).toBe(index);
    }
  });

  it("makes every 10th generated sector a boss", () => {
    expect(generateSector(110).type).toBe("boss");
    expect(generateSector(120).type).toBe("boss");
    expect(generateSector(111).type).toBe("wave");
  });
});

describe("space-shooter match simulation", () => {
  it("starts a solo match with one full-HP ship and the legacy level config", () => {
    const state = createMatch({ levelIndex: 1, level: wave(), mode: "solo" });
    expect(state.phase).toBe("intro");
    expect(state.players).toHaveLength(1);
    expect(state.players[0]?.hp).toBe(START_HP);
    expect(state.players[0]?.controller).toBe("human");
    expect(state.wave).toEqual({ count: 6, interval: 1.35, evSpeed: 60, drift: 10 });
    expect(state.firstMover).toBe(-1);
  });

  it("spawns drones during play and clears the sector when the wave is wiped", () => {
    const state = playingMatch();
    const cfg = state.wave as WaveConfig;
    state.spawned = cfg.count;
    state.enemies = [];
    stepMatch(state, STEP, [IDLE]);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(0);
    expect(state.reason).toContain("Sector clear");
    expect(state.nextLevel).toBe(2);
  });

  it("destroys a drone with a bullet and scores for the shooter", () => {
    const state = playingMatch();
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    state.wave = { count: 1, interval: 1.2, evSpeed: 60, drift: 0 };
    state.spawned = 1;
    state.enemies = [{ id: 900, x: player.x, x0: player.x, y: SHIP_Y - 80, vy: 0, drift: 0, t: 0 }];
    let guard = 0;
    while (state.kills === 0 && guard < 180) {
      stepMatch(state, STEP, [FIRE]);
      guard += 1;
    }
    expect(state.kills).toBe(1);
    expect(player.score).toBe(15);
  });

  it("triple shot fires three bullets", () => {
    const state = playingMatch();
    state.cheats.triple = true;
    stepMatch(state, STEP, [FIRE]);
    expect(state.bullets).toHaveLength(3);
  });

  it("damages a colliding ship for 25 and grants invulnerability", () => {
    const state = playingMatch();
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    state.spawned = 99;
    state.enemies = [{ id: 901, x: player.x, x0: player.x, y: SHIP_Y, vy: 0, drift: 0, t: 0 }];
    stepMatch(state, STEP, [IDLE]);
    expect(player.hp).toBe(START_HP - 25);
    expect(player.invuln).toBeGreaterThan(0);
  });

  it("leaks cost 10 HP when a drone escapes the bottom", () => {
    const state = playingMatch();
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    state.spawned = 99;
    state.enemies = [{ id: 902, x: ARENA_W / 2, x0: ARENA_W / 2, y: ARENA_H - 20, vy: 600, drift: 0, t: 0 }];
    stepMatch(state, STEP, [IDLE]);
    expect(player.hp).toBe(START_HP - 10);
  });

  it("god mode blocks damage to the human ship", () => {
    const state = playingMatch();
    state.cheats.god = true;
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    state.spawned = 99;
    state.enemies = [{ id: 903, x: player.x, x0: player.x, y: SHIP_Y, vy: 0, drift: 0, t: 0 }];
    stepMatch(state, STEP, [IDLE]);
    expect(player.hp).toBe(START_HP);
  });

  it("ends in a loss when the solo ship is destroyed", () => {
    const state = playingMatch();
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    player.alive = false;
    stepMatch(state, STEP, [IDLE]);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(-1);
    expect(state.reason).toContain("destroyed");
  });

  it("awards the duel when the other ship dies", () => {
    const state = playingMatch(wave(), "duel");
    expect(state.players).toHaveLength(2);
    const bot = state.players[1];
    if (!bot) throw new Error("missing bot");
    bot.alive = false;
    stepMatch(state, STEP, [IDLE]);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(0);
    expect(state.reason).toContain("Bot");
  });

  it("kills the flagship with a bullet and scores the boss bounty", () => {
    const state = playingMatch(boss());
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    state.boss = { x: player.x, y: SHIP_Y - 120, dir: 1, hp: 1, hpMax: 10, bombT: 5 };
    state.bullets = [{ id: 999, x: player.x, y: SHIP_Y - 100, vx: 0, owner: 0 }];
    stepMatch(state, STEP, [IDLE]);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(0);
    expect(state.boss).toBeNull();
    expect(player.score).toBe(305);
    expect(state.reason).toContain("Flagship destroyed");
  });

  it("is deterministic for the same level, seed and inputs", () => {
    const a = playingMatch();
    const b = playingMatch();
    run(a, 300);
    run(b, 300);
    expect(a.rng.state).toBe(b.rng.state);
    expect(a.spawned).toBe(b.spawned);
    expect(a.time).toBe(b.time);
    expect(a.enemies.map((enemy) => [enemy.x, enemy.y])).toEqual(b.enemies.map((enemy) => [enemy.x, enemy.y]));
  });

  it("offers a hint for every phase", () => {
    const state = playingMatch();
    expect(hintLine(state).length).toBeGreaterThan(0);
    state.boss = { x: ARENA_W / 2, y: 96, dir: 1, hp: 3, hpMax: 3, bombT: 1 };
    expect(hintLine(state)).toContain("Flagship");
  });
});
