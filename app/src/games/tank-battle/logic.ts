/*
 * Pure Tank Battle rules, arena geometry and bot AI, ported 1:1 from
 * Gaming/tank-battle.js. No Phaser, no DOM: shared by the play session, the
 * Phaser scene, the campaign validator and unit tests.
 *
 * The arena is a 17x13 tile grid. Two tanks trade turns spending AP to move
 * and fire. Bricks absorb two shells, steel stops everything, water blocks
 * tanks but not shells.
 */

export const COLS = 17;
export const ROWS = 13;
export const CELL = 40;
export const BW = COLS * CELL;
export const BH = ROWS * CELL;

export const EMPTY = 0;
export const BRICK2 = 1;
export const BRICK1 = 2;
export const STEEL = 3;
export const WATER = 4;
/** Tile values stored in a level's flat cell array. */
export type Terrain = 0 | 1 | 2 | 3 | 4;

/** 0=up 1=right 2=down 3=left */
export const DIRV: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export const MAX_HP = 4;
export const AP_TURN = 4;
export const COST_MOVE = 1;
export const COST_SHOT = 3;
/** Base positions (west & east). */
export const SPAWNS: readonly (readonly [number, number])[] = [
  [1, 6],
  [15, 6],
];
export const THEMES = ["Brickyard", "Steel Cross", "Riverbed", "Ruins", "Bunker Line"] as const;
export const COLORS = ["Indigo", "Red"] as const;
/** Stalemate safety net. */
export const MAX_TURNS = 240;

export type RandomFn = () => number;

export function idx(c: number, r: number): number {
  return r * COLS + c;
}

export function inGrid(c: number, r: number): boolean {
  return c >= 0 && c < COLS && r >= 0 && r < ROWS;
}

export function other(actor: number): number {
  return actor === 0 ? 1 : 0;
}

/* ------------------------------- levels ---------------------------------- */

/** One campaign level payload: a handcrafted map or an endless seed. */
export interface TankLevel {
  id: number;
  name: string;
  theme: string;
  /** 13 rows of 17 tile characters for handcrafted levels. */
  map?: readonly string[];
  /** Seed for endless levels (101+). */
  seed?: number;
  endless?: boolean;
}

/** A level resolved to a playable arena. */
export interface BuiltLevel {
  id: number;
  name: string;
  theme: string;
  endless: boolean;
  seed: number;
  cells: Terrain[];
}

const TILE: Readonly<Record<string, Terrain>> = {
  ".": EMPTY,
  B: BRICK2,
  b: BRICK1,
  S: STEEL,
  W: WATER,
};

/** Parses map rows, clears both 3x3 spawn areas and carves a corridor when needed. */
export function parseLevelMap(rows: readonly string[]): Terrain[] {
  const cells: Terrain[] = new Array<Terrain>(COLS * ROWS).fill(EMPTY);
  for (let r = 0; r < ROWS && r < rows.length; r += 1) {
    const row = String(rows[r] ?? "");
    for (let c = 0; c < COLS && c < row.length; c += 1) {
      const value = TILE[row[c] ?? ""];
      if (value !== undefined) cells[idx(c, r)] = value;
    }
  }
  clearSpawns(cells);
  if (!connected(cells, SPAWNS[0]!, SPAWNS[1]!)) {
    for (let c = SPAWNS[0]![0]; c <= SPAWNS[1]![0]; c += 1) cells[idx(c, 6)] = EMPTY;
  }
  return cells;
}

function clearSpawns(cells: Terrain[]): void {
  for (const spawn of SPAWNS) {
    const [sc, sr] = spawn;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (inGrid(sc + dc, sr + dr)) cells[idx(sc + dc, sr + dr)] = EMPTY;
      }
    }
  }
}

export function levelSeed(n: number): number {
  return ((Math.floor(Number(n) || 0) * 1103515245 + 12345) >>> 0);
}

/* -------------------------------- random --------------------------------- */

