/*
 * Pure Sprout Defense rules: a 9-column lane defense with plants, zombies,
 * scripted waves and a deterministic reference bot.
 *
 * Ported from Gaming/sprout-defense.js (engine section) without changing the
 * simulation: same tick rate, same plant/zombie stats, same shooting, eating,
 * leaping and wave behaviour. No Phaser, no DOM: reused by the scene, the
 * campaign validator and unit tests.
 */
export const COLS = 9;
/** Fixed simulation step in seconds (legacy DT). */
export const DT = 0.05;
/** Seconds the side that moves second stays locked. */
export const LOCK = 5;
export const SHOT_V = 6;
export const SUN_INC = 10;

export type PlantKind = "seed" | "bloom" | "bark" | "frost" | "bomb";
export type ZombieKind = "walker" | "runner" | "tank" | "leaper";
export type UnitKind = PlantKind | ZombieKind;
export type Side = "plants" | "zombies";
export type PlantRole = "shooter" | "producer" | "wall" | "frost" | "bomb";

export interface PlantDef {
  readonly name: string;
  readonly role: PlantRole;
  readonly cost: number;
  readonly hp: number;
  /** Recharge before the same card can be played again. */
  readonly cooldown: number;
  /** Shooting / producing interval. */
  readonly rate?: number;
  readonly dmg?: number;
  readonly gain?: number;
  readonly slow?: number;
  readonly fuse?: number;
  readonly color: string;
  readonly desc: string;
}

export interface ZombieDef {
  readonly name: string;
  readonly cost: number;
  readonly hp: number;
  readonly speed: number;
  readonly dps: number;
  readonly cooldown: number;
  /** Wave-budget threat value used by the generator. */
  readonly threat: number;
  readonly leap?: boolean;
  readonly color: string;
  readonly desc: string;
}

export const PLANTS: Record<PlantKind, PlantDef> = {
  seed: {
    name: "Seedling",
    role: "shooter",
    cost: 100,
    hp: 100,
    cooldown: 4,
    rate: 1.4,
    dmg: 20,
    color: "#4ade80",
    desc: "Shoots zombies in its lane.",
  },
  bloom: {
    name: "Sunbloom",
    role: "producer",
    cost: 50,
    hp: 80,
    cooldown: 4,
    rate: 7,
    gain: 25,
    color: "#facc15",
    desc: "Produces sun.",
  },
  bark: {
    name: "Barkwall",
    role: "wall",
    cost: 50,
    hp: 700,
    cooldown: 12,
    color: "#a16207",
    desc: "Wall that soaks damage.",
  },
  frost: {
    name: "Frostmint",
    role: "frost",
    cost: 125,
    hp: 100,
    cooldown: 5,
    rate: 1.5,
    dmg: 10,
    slow: 3,
    color: "#22d3ee",
    desc: "Shoots ice, slows zombies.",
  },
  bomb: {
    name: "Berry Bomb",
    role: "bomb",
    cost: 150,
    hp: 60,
    cooldown: 20,
    fuse: 0.8,
    dmg: 400,
    color: "#ef4444",
    desc: "Explodes in a 3x3 area.",
  },
};

export const ZOMBIES: Record<ZombieKind, ZombieDef> = {
  walker: {
    name: "Walker",
    cost: 50,
    hp: 100,
    speed: 0.22,
    dps: 25,
    cooldown: 3,
    threat: 1,
    color: "#9ca3af",
    desc: "Standard zombie.",
  },
  runner: {
    name: "Runner",
    cost: 75,
    hp: 70,
    speed: 0.5,
    dps: 25,
    cooldown: 5,
    threat: 1.3,
    color: "#fb923c",
    desc: "Fast but fragile.",
  },
  tank: {
    name: "Buckethead",
    cost: 100,
    hp: 380,
    speed: 0.18,
    dps: 25,
    cooldown: 8,
    threat: 3.5,
    color: "#64748b",
    desc: "Very durable.",
  },
  leaper: {
    name: "Leaper",
    cost: 125,
    hp: 140,
    speed: 0.28,
    dps: 25,
    cooldown: 10,
    threat: 2.2,
    leap: true,
    color: "#a78bfa",
    desc: "Leaps over the first plant.",
  },
};

export const PLANT_KINDS: readonly PlantKind[] = ["seed", "bloom", "bark", "frost", "bomb"];
export const ZOMBIE_KINDS: readonly ZombieKind[] = ["walker", "runner", "tank", "leaper"];

const ROLE_WEIGHT: Record<PlantRole, number> = {
  shooter: 3,
  frost: 2.5,
  wall: 1.2,
  bomb: 1.5,
  producer: 0.3,
};

