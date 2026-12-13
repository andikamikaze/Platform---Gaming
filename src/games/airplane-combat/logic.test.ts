import { describe, expect, it } from "vitest";
import {
  AIRCRAFT,
  ARENA_W,
  ENEMY,
  type EnemyKey,
  type GameState,
  GROUND,
  type MissionDef,
  NO_INPUT,
  clearLevel,
  createGameState,
  createRandom,
  effDamage,
  expandCampaign,
  homingPoint,
  hurtPlayer,
  isPlanSolvable,
  killFoe,
  levelPlan,
  normalizeInput,
  parseTable,
  planProblems,
  setVehicle,
  spawnAir,
  spawnGround,
  startLevel,
  stepWorld,
} from "./logic";

const TEST_MISSION: MissionDef = {
  name: "Test Sortie",
  theme: 0,
  pace: 1,
  speed: 90,
  hp: 100,
  dmg: 100,
  air: "dart*3",
  ground: "flak",
  boss: "",
};

function started(): GameState {
  const state = createGameState({ seed: 7, craft: "fighter" });
  state.first = 0;
  state.grace = 0;
  startLevel(state, 1, expandCampaign(TEST_MISSION), false);
  return state;
}

function toPlay(state: GameState): void {
  let guard = 0;
  while (state.phase === "takeoff" && guard < 400) {
    stepWorld(state, 1 / 60, [NO_INPUT]);
    guard += 1;
  }
  expect(state.phase).toBe("play");
}

describe("airplane-combat pure rules", () => {
  it("reduces damage with armor but never below 1", () => {
    expect(effDamage(10, 0)).toBe(10);
    expect(effDamage(10, 10)).toBe(5);
    expect(effDamage(1, 100)).toBe(1);
    expect(effDamage(0, 5)).toBe(0);
  });

  it("parses legacy spawn tables", () => {
    expect(parseTable("dart*3 wing")).toEqual(["dart", "dart", "dart", "wing"]);
    expect(parseTable("")).toEqual([]);
    expect(parseTable("dart bogus wing")).toEqual(["dart", "wing"]);
    expect(parseTable("dart*99")).toHaveLength(30);
  });

  it("expands a mission into the legacy plan shape", () => {
    const plan = expandCampaign(TEST_MISSION);
    expect(plan.theme).toBe(0);
    expect(plan.total).toBe(4);
    expect(plan.air).toHaveLength(3);
    expect(plan.ground).toEqual([{ kind: "flak", x: 560 }]);
    expect(plan.boss).toBe(false);
    expect(isPlanSolvable(plan)).toBe(true);
  });

  it("keeps the seeded endless generator deterministic and fair", () => {
    for (let index = 101; index <= 120; index += 1) {
      const first = levelPlan(index, 0x5eed);
      const second = levelPlan(index, 0x5eed);
      expect(first, `level ${index}`).toEqual(second);
      expect(planProblems(first), `level ${index}`).toEqual([]);
      expect(isPlanSolvable(first)).toBe(true);
    }
    expect(levelPlan(105, 0x5eed).bossKind).toBe("ace");
    expect(levelPlan(110, 0x5eed).bossKind).toBe("dread");
  });

  it("produces the same mulberry32 sequence for the same seed", () => {
    const a = createRandom(42);
    const b = createRandom(42);
    const seqA = [a(), a(), a(), a()];
    const seqB = [b(), b(), b(), b()];
    expect(seqA).toEqual(seqB);
    expect(seqA.every((value) => value >= 0 && value < 1)).toBe(true);
    expect(createRandom(1)()).not.toBe(createRandom(2)());
  });

  it("clamps hostile input payloads", () => {
    const input = normalizeInput({ kx: 9, ky: -9, aim: { x: 9999, y: -5 } });
    expect(input.kx).toBe(1);
    expect(input.ky).toBe(-1);
    expect(input.aim).toEqual({ x: 960, y: 0 });
    expect(normalizeInput(null)).toEqual(NO_INPUT);
  });

  it("creates the legacy hangar state with one craft", () => {
    const state = createGameState({ seed: 7, craft: "fighter" });
    expect(state.phase).toBe("select");
    expect(state.players).toHaveLength(1);
    expect(state.players[0]?.veh).toBe("fighter");
    expect(state.players[0]?.hp).toBe(95);
    expect(state.cheats.god).toBe(false);
    expect(createGameState({ seed: 7 }).first).toBe(state.first);
  });

  it("swaps aircraft stats through setVehicle", () => {
    const state = createGameState({ seed: 1 });
    setVehicle(state, 0, "bomber");
    expect(state.players[0]?.maxHp).toBe(165);
    expect(state.players[0]?.veh).toBe("bomber");
  });
});