/** Small deterministic RNG (same algorithm as the legacy generator). */
export function rng(seed: number): RandomFn {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------- generator ------------------------------- */

/**
 * Deterministic endless map generator, mirrored left-to-right so both bases
 * are equally covered. Bricks are destructible; steel/water block tanks.
 * A BFS check guarantees the two bases stay connected (bricks passable).
 */
export function genLevel(seed: number): { seed: number; theme: string; cells: Terrain[] } {
  const rand = rng(seed);
  const themeIndex = Math.floor(rand() * THEMES.length);
  const cells: Terrain[] = new Array<Terrain>(COLS * ROWS).fill(EMPTY);
  const put = (c: number, r: number, value: Terrain): void => {
    cells[idx(c, r)] = value;
    cells[idx(COLS - 1 - c, r)] = value;
  };
  const half = Math.ceil(COLS / 2);
  const scatter = (probability: number, value: Terrain): void => {
    for (let r = 1; r < ROWS - 1; r += 1) {
      for (let c = 1; c < half; c += 1) {
        if (cells[idx(c, r)] === EMPTY && rand() < probability) put(c, r, value);
      }
    }
  };

  if (themeIndex === 0) {
    // Brickyard
    scatter(0.24, BRICK2);
    for (let k = 0; k < 2; k += 1) {
      const br = 2 + Math.floor(rand() * (ROWS - 4));
      const bc = 2 + Math.floor(rand() * 4);
      const len = 2 + Math.floor(rand() * 3);
      for (let i = 0; i < len && bc + i < half; i += 1) put(bc + i, br, BRICK2);
    }
  } else if (themeIndex === 1) {
    // Steel Cross
    for (let r = 3; r <= 9; r += 1) if (r !== 6 && rand() < 0.85) put(8, r, STEEL);
    for (let c = 4; c <= 8; c += 1) if (rand() < 0.8) put(c, 6, STEEL);
    scatter(0.16, BRICK2);
  } else if (themeIndex === 2) {
    // Riverbed
    const gaps = new Set([2 + Math.floor(rand() * 4), 7 + Math.floor(rand() * 4)]);
    for (let r = 1; r < ROWS - 1; r += 1) if (!gaps.has(r)) put(8, r, WATER);
    for (let r = 1; r < ROWS - 1; r += 1) if (!gaps.has(r) && rand() < 0.45) put(6, r, WATER);
    scatter(0.14, BRICK2);
  } else if (themeIndex === 3) {
    // Ruins
    for (let r = 1; r < ROWS - 1; r += 1) {
      for (let c = 1; c < half; c += 1) {
        const roll = rand();
        if (roll < 0.18) put(c, r, BRICK2);
        else if (roll < 0.25) put(c, r, STEEL);
        else if (roll < 0.3) put(c, r, WATER);
      }
    }
  } else {
    // Bunker Line
    const g1 = 2 + Math.floor(rand() * 3);
    const g2 = 8 + Math.floor(rand() * 3);
    for (let r = 2; r <= 10; r += 1) if (r !== g1 && r !== g2) put(4, r, STEEL);
    const g3 = 3 + Math.floor(rand() * 7);
    for (let r = 2; r <= 10; r += 1) if (r !== g3) put(6, r, BRICK2);
    scatter(0.1, BRICK2);
  }

  clearSpawns(cells);
  if (!connected(cells, SPAWNS[0]!, SPAWNS[1]!)) {
    for (let c = SPAWNS[0]![0]; c <= SPAWNS[1]![0]; c += 1) cells[idx(c, 6)] = EMPTY;
  }
  return { seed: seed >>> 0, theme: THEMES[themeIndex] ?? THEMES[0], cells };
}

/* ------------------------------- pathing ---------------------------------- */

/** BFS connectivity; bricks count as passable because they can be breached. */
export function connected(
  cells: readonly Terrain[],
  a: readonly [number, number],
  b: readonly [number, number],
): boolean {
  const seen: boolean[] = new Array<boolean>(COLS * ROWS).fill(false);
  const queue: Array<[number, number]> = [[a[0], a[1]]];
  seen[idx(a[0], a[1])] = true;
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head]!;
    const [c, r] = current;
    if (c === b[0] && r === b[1]) return true;
    for (const [dc, dr] of DIRV) {
      const nc = c + dc;
      const nr = r + dr;
      if (!inGrid(nc, nr) || seen[idx(nc, nr)]) continue;
      const value = cells[idx(nc, nr)] ?? EMPTY;
      if (value === STEEL || value === WATER) continue;
      seen[idx(nc, nr)] = true;
      queue.push([nc, nr]);
    }
  }
  return false;
}