export interface PlantUnit {
  id: number;
  kind: PlantKind;
  lane: number;
  col: number;
  hp: number;
  cd: number;
  pulse?: number;
}

export interface ZombieUnit {
  id: number;
  kind: ZombieKind;
  lane: number;
  x: number;
  hp: number;
  maxHp: number;
  slow: number;
  leaped: boolean;
  jump?: number;
}

export interface Shot {
  id: number;
  lane: number;
  x: number;
  dmg: number;
  slow: number;
  dead?: boolean;
}

/** Short-lived visual marker for a bomb blast. */
export interface BlastFx {
  lane: number;
  col: number;
  t: number;
}

/** One scripted spawn. `lane: -1` sends the zombie to the weakest lane. */
export interface WaveSpawn {
  t: number;
  kind: ZombieKind;
  lane: number;
}

export interface StateLevelInfo {
  kind: string;
  /** 0-based campaign number (legacy `lv.no`). */
  no: number;
  seed: number;
  name: string;
  endless: boolean;
}

export interface CheatState {
  nocd: boolean;
  freeze: boolean;
  god: boolean;
}

export interface SproutState {
  version: number;
  id: string;
  phase: "play" | "over";
  mode: "pve" | "pvp";
  /** Simulation ticks elapsed. */
  tick: number;
  uid: number;
  lanes: number;
  avail: { plants: PlantKind[]; zombies: ZombieKind[] };
  sides: Side[];
  first: Side;
  res: Record<Side, number>;
  inc: Record<Side, number>;
  ready: Partial<Record<UnitKind, number>>;
  lock: Record<Side, number>;
  plants: PlantUnit[];
  zombies: ZombieUnit[];
  shots: Shot[];
  fx: BlastFx[];
  waves: WaveSpawn[];
  waveIndex: number;
  /** Match time limit in seconds for PvP (0 = none). */
  limit: number;
  winner: Side | null;
  hpMul: number;
  spdMul: number;
  cheat: CheatState;
  level: StateLevelInfo | null;
  seed: number;
}

export interface NewStateOptions {
  mode: "pve" | "pvp";
  lanes: number;
  plants: readonly PlantKind[];
  zombies: readonly ZombieKind[];
  sides: readonly Side[];
  first: Side;
  sunStart: number;
  brainStart?: number;
  sunInc?: number;
  brainInc?: number;
  waves?: readonly WaveSpawn[];
  limit?: number;
  hpMul?: number;
  spdMul?: number;
  cheat?: Partial<CheatState>;
  level?: StateLevelInfo | null;
  seed?: number;
}

/** Mulberry32 - the legacy seeded RNG, byte-for-byte the same output. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Creates the deterministic match state. Never touches Math.random. */
export function newState(options: NewStateOptions): SproutState {
  const seed = (options.seed ?? 1) >>> 0;
  const state: SproutState = {
    version: 1,
    id: `sd-${seed.toString(36)}-${options.mode}-${options.lanes}`,
    phase: "play",
    mode: options.mode,
    tick: 0,
    uid: 1,
    lanes: options.lanes,
    avail: { plants: [...options.plants], zombies: [...options.zombies] },
    sides: [...options.sides],
    first: options.first,
    res: { plants: options.sunStart, zombies: options.brainStart ?? 0 },
    inc: { plants: options.sunInc ?? SUN_INC, zombies: options.brainInc ?? 0 },
    ready: {},
    lock: { plants: 0, zombies: 0 },
    plants: [],
    zombies: [],
    shots: [],
    fx: [],
    waves: options.waves ? options.waves.map((wave) => ({ ...wave })) : [],
    waveIndex: 0,
    limit: options.limit ?? 0,
    winner: null,
    hpMul: options.hpMul ?? 1,
    spdMul: options.spdMul ?? 1,
    cheat: { nocd: false, freeze: false, god: false, ...options.cheat },
    level: options.level ?? null,
    seed,
  };
  const second: Side = options.first === "plants" ? "zombies" : "plants";
  state.lock[second] = LOCK;
  state.res[second] += 25;
  return state;
}

export function spawnZombie(state: SproutState, kind: ZombieKind, lane: number): ZombieUnit {
  const def = ZOMBIES[kind];
  const hp = Math.round(def.hp * state.hpMul);
  const zombie: ZombieUnit = {
    id: state.uid++,
    kind,
    lane,
    x: COLS + 0.3,
    hp,
    maxHp: hp,
    slow: 0,
    leaped: false,
  };
  state.zombies.push(zombie);
  return zombie;
}