describe("airplane-combat world simulation", () => {
  it("finishes the takeoff sequence and starts spawning", () => {
    const state = started();
    expect(state.phase).toBe("takeoff");
    expect(state.foes.length).toBe(1);
    toPlay(state);
    expect(state.speed).toBe(90);
    let guard = 0;
    while (state.foes.every((foe) => foe.kind !== "dart") && guard < 600) {
      stepWorld(state, 1 / 60, [NO_INPUT]);
      guard += 1;
    }
    expect(state.foes.some((foe) => foe.kind === "dart")).toBe(true);
  });

  it("fires the fighter gun, then twin guns on the bomber", () => {
    const state = started();
    toPlay(state);
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    player.gunCd = 0;
    stepWorld(state, 1 / 60, [{ ...NO_INPUT, fire: true }]);
    expect(state.shots).toHaveLength(1);
    expect(player.gunCd).toBeGreaterThan(0);

    setVehicle(state, 0, "bomber");
    player.gunCd = 0;
    state.shots = [];
    stepWorld(state, 1 / 60, [{ ...NO_INPUT, fire: true }]);
    expect(state.shots).toHaveLength(2);
  });

  it("spends special ammo and drops bombs", () => {
    const state = started();
    toPlay(state);
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    const ammo = player.ammo;
    player.spCd = 0;
    stepWorld(state, 1 / 60, [{ ...NO_INPUT, special: true }]);
    expect(player.ammo).toBe(ammo - 1);
    expect(state.specials.length).toBeGreaterThan(0);

    player.bombCd = 0;
    const before = state.specials.length;
    stepWorld(state, 1 / 60, [{ ...NO_INPUT, bomb: true }]);
    expect(state.specials.length).toBeGreaterThan(before);
    expect(player.bombCd).toBeGreaterThan(0);
  });

  it("launches three flares", () => {
    const state = started();
    toPlay(state);
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    stepWorld(state, 1 / 60, [{ ...NO_INPUT, flare: true }]);
    expect(player.flares).toBe(2);
    expect(state.flares).toHaveLength(3);
  });

  it("applies armor to player damage and honors god mode", () => {
    const state = createGameState({ seed: 3 });
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    const hp = player.hp;
    hurtPlayer(state, player, 10);
    expect(player.hp).toBe(hp - effDamage(10, 3));

    state.cheats.god = true;
    const guarded = player.hp;
    hurtPlayer(state, player, 50);
    expect(player.hp).toBe(guarded);
  });

  it("scores and combos on a kill", () => {
    const state = createGameState({ seed: 5 });
    const foe = spawnAir(state, "dart");
    if (!foe) throw new Error("missing foe");
    state.combo = 1;
    killFoe(state, foe, 0);
    expect(foe.dead).toBe(true);
    expect(state.kills).toBe(1);
    expect(state.combo).toBe(2);
    expect(state.score).toBe(Math.round(ENEMY.dart.score * 1.2));
  });

  it("clears the mission with a hull bonus when the wave is empty", () => {
    const state = started();
    toPlay(state);
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    player.hp = player.maxHp;
    state.plan = [];
    state.foes = [];
    stepWorld(state, 1 / 60, [NO_INPUT]);
    expect(state.phase).toBe("clear");
    expect(state.bonus).toBe(250 + 60 + 150);
    expect(state.score).toBe(state.bonus);
  });

  it("ends the run when the last craft is destroyed", () => {
    const state = started();
    toPlay(state);
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    player.alive = false;
    stepWorld(state, 1 / 60, [NO_INPUT]);
    expect(state.phase).toBe("over");
  });

  it("collects pickups on contact", () => {
    const state = createGameState({ seed: 9 });
    state.phase = "play";
    state.plan = [{ t: 999, kind: "dart" }];
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    player.hp = 50;
    state.pickups.push({ kind: "hp", x: player.x, y: player.y, vx: 0, vy: 0, t: 0, life: 10, dead: false });
    stepWorld(state, 1 / 60, [NO_INPUT]);
    expect(player.hp).toBe(75);
    expect(state.pickups).toHaveLength(0);
  });

  it("diverts homing to the nearest flare", () => {
    const state = createGameState({ seed: 11 });
    const player = state.players[0];
    if (!player) throw new Error("missing player");
    expect(homingPoint(state, player.x + 40, player.y, player)).toEqual({ x: player.x, y: player.y });
    state.flares.push({ x: 100, y: 100, vx: 0, vy: 0, t: 0, life: 2 });
    expect(homingPoint(state, 120, 100, player)).toEqual({ x: 100, y: 100 });
  });

  it("is deterministic for the same seed and inputs", () => {
    const run = (): GameState => {
      const state = started();
      toPlay(state);
      for (let i = 0; i < 240; i += 1) stepWorld(state, 1 / 60, [NO_INPUT]);
      return state;
    };
    const a = run();
    const b = run();
    expect(a.rs).toBe(b.rs);
    expect(a.score).toBe(b.score);
    expect(a.players[0]?.x).toBe(b.players[0]?.x);
    expect(a.foes.map((foe) => [foe.kind, Math.round(foe.x), Math.round(foe.y)]))
      .toEqual(b.foes.map((foe) => [foe.kind, Math.round(foe.x), Math.round(foe.y)]));
  });

  it("keeps clearLevel idempotent enough for a direct call", () => {
    const state = createGameState({ seed: 13 });
    state.phase = "play";
    clearLevel(state);
    expect(state.phase).toBe("clear");
    expect(state.bonus).toBeGreaterThan(0);
    expect(AIRCRAFT.fighter.bombs).toBe(1);
  });

  it("steps every enemy kind through its AI branches", () => {
    for (const kind of Object.keys(ENEMY) as EnemyKey[]) {
      const state = createGameState({ seed: 21, craft: "gunship" });
      state.phase = "play";
      state.grace = 1e9;
      state.plan = [{ t: 999, kind: "dart" }];
      const player = state.players[0];
      if (!player) throw new Error("missing player");
      player.x = ARENA_W / 2;
      player.y = GROUND - 140;
      if (ENEMY[kind].air) spawnAir(state, kind);
      else spawnGround(state, kind, 520);
      for (let i = 0; i < 240; i += 1) stepWorld(state, 1 / 60, [NO_INPUT]);
      expect(Number.isFinite(state.players[0]?.x ?? Number.NaN), kind).toBe(true);
      expect(state.foes.every((foe) => Number.isFinite(foe.x) && Number.isFinite(foe.y)), kind).toBe(true);
    }
  });
});