/** BFS distance over empty cells; other tanks are passed as blocked indexes. */
export function bfsDist(
  cells: readonly Terrain[],
  sc: number,
  sr: number,
  blocked: readonly number[] = [],
): number[] {
  const dist: number[] = new Array<number>(COLS * ROWS).fill(-1);
  const block = new Set(blocked);
  dist[idx(sc, sr)] = 0;
  const queue: Array<[number, number]> = [[sc, sr]];
  for (let head = 0; head < queue.length; head += 1) {
    const [c, r] = queue[head]!;
    for (const [dc, dr] of DIRV) {
      const nc = c + dc;
      const nr = r + dr;
      if (!inGrid(nc, nr)) continue;
      const i = idx(nc, nr);
      if (dist[i] !== -1 || block.has(i) || cells[i] !== EMPTY) continue;
      dist[i] = (dist[idx(c, r)] ?? 0) + 1;
      queue.push([nc, nr]);
    }
  }
  return dist;
}

/** Shortest step directions from (sc,sr) to (tc,tr), or null when unreachable. */
export function pathDirs(
  cells: readonly Terrain[],
  sc: number,
  sr: number,
  tc: number,
  rc: number,
  blocked: readonly number[] = [],
): number[] | null {
  if (!inGrid(tc, rc) || cells[idx(tc, rc)] !== EMPTY) return null;
  if (sc === tc && sr === rc) return [];
  const block = new Set(blocked);
  if (block.has(idx(tc, rc))) return null;
  const prev: number[] = new Array<number>(COLS * ROWS).fill(-1);
  const prevDir: number[] = new Array<number>(COLS * ROWS).fill(-1);
  prev[idx(sc, sr)] = idx(sc, sr);
  const queue: Array<[number, number]> = [[sc, sr]];
  for (let head = 0; head < queue.length; head += 1) {
    const [c, r] = queue[head]!;
    for (let d = 0; d < 4; d += 1) {
      const delta = DIRV[d]!;
      const nc = c + delta[0];
      const nr = r + delta[1];
      if (!inGrid(nc, nr)) continue;
      const i = idx(nc, nr);
      if (prev[i] !== -1 || block.has(i) || cells[i] !== EMPTY) continue;
      prev[i] = idx(c, r);
      prevDir[i] = d;
      if (nc === tc && nr === rc) {
        const dirs: number[] = [];
        let cur = i;
        while (cur !== idx(sc, sr)) {
          dirs.push(prevDir[cur] ?? 0);
          cur = prev[cur] ?? idx(sc, sr);
        }
        return dirs.reverse();
      }
      queue.push([nc, nr]);
    }
  }
  return null;
}

/* --------------------------------- combat -------------------------------- */

export type HitKind = "none" | "steel" | "brick" | "tank";

export interface RaycastResult {
  hit: HitKind;
  tank: number;
  impact: [number, number];
  steps: number;
}

/** Straight ray. Water is flown over; bricks/steel/tanks stop the shell. */
export function raycast(
  cells: readonly Terrain[],
  tanks: readonly Tank[],
  c: number,
  r: number,
  dir: number,
): RaycastResult {
  const delta = DIRV[dir] ?? DIRV[0]!;
  const [dc, dr] = delta;
  let cc = c + dc;
  let rr = r + dr;
  let steps = 0;
  let lastC = c;
  let lastR = r;
  while (inGrid(cc, rr)) {
    const value = cells[idx(cc, rr)] ?? EMPTY;
    if (value === STEEL) return { hit: "steel", tank: -1, impact: [cc, rr], steps };
    if (value === BRICK2 || value === BRICK1) {
      return { hit: "brick", tank: -1, impact: [cc, rr], steps };
    }
    const ti = tanks.findIndex((tank) => tank.alive && tank.c === cc && tank.r === rr);
    if (ti >= 0) return { hit: "tank", tank: ti, impact: [cc, rr], steps };
    lastC = cc;
    lastR = rr;
    steps += 1;
    cc += dc;
    rr += dr;
  }
  return { hit: "none", tank: -1, impact: [lastC, lastR], steps };
}