/** Lane with the fewest threats / defenses, rotated every tick like legacy. */
export function weakestLane(state: SproutState): number {
  let best = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let lane = 0; lane < state.lanes; lane += 1) {
    const row = (lane + state.tick) % state.lanes;
    let value = state.zombies.filter((zombie) => zombie.lane === row).length * 0.8;
    for (const plant of state.plants) {
      if (plant.lane === row) value += ROLE_WEIGHT[PLANTS[plant.kind].role];
    }
    if (value < bestScore) {
      bestScore = value;
      best = row;
    }
  }
  return best;
}

/** Advances the simulation one fixed tick. Ported 1:1 from the legacy `step`. */
export function step(state: SproutState): void {
  if (state.phase !== "play") return;
  state.tick += 1;
  const t = state.tick * DT;
  state.res.plants += state.inc.plants * DT;
  state.res.zombies += state.inc.zombies * DT;

  while (state.waveIndex < state.waves.length) {
    const wave = state.waves[state.waveIndex];
    if (!wave || wave.t > t) break;
    state.waveIndex += 1;
    spawnZombie(state, wave.kind, wave.lane < 0 ? weakestLane(state) : wave.lane);
  }

  for (const plant of state.plants) {
    const def = PLANTS[plant.kind];
    plant.cd -= DT;
    if (def.role === "shooter" || def.role === "frost") {
      const inLane = state.zombies.some(
        (zombie) => zombie.lane === plant.lane && zombie.x > plant.col + 0.4 && zombie.x < COLS + 0.4,
      );
      if (plant.cd <= 0 && inLane) {
        state.shots.push({
          id: state.uid++,
          lane: plant.lane,
          x: plant.col + 0.8,
          dmg: def.dmg ?? 0,
          slow: def.slow ?? 0,
        });
        plant.cd = def.rate ?? 1;
      }
    } else if (def.role === "producer") {
      if (plant.cd <= 0) {
        state.res.plants += def.gain ?? 0;
        plant.cd = def.rate ?? 1;
        plant.pulse = t;
      }
    } else if (def.role === "bomb" && plant.cd <= 0) {
      for (const zombie of state.zombies) {
        if (Math.abs(zombie.lane - plant.lane) <= 1 && Math.abs(zombie.x - plant.col - 0.5) <= 1.6) {
          zombie.hp -= def.dmg ?? 0;
        }
      }
      state.fx.push({ lane: plant.lane, col: plant.col, t });
      plant.hp = 0;
    }
  }

  for (const shot of state.shots) {
    shot.x += SHOT_V * DT;
    let hit: ZombieUnit | null = null;
    for (const zombie of state.zombies) {
      if (
        zombie.lane === shot.lane &&
        zombie.x >= shot.x - 0.3 &&
        zombie.x - shot.x < 0.45 &&
        (!hit || zombie.x < hit.x)
      ) {
        hit = zombie;
      }
    }
    if (hit) {
      hit.hp -= shot.dmg;
      if (shot.slow) hit.slow = shot.slow;
      shot.dead = true;
    } else if (shot.x > COLS + 1) {
      shot.dead = true;
    }
  }
  state.shots = state.shots.filter((shot) => !shot.dead);

  for (const zombie of state.zombies) {
    const def = ZOMBIES[zombie.kind];
    const slowFactor = zombie.slow > 0 ? 0.5 : 1;
    if (zombie.slow > 0) zombie.slow -= DT;
    const col = Math.floor(zombie.x - 0.35);
    const plant = state.plants.find((entry) => entry.lane === zombie.lane && entry.col === col && entry.hp > 0);
    if (plant && def.leap && !zombie.leaped) {
      zombie.leaped = true;
      zombie.x = col + 0.3;
      zombie.jump = t;
    } else if (plant) {
      if (!state.cheat.god) plant.hp -= def.dps * slowFactor * DT;
    } else if (!state.cheat.freeze) {
      zombie.x -= def.speed * slowFactor * state.spdMul * DT;
    }
    if (zombie.x <= 0) {
      state.phase = "over";
      state.winner = "zombies";
    }
  }
  state.zombies = state.zombies.filter((zombie) => zombie.hp > 0);
  state.plants = state.plants.filter((plant) => plant.hp > 0);
  state.fx = state.fx.filter((fx) => t - fx.t < 0.6);

  if (state.phase === "play") {
    if (state.mode === "pve" && state.waveIndex >= state.waves.length && state.zombies.length === 0) {
      state.phase = "over";
      state.winner = "plants";
    } else if (state.mode === "pvp" && state.limit && t >= state.limit) {
      state.phase = "over";
      state.winner = "plants";
    }
  }
}