/* ------------------------------- game state ------------------------------- */

export interface Tank {
  c: number;
  r: number;
  dir: number;
  hp: number;
  alive: boolean;
}

export type Phase = "intro" | "playing" | "over";

export interface Shot {
  seq: number;
  from: number;
  dir: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  hit: HitKind;
  kill: boolean;
}

export interface TankState {
  v: number;
  seed: number;
  theme: string;
  cells: Terrain[];
  tanks: Tank[];
  /** actor -> base slot (0 west, 1 east). */
  assign: number[];
  first: number;
  turn: number;
  ap: number;
  turnCount: number;
  phase: Phase;
  winner: number | null;
  score: [number, number];
  lastShot: Shot | null;
  level: number;
  levelName: string;
  endless: boolean;
  campaign: boolean;
  log: string[];
}

export type TankAction =
  | { type: "start" }
  | { type: "rematch"; seed?: number }
  | { type: "cheat"; op: "heal" | "clear" | "skip" }
  | { type: "aim"; dir: number }
  | { type: "move"; dirs: number[] }
  | { type: "fire"; dir: number }
  | { type: "end" };

export interface CheatFlags {
  god: boolean;
  ap: boolean;
  onehit: boolean;
  freeze: boolean;
}

export const NO_CHEATS: CheatFlags = { god: false, ap: false, onehit: false, freeze: false };

export interface ActionEnv {
  solo?: boolean;
  cheats?: CheatFlags;
  rand?: RandomFn;
}

function pushLog(state: TankState, message: string): void {
  state.log.push(message);
  if (state.log.length > 6) state.log.shift();
}

function bumpScore(state: TankState, actor: number, amount: number): void {
  const i = actor === 0 ? 0 : 1;
  state.score[i] = (state.score[i] ?? 0) + amount;
}

export function scoreOf(state: TankState, actor: number): number {
  return state.score[actor === 0 ? 0 : 1] ?? 0;
}

function makeTanks(assign: readonly number[]): Tank[] {
  return assign.map((slot) => ({
    c: SPAWNS[slot]?.[0] ?? 1,
    r: SPAWNS[slot]?.[1] ?? 6,
    dir: slot === 0 ? 1 : 3,
    hp: MAX_HP,
    alive: true,
  }));
}

function createGame(
  level: BuiltLevel,
  rand: RandomFn,
  phase: Phase,
  campaign: boolean,
): TankState {
  const assign = rand() < 0.5 ? [0, 1] : [1, 0];
  const first = rand() < 0.5 ? 0 : 1;
  return {
    v: 2,
    seed: level.seed >>> 0,
    theme: level.theme,
    cells: level.cells.slice(),
    tanks: makeTanks(assign),
    assign,
    first,
    turn: first,
    ap: AP_TURN,
    turnCount: 1,
    phase,
    winner: null,
    score: [0, 0],
    lastShot: null,
    level: level.id,
    levelName: level.name || (campaign ? `Level ${level.id}` : level.theme),
    endless: level.endless,
    campaign,
    log: [
      campaign ? `Level ${level.id}: ${level.name || level.theme}` : `Map: ${level.theme}`,
      `Coin toss: ${COLORS[first === 0 ? 0 : 1]} moves first`,
      `Bases shuffled: Indigo ${assign[0] === 0 ? "west" : "east"} / Red ${
        assign[1] === 0 ? "west" : "east"
      }`,
    ],
  };
}

/** Fresh battle on a resolved campaign level. */
export function newGameFromLevel(
  level: BuiltLevel,
  rand: RandomFn = Math.random,
  phase: Phase = "playing",
): TankState {
  return createGame(level, rand, phase, true);
}

/** Fresh battle on a seeded random map (legacy standalone mode). */
export function newGame(
  seed: number,
  rand: RandomFn = Math.random,
  phase: Phase = "intro",
): TankState {
  const generated = genLevel(seed >>> 0);
  return createGame(
    {
      id: 0,
      name: generated.theme,
      theme: generated.theme,
      endless: false,
      seed: generated.seed,
      cells: generated.cells,
    },
    rand,
    phase,
    false,
  );
}

export function advance(state: TankState): void {
  state.turn = other(state.turn);
  state.ap = AP_TURN;
  state.turnCount += 1;
  if (state.turnCount > MAX_TURNS) {
    state.phase = "over";
    state.winner = null;
    pushLog(state, "Stalemate - the battle is a draw.");
  }
}

/**
 * Pure-ish reducer: the single place game state changes. `env` carries the
 * solo/cheat flags and an injectable RNG for deterministic tests.
 */
export function reduce(
  state: TankState,
  action: TankAction | null,
  actor: number,
  env: ActionEnv = {},
): TankState {
  const solo = env.solo !== false;
  const cheats = env.cheats ?? NO_CHEATS;
  if (!state || !action || typeof action.type !== "string") return state;
  if (actor !== 0 && actor !== 1) return state;

  if (action.type === "start") {
    if (state.phase === "intro") {
      state.phase = "playing";
      pushLog(state, "Battle started - good luck!");
    }
    return state;
  }
  if (action.type === "rematch") {
    if (state.phase === "over" || solo) {
      const rand = env.rand ?? Math.random;
      const seed = (Number.isFinite(action.seed) ? (action.seed as number) : Math.floor(rand() * 2 ** 31)) >>> 0;
      return newGame(seed, rand, "playing");
    }
    return state;
  }
  if (action.type === "cheat") {
    if (!solo || actor !== 0 || state.phase !== "playing") return state;
    if (action.op === "heal") {
      const me = state.tanks[0];
      if (me) me.hp = MAX_HP;
      pushLog(state, "Cheat: hull repaired.");
    } else if (action.op === "clear") {
      for (let i = 0; i < state.cells.length; i += 1) {
        if (state.cells[i] === BRICK2 || state.cells[i] === BRICK1) state.cells[i] = EMPTY;
      }
      pushLog(state, "Cheat: all brick walls cleared.");
    } else if (action.op === "skip" && state.turn === 1) {
      pushLog(state, "Cheat: enemy turn skipped.");
      advance(state);
    }
    return state;
  }

  if (state.phase !== "playing" || state.turn !== actor) return state;
  const me = state.tanks[actor];
  const foe = state.tanks[other(actor)];
  if (!me || !foe) return state;
  const cost = (base: number): number => (solo && actor === 0 && cheats.ap ? 0 : base);

  if (action.type === "aim") {
    const dir = Math.floor(action.dir);
    if (dir >= 0 && dir < 4) me.dir = dir;
    return state;
  }
  if (action.type === "move") {
    const dirs = Array.isArray(action.dirs) ? action.dirs.slice(0, 8) : [];
    for (const raw of dirs) {
      const dir = Math.floor(raw);
      if (dir < 0 || dir > 3) break;
      if (state.ap < cost(COST_MOVE)) break;
      const delta = DIRV[dir]!;
      const nc = me.c + delta[0];
      const nr = me.r + delta[1];
      me.dir = dir;
      if (
        !inGrid(nc, nr) ||
        state.cells[idx(nc, nr)] !== EMPTY ||
        (foe.alive && foe.c === nc && foe.r === nr)
      ) {
        break;
      }
      me.c = nc;
      me.r = nr;
      state.ap -= cost(COST_MOVE);
    }
    if (state.ap <= 0) advance(state);
    return state;
  }
  if (action.type === "fire") {
    const dir = Math.floor(action.dir);
    if (dir < 0 || dir > 3) return state;
    const shotCost = cost(COST_SHOT);
    if (state.ap < shotCost) return state;
    me.dir = dir;
    const result = raycast(state.cells, state.tanks, me.c, me.r, dir);
    let kill = false;
    if (result.hit === "brick") {
      const i = idx(result.impact[0], result.impact[1]);
      if (state.cells[i] === BRICK2) {
        state.cells[i] = BRICK1;
      } else {
        state.cells[i] = EMPTY;
        bumpScore(state, actor, 15);
        pushLog(state, `${COLORS[actor === 0 ? 0 : 1]} breached a brick wall.`);
      }
    } else if (result.hit === "tank") {
      const target = result.tank;
      const foeTank = state.tanks[target];
      if (foeTank) {
        let damage = solo && actor === 0 && cheats.onehit ? MAX_HP : 1;
        if (solo && target === 0 && cheats.god) damage = 0;
        foeTank.hp = Math.max(0, foeTank.hp - damage);
        if (damage > 0) {
          bumpScore(state, actor, 120);
          pushLog(
            state,
            `${COLORS[actor === 0 ? 0 : 1]} hit ${COLORS[target === 0 ? 0 : 1]} - ${foeTank.hp} HP left.`,
          );
        } else {
          pushLog(state, "God mode absorbed the shell.");
        }
        if (foeTank.hp <= 0) {
          foeTank.alive = false;
          kill = true;
          state.phase = "over";
          state.winner = actor;
          bumpScore(state, actor, 300 + 50 * me.hp);
          pushLog(state, `${COLORS[actor === 0 ? 0 : 1]} destroyed ${COLORS[target === 0 ? 0 : 1]}!`);
        }
      }
    }
    state.ap -= shotCost;
    const previous = state.lastShot;
    state.lastShot = {
      seq: (previous ? previous.seq : 0) + 1,
      from: actor,
      dir,
      x1: (me.c + 0.5) * CELL,
      y1: (me.r + 0.5) * CELL,
      x2: (result.impact[0] + 0.5) * CELL,
      y2: (result.impact[1] + 0.5) * CELL,
      hit: result.hit,
      kill,
    };
    if (state.phase === "playing" && state.ap <= 0) advance(state);
    return state;
  }
  if (action.type === "end") {
    advance(state);
    return state;
  }
  return state;
}