export type ActionError = "over" | "locked" | "bad" | "occ" | "noRes" | "onCd";

export interface PlantAction {
  type: "place";
  kind: PlantKind;
  lane: number;
  col: number;
}

export interface ZombieAction {
  type: "spawn";
  kind: ZombieKind;
  lane: number;
}

export type SproutAction = PlantAction | ZombieAction;

/**
 * Validates and executes one action. Returns null on success or the legacy
 * error code ("over", "locked", "bad", "occ", "noRes", "onCd").
 */
export function act(state: SproutState, side: Side, action: SproutAction): ActionError | null {
  if (state.phase !== "play") return "over";
  const t = state.tick * DT;
  if (t < state.lock[side]) return "locked";

  if (action.type === "place") {
    if (side !== "plants") return "bad";
    if (!state.avail.plants.includes(action.kind)) return "bad";
    if (!Number.isInteger(action.lane) || action.lane < 0 || action.lane >= state.lanes) return "bad";
    if (!Number.isInteger(action.col) || action.col < 0 || action.col >= COLS) return "bad";
    if (state.plants.some((plant) => plant.lane === action.lane && plant.col === action.col)) return "occ";
    const def = PLANTS[action.kind];
    if (state.res.plants < def.cost) return "noRes";
    if (!state.cheat.nocd && (state.ready[action.kind] ?? 0) > t) return "onCd";
    state.res.plants -= def.cost;
    state.ready[action.kind] = t + def.cooldown;
    state.plants.push({
      id: state.uid++,
      kind: action.kind,
      lane: action.lane,
      col: action.col,
      hp: def.hp,
      cd: def.role === "bomb" ? (def.fuse ?? 0.8) : def.role === "producer" ? (def.rate ?? 1) * 0.5 : 0.6,
    });
    return null;
  }

  if (side !== "zombies") return "bad";
  if (!state.avail.zombies.includes(action.kind)) return "bad";
  if (!Number.isInteger(action.lane) || action.lane < 0 || action.lane >= state.lanes) return "bad";
  const def = ZOMBIES[action.kind];
  if (state.res.zombies < def.cost) return "noRes";
  if (!state.cheat.nocd && (state.ready[action.kind] ?? 0) > t) return "onCd";
  state.res.zombies -= def.cost;
  state.ready[action.kind] = t + def.cooldown;
  spawnZombie(state, action.kind, action.lane);
  return null;
}

/**
 * Reference plant bot from the legacy game. Also acts as the campaign solver:
 * a level is "solvable" when this bot beats it with the level's own setup.
 */
export function plantBot(state: SproutState): PlantAction | null {
  const t = state.tick * DT;
  if (t < state.lock.plants) return null;
  const available = state.avail.plants;
  const lanes = state.lanes;
  const res = state.res.plants;
  const canPlay = (kind: PlantKind): boolean =>
    available.includes(kind) && res >= PLANTS[kind].cost && (state.cheat.nocd || (state.ready[kind] ?? 0) <= t);
  const occupied = (lane: number, col: number): boolean =>
    state.plants.some((plant) => plant.lane === lane && plant.col === col);
  const place = (kind: PlantKind, lane: number, cols: readonly number[]): PlantAction | null => {
    const col = cols.find((x) => x >= 0 && x < COLS && !occupied(lane, x));
    return col === undefined ? null : { type: "place", kind, lane, col };
  };
  const count = (lane: number, test: (role: PlantRole) => boolean): number =>
    state.plants.filter((plant) => plant.lane === lane && test(PLANTS[plant.kind].role)).length;
  const shooters = (lane: number): number => count(lane, (role) => role === "shooter" || role === "frost");
  const zombiesIn = (lane: number): ZombieUnit[] => state.zombies.filter((zombie) => zombie.lane === lane);
  const progress = state.waves.length
    ? state.waveIndex / state.waves.length
    : Math.min(1, t / 150);
  const lanesByPressure = Array.from({ length: lanes }, (_, lane) => lane).sort(
    (a, b) => zombiesIn(b).length - zombiesIn(a).length,
  );

  let action: PlantAction | null = null;
  for (const lane of lanesByPressure) {
    if (zombiesIn(lane).length && !shooters(lane) && canPlay("seed")) {
      action = place("seed", lane, [2, 1, 3, 0, 4]);
      if (action) return action;
    }
  }

  if (canPlay("bomb")) {
    for (const lane of lanesByPressure) {
      const targets = state.zombies.filter(
        (zombie) => Math.abs(zombie.lane - lane) <= 1 && zombie.x < 7.5 && zombie.x > 1.5,
      );
      const dangerous =
        targets.length >= 4 || targets.some((zombie) => zombie.maxHp >= 300 && zombie.x < 6.5);
      if (dangerous) {
        const center = Math.round(targets.reduce((sum, zombie) => sum + zombie.x, 0) / targets.length - 0.5);
        action = place("bomb", lane, [center, center - 1, center + 1, center - 2, center + 2]);
        if (action) return action;
      }
    }
  }

  const blooms = state.plants.filter((plant) => plant.kind === "bloom").length;
  const bloomTarget = lanes === 1 ? 1 : lanes === 3 ? 3 : 5;
  if (canPlay("bloom") && blooms < bloomTarget) {
    for (let i = 0; i < lanes; i += 1) {
      action = place("bloom", (i + blooms) % lanes, [0, 1]);
      if (action) return action;
    }
  }

  for (const lane of lanesByPressure) {
    const want =
      state.mode === "pve" ? 1 + Math.floor(progress * 3.2) : 1 + Math.floor(zombiesIn(lane).length / 2);
    if (shooters(lane) < want) {
      const hasFrost = state.plants.some((plant) => plant.lane === lane && plant.kind === "frost");
      if (available.includes("frost") && shooters(lane) >= 1 && !hasFrost && canPlay("frost")) {
        action = place("frost", lane, [1, 2, 3, 0, 4]);
        if (action) return action;
      }
      if (canPlay("seed")) {
        action = place("seed", lane, [2, 1, 3, 0, 4, 5]);
        if (action) return action;
      }
    }
  }

  for (const lane of lanesByPressure) {
    const walls = count(lane, (role) => role === "wall");
    if (canPlay("bark") && zombiesIn(lane).some((zombie) => zombie.x < 8) && walls < 1 + (progress > 0.6 ? 1 : 0)) {
      action = place("bark", lane, [5, 6, 4]);
      if (action) return action;
    }
  }
  return null;
}