/* --------------------------------- helpers -------------------------------- */

export function myTurn(state: TankState, actor: number): boolean {
  return state.phase === "playing" && state.turn === actor;
}

/** BFS distance map for the reach dots, with the enemy tank blocked. */
export function tankReach(state: TankState, actor: number): number[] {
  const me = state.tanks[actor];
  const foe = state.tanks[other(actor)];
  if (!me || !foe) return [];
  return bfsDist(state.cells, me.c, me.r, [idx(foe.c, foe.r)]);
}

/** Shortest path for right-click auto-move, or null. */
export function autoPath(state: TankState, actor: number, c: number, r: number): number[] | null {
  const me = state.tanks[actor];
  const foe = state.tanks[other(actor)];
  if (!me || !foe) return null;
  return pathDirs(state.cells, me.c, me.r, c, r, [idx(foe.c, foe.r)]);
}

export function dirName(dir: number): string {
  return ["up", "right", "down", "left"][dir] ?? "up";
}

/** Short coaching line, shown when the player toggles Hint. */
export function hintLine(state: TankState, actor = 0): string {
  const me = state.tanks[actor];
  const foe = state.tanks[other(actor)];
  if (!me || !foe) return "";
  if (state.phase === "over") {
    if (state.winner === null) return "Stalemate - the battle is a draw. Retry the level.";
    return state.winner === actor ? "Victory! Continue to the next level." : "Defeat - retry the level.";
  }
  if (state.turn !== actor) return "Bot is thinking...";
  if (state.ap >= COST_SHOT) {
    for (let d = 0; d < 4; d += 1) {
      const shot = raycast(state.cells, state.tanks, me.c, me.r, d);
      if (shot.hit === "tank" && shot.tank === other(actor)) {
        return `Line up ${dirName(d)} and fire - the enemy hull is exposed!`;
      }
    }
  }
  if (state.ap >= COST_SHOT) {
    let best = -1;
    let bestSteps = Infinity;
    for (let d = 0; d < 4; d += 1) {
      const shot = raycast(state.cells, state.tanks, me.c, me.r, d);
      if (shot.hit === "brick" && shot.steps < bestSteps) {
        best = d;
        bestSteps = shot.steps;
      }
    }
    if (best >= 0) return `Fire ${dirName(best)} to breach the brick wall and open a path.`;
  }
  if (state.ap >= COST_MOVE) {
    return "Move along the highlighted cells (1 AP each) to close in or dodge, then fire for 3 AP.";
  }
  return "Out of AP - press End turn.";
}

/* --------------------------------- bot AI --------------------------------- */

/**
 * Bot: fire on a clear line of sight, otherwise BFS toward the enemy, breach a
 * blocking wall, or take a fallback step. A little randomness keeps it fair.
 */
export function decideBot(
  state: TankState,
  actor: number,
  rand: RandomFn,
  frozen = false,
): TankAction | null {
  if (state.phase !== "playing" || state.turn !== actor) return null;
  if (frozen) return { type: "end" };
  const me = state.tanks[actor];
  const foe = state.tanks[other(actor)];
  if (!me || !foe) return { type: "end" };
  const ap = state.ap;
  const dirs = [0, 1, 2, 3];
  if (ap >= COST_SHOT) {
    for (const d of dirs) {
      const shot = raycast(state.cells, state.tanks, me.c, me.r, d);
      if (shot.hit === "tank" && shot.tank === other(actor)) {
        if (rand() < 0.92) return { type: "fire", dir: d };
        break;
      }
    }
  }
  const dist = bfsDist(state.cells, foe.c, foe.r, []);
  const here = dist[idx(me.c, me.r)] ?? -1;
  let bestDir = -1;
  let bestValue = Infinity;
  for (const d of dirs) {
    const delta = DIRV[d]!;
    const nc = me.c + delta[0];
    const nr = me.r + delta[1];
    if (
      !inGrid(nc, nr) ||
      state.cells[idx(nc, nr)] !== EMPTY ||
      (foe.c === nc && foe.r === nr)
    ) {
      continue;
    }
    const value = dist[idx(nc, nr)] ?? -1;
    if (value < 0 || (here >= 0 && value >= here)) continue;
    if (value < bestValue || (value === bestValue && rand() < 0.5)) {
      bestValue = value;
      bestDir = d;
    }
  }
  if (bestDir >= 0 && ap >= COST_MOVE) return { type: "move", dirs: [bestDir] };
  if (ap >= COST_SHOT) {
    const dx = foe.c - me.c;
    const dy = foe.r - me.r;
    const preferred =
      Math.abs(dx) >= Math.abs(dy)
        ? [dx >= 0 ? 1 : 3, dy >= 0 ? 2 : 0]
        : [dy >= 0 ? 2 : 0, dx >= 0 ? 1 : 3];
    let pick = -1;
    let pickLength = Infinity;
    for (const d of [...preferred, ...dirs]) {
      const shot = raycast(state.cells, state.tanks, me.c, me.r, d);
      if (shot.hit === "brick" && shot.steps < pickLength) {
        pick = d;
        pickLength = shot.steps;
      }
    }
    if (pick >= 0) return { type: "fire", dir: pick };
  }
  if (ap >= COST_MOVE) {
    const options = dirs.filter((d) => {
      const delta = DIRV[d]!;
      const nc = me.c + delta[0];
      const nr = me.r + delta[1];
      return (
        inGrid(nc, nr) &&
        state.cells[idx(nc, nr)] === EMPTY &&
        !(foe.c === nc && foe.r === nr)
      );
    });
    if (options.length > 0) {
      const manhattan = (d: number): number => {
        const delta = DIRV[d]!;
        return Math.abs(me.c + delta[0] - foe.c) + Math.abs(me.r + delta[1] - foe.r);
      };
      options.sort((a, b) => manhattan(a) - manhattan(b));
      const first = options[0] ?? 0;
      const d = rand() < 0.75 ? first : (options[Math.floor(rand() * options.length)] ?? first);
      return { type: "move", dirs: [d] };
    }
  }
  return { type: "end" };
}

/* ------------------------------ serialisation ----------------------------- */

/** Structural problems with a level payload (empty = valid). */
export function levelPayloadProblems(level: TankLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (!level.name || !level.name.trim()) problems.push("Level name is empty.");
  if (!level.theme || !(THEMES as readonly string[]).includes(level.theme)) {
    problems.push(`Unknown theme "${level.theme ?? ""}".`);
  }
  if (level.map) {
    if (level.map.length !== ROWS) problems.push(`Map must have ${ROWS} rows, got ${level.map.length}.`);
    level.map.forEach((row, r) => {
      if (row.length !== COLS) problems.push(`Row ${r} must have ${COLS} cells, got ${row.length}.`);
      for (const ch of row) {
        if (!(ch in TILE)) problems.push(`Row ${r} has unknown tile "${ch}".`);
      }
    });
  } else if (!Number.isFinite(level.seed)) {
    problems.push("Generated level needs a numeric seed.");
  }
  return problems;
}