/**
 * Zombie bot. The legacy version used Math.random; the port takes a seeded
 * RNG so matches and tests stay reproducible.
 */
export function zombieBot(
  state: SproutState,
  random: () => number = mulberry32(state.seed + state.tick),
): ZombieAction | null {
  const t = state.tick * DT;
  if (t < state.lock.zombies) return null;
  const options = state.avail.zombies.filter(
    (kind) => state.res.zombies >= ZOMBIES[kind].cost && (state.ready[kind] ?? 0) <= t,
  );
  if (!options.length || (state.res.zombies < 100 && random() < 0.35)) return null;
  const kind = random() < 0.5 ? options[options.length - 1] : options[Math.floor(random() * options.length)];
  if (!kind) return null;
  const lane = random() < 0.25 ? Math.floor(random() * state.lanes) : weakestLane(state);
  return { type: "spawn", kind, lane };
}

/** Minimal level shape needed to prove a level can be beaten by the bot. */
export interface SolvableLevel {
  lanes: number;
  plants: readonly PlantKind[];
  zombies: readonly ZombieKind[];
  waves: readonly WaveSpawn[];
  sun: number;
  sunInc?: number;
  hpMul?: number;
  spdMul?: number;
  first?: Side;
}

/**
 * Runs the legacy reference bot against a level. A level counts as solvable
 * when the bot wins it with the level's own plants, sun and waves.
 */
export function verifyLevel(level: SolvableLevel): boolean {
  if (!level.waves.length) return false;
  const first = level.first ?? "zombies";
  const at = first === "zombies" ? 3 : 12;
  const state = newState({
    mode: "pve",
    lanes: level.lanes,
    plants: level.plants,
    zombies: level.zombies,
    waves: level.waves.map((wave) => ({ ...wave, t: wave.t + at })),
    sides: ["plants", "zombies"],
    first,
    sunStart: level.sun,
    sunInc: level.sunInc ?? SUN_INC,
    brainStart: 0,
    brainInc: 0,
    hpMul: level.hpMul ?? 1,
    spdMul: level.spdMul ?? 1,
    seed: 1,
  });
  const last = level.waves[level.waves.length - 1];
  const end = (last?.t ?? 0) + 120 + (at - 3);
  const limit = Math.ceil(end / DT);
  for (let i = 0; i < limit && state.phase === "play"; i += 1) {
    if (state.tick % 10 === 0) {
      const action = plantBot(state);
      if (action) act(state, "plants", action);
    }
    step(state);
  }
  return state.winner === "plants";
}

/** Seconds left in a PvP match. */
export function timeLeft(state: SproutState): number {
  return Math.max(0, state.limit - state.tick * DT);
}
