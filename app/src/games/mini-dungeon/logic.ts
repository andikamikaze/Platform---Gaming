/*
 * Pure Mini Dungeon rules, combat, exploration and level generation, ported
 * from Gaming/mini-dungeon.js. No Phaser, no DOM: shared by the scene, the
 * campaign validator and the unit tests.
 *
 * A crypt is a 21x15 tile grid. The player grabs the gold key, then reaches the
 * exit arch while imps, bats and slimes move on a telegraphed beat cadence.
 */

export const W = 21;
export const H = 15;
export const TS = 36;
export const VIEW_W = W * TS;
export const VIEW_H = H * TS;
export const MAX_HP = 5;
export const SIGHT = 4;
export const CHASE = 8;
export const PLAYER_COLORS = ["#38bdf8", "#fbbf24"] as const;

export const DIRS4: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export interface Vec {
  x: number;
  y: number;
}

export type EnemyType = "imp" | "bat" | "slime";

export interface EnemyDef {
  hp: number;
  cadence: number;
}

/** Legacy EDEF table (colours live in the scene). */
export const ENEMY_DEFS: Record<EnemyType, EnemyDef> = {
  imp: { hp: 2, cadence: 2 },
  bat: { hp: 1, cadence: 1 },
  slime: { hp: 1, cadence: 0 },
};

/** Legacy EDEF colours, kept here so state events carry a colour. */
export const ENEMY_COLORS: Record<EnemyType, string> = {
  imp: "#f87171",
  bat: "#c084fc",
  slime: "#4ade80",
};

/* ================================ levels ================================= */

/** One crypt definition: a display name and 15 rows of 21 characters. */
export interface DungeonLevelDef {
  name: string;
  rows: readonly string[];
}

export interface EnemySpawn extends Vec {
  type: EnemyType;
}

/** Parsed, plain-data level used by the rules and the renderer. */
export interface ParsedLevel {
  name: string;
  grid: number[][];
  spawn: Vec;
  key: Vec;
  exit: Vec;
  enemies: EnemySpawn[];
  traps: Vec[];
  coins: Vec[];
  potions: Vec[];
}

export function parseLevel(def: DungeonLevelDef): ParsedLevel {
  if (def.rows.length !== H) {
    throw new Error(`Level "${def.name}" has ${def.rows.length} rows, expected ${H}.`);
  }
  const grid: number[][] = [];
  const enemies: EnemySpawn[] = [];
  const traps: Vec[] = [];
  const coins: Vec[] = [];
  const potions: Vec[] = [];
  let spawn: Vec | null = null;
  let key: Vec | null = null;
  let exit: Vec | null = null;

  for (let y = 0; y < H; y += 1) {
    const row = def.rows[y] ?? "";
    if (row.length !== W) {
      throw new Error(`Level "${def.name}" row ${y + 1} has ${row.length} columns, expected ${W}.`);
    }
    const cells: number[] = [];
    for (let x = 0; x < W; x += 1) {
      const ch = row[x] ?? "#";
      cells.push(ch === "#" ? 0 : 1);
      switch (ch) {
        case "P":
          spawn = { x, y };
          break;
        case "K":
          key = { x, y };
          break;
        case "E":
          exit = { x, y };
          break;
        case "i":
          enemies.push({ type: "imp", x, y });
          break;
        case "b":
          enemies.push({ type: "bat", x, y });
          break;
        case "s":
          enemies.push({ type: "slime", x, y });
          break;
        case "t":
          traps.push({ x, y });
          break;
        case "c":
          coins.push({ x, y });
          break;
        case "p":
          potions.push({ x, y });
          break;
        default:
          break;
      }
    }
    grid.push(cells);
  }

  if (!spawn) throw new Error(`Level "${def.name}" has no player spawn (P).`);
  if (!key) throw new Error(`Level "${def.name}" has no gold key (K).`);
  if (!exit) throw new Error(`Level "${def.name}" has no exit (E).`);
  return { name: def.name, grid, spawn, key, exit, enemies, traps, coins, potions };
}

export const inBounds = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H;

export function floorAt(level: ParsedLevel, x: number, y: number): boolean {
  if (!inBounds(x, y)) return false;
  return level.grid[y]?.[x] === 1;
}

function bfsField(level: ParsedLevel, sx: number, sy: number): number[][] {
  const dist = Array.from({ length: H }, () => Array.from({ length: W }, () => -1));
  if (!floorAt(level, sx, sy)) return dist;
  dist[sy]![sx] = 0;
  const queue: Array<[number, number]> = [[sx, sy]];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (!cell) continue;
    const [x, y] = cell;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx;
      const ny = y + dy;
      if (!floorAt(level, nx, ny)) continue;
      if ((dist[ny]![nx] ?? -1) !== -1) continue;
      dist[ny]![nx] = (dist[y]![x] ?? 0) + 1;
      queue.push([nx, ny]);
    }
  }
  return dist;
}

const reachable = (dist: number[][], target: Vec): boolean => (dist[target.y]?.[target.x] ?? -1) >= 0;

/** True when the crypt can be played: the key is reachable, then the exit. */
export function isSolvableLevel(level: ParsedLevel): boolean {
  if (!reachable(bfsField(level, level.spawn.x, level.spawn.y), level.key)) return false;
  return reachable(bfsField(level, level.key.x, level.key.y), level.exit);
}

/** Shortest-path distance field from a target tile (click-to-step helper). */
export function plainDist(level: ParsedLevel, tx: number, ty: number): Map<string, number> {
  const dist = new Map<string, number>();
  if (!floorAt(level, tx, ty)) return dist;
  dist.set(`${tx},${ty}`, 0);
  const queue: Array<[number, number]> = [[tx, ty]];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (!cell) continue;
    const [x, y] = cell;
    const d = (dist.get(`${x},${y}`) ?? 0) + 1;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (!floorAt(level, nx, ny) || dist.has(key)) continue;
      dist.set(key, d);
      queue.push([nx, ny]);
    }
  }
  return dist;
}

/** First steps of the shortest path from `from` to `to`, capped at `max`. */
export function hintPath(level: ParsedLevel, from: Vec, to: Vec, max = 7): Vec[] {
  const dist = plainDist(level, to.x, to.y);
  const path: Vec[] = [];
  let current = { x: from.x, y: from.y };
  let currentDist: number = dist.get(`${current.x},${current.y}`) ?? -1;
  if (currentDist < 0) return path;
  while (currentDist > 0 && path.length < max) {
    let next: Vec | null = null;
    let nextDist: number = currentDist;
    for (const [dx, dy] of DIRS4) {
      const nx = current.x + dx;
      const ny = current.y + dy;
      const d = dist.get(`${nx},${ny}`);
      if (d === undefined || d >= nextDist) continue;
      next = { x: nx, y: ny };
      nextDist = d;
    }
    if (!next) break;
    path.push(next);
    current = next;
    currentDist = nextDist;
  }
  return path;
}

/* ============================== game state =============================== */

export interface PlayerState extends Vec {
  hp: number;
  coins: number;
  kills: number;
  steps: number;
  alive: boolean;
  escaped: boolean;
  god: boolean;
}

export interface EnemyState extends Vec {
  id: number;
  type: EnemyType;
  hp: number;
  phase: number;
  windup: boolean;
}

export interface KeyState extends Vec {
  holder: number;
  cool: number;
}

export interface ItemState extends Vec {
  taken: boolean;
}

export interface TrapState extends Vec {
  sprung: boolean;
}

export type Phase = "play" | "clear" | "lose";

export type FxKind = "txt" | "hit" | "heal" | "die" | "atk" | "shake" | "beat";

export interface FxEvent {
  id: number;
  k: FxKind;
  x: number;
  y: number;
  dx?: number;
  dy?: number;
  tx?: number;
  ty?: number;
  src?: string;
  c?: string;
  txt?: string;
  n?: number;
}

export interface GameMessage {
  id: number;
  text: string | null;
  code: string | null;
  seat: number;
}

export interface DungeonCheats {
  reveal: boolean;
  freeze: boolean;
}

export interface DungeonState {
  gid: number;
  level: number;
  seed: number;
  rngState: number;
  order: number[];
  turnIdx: number;
  round: number;
  players: PlayerState[];
  enemies: EnemyState[];
  key: KeyState;
  exit: Vec;
  coins: ItemState[];
  traps: TrapState[];
  potions: ItemState[];
  phase: Phase;
  winner: number;
  fx: FxEvent[];
  fxId: number;
  msg: GameMessage | null;
  msgId: number;
  cheats: DungeonCheats;
  cheated: boolean;
}

export type CheatKind =
  | "god"
  | "heal"
  | "key"
  | "slay"
  | "reveal"
  | "freeze"
  | "coins"
  | "warp";

export type DungeonAction =
  | { t: "move"; d: [number, number] }
  | { t: "wait" }
  | { t: "cheat"; c: CheatKind };

export const manhattan = (a: Vec, b: Vec): number => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export const current = (state: DungeonState): number => state.order[state.turnIdx] ?? 0;

export const active = (state: DungeonState, seat: number): boolean => {
  const player = state.players[seat];
  return Boolean(player && player.alive && !player.escaped);
};

function pushFx(state: DungeonState, event: Omit<FxEvent, "id">): void {
  state.fx.push({ ...event, id: (state.fxId += 1) });
  if (state.fx.length > 14) state.fx.shift();
}

function say(state: DungeonState, text: string | null, code: string | null = null, seat = -1): void {
  state.msg = { id: (state.msgId += 1), text, code, seat };
}

/** Deterministic gameplay RNG (mulberry32), same sequence as the legacy game. */
function rand(state: DungeonState): number {
  let t = (state.rngState = (state.rngState + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t = (t ^ ((t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0)) >>> 0;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const enemyAt = (state: DungeonState, x: number, y: number): EnemyState | null =>
  state.enemies.find((enemy) => enemy.hp > 0 && enemy.x === x && enemy.y === y) ?? null;

const playerAt = (state: DungeonState, x: number, y: number): number =>
  state.players.findIndex((player, seat) => active(state, seat) && player.x === x && player.y === y);

const trapAt = (state: DungeonState, x: number, y: number): TrapState | null =>
  state.traps.find((trap) => !trap.sprung && trap.x === x && trap.y === y) ?? null;

export function newGame(level: ParsedLevel, levelIndex: number, seed: number): DungeonState {
  const state: DungeonState = {
    gid: seed,
    level: levelIndex,
    seed,
    rngState: seed >>> 0,
    order: [0],
    turnIdx: 0,
    round: 1,
    players: [
      {
        x: level.spawn.x,
        y: level.spawn.y,
        hp: MAX_HP,
        coins: 0,
        kills: 0,
        steps: 0,
        alive: true,
        escaped: false,
        god: false,
      },
    ],
    enemies: [],
    key: { x: level.key.x, y: level.key.y, holder: -1, cool: 0 },
    exit: { x: level.exit.x, y: level.exit.y },
    coins: level.coins.map((coin) => ({ x: coin.x, y: coin.y, taken: false })),
    traps: level.traps.map((trap) => ({ x: trap.x, y: trap.y, sprung: false })),
    potions: level.potions.map((potion) => ({ x: potion.x, y: potion.y, taken: false })),
    phase: "play",
    winner: -1,
    fx: [],
    fxId: 0,
    msg: null,
    msgId: 0,
    cheats: { reveal: false, freeze: false },
    cheated: false,
  };
  level.enemies.forEach((spawn, index) => {
    const def = ENEMY_DEFS[spawn.type];
    state.enemies.push({
      id: index,
      type: spawn.type,
      x: spawn.x,
      y: spawn.y,
      hp: def.hp,
      phase: index % 2,
      windup: false,
    });
  });
  say(state, "Find the gold key and escape the crypt.");
  return state;
}

function killPlayer(state: DungeonState, seat: number): void {
  const player = state.players[seat];
  if (!player) return;
  player.alive = false;
  if (state.key.holder === seat) {
    state.key.holder = -1;
    state.key.x = player.x;
    state.key.y = player.y;
    state.key.cool = 0;
    pushFx(state, { k: "txt", x: player.x, y: player.y, txt: "key dropped", c: "#facc15" });
  }
  pushFx(state, { k: "die", x: player.x, y: player.y, c: PLAYER_COLORS[seat] ?? PLAYER_COLORS[0] });
  say(state, "You fell...");
  state.phase = "lose";
  state.winner = -1;
}

function escape(state: DungeonState, seat: number): void {
  const player = state.players[seat];
  if (!player) return;
  player.escaped = true;
  state.winner = seat;
  state.phase = "clear";
  pushFx(state, { k: "txt", x: player.x, y: player.y, txt: "escaped!", c: "#34d399" });
  say(state, "You escaped!");
}

function hitEnemy(state: DungeonState, seat: number, foe: EnemyState, d: [number, number]): void {
  const player = state.players[seat];
  if (!player) return;
  pushFx(state, {
    k: "atk",
    x: player.x,
    y: player.y,
    dx: d[0],
    dy: d[1],
    tx: foe.x,
    ty: foe.y,
    src: `p${seat}`,
  });
  foe.hp -= 1;
  pushFx(state, { k: "hit", x: foe.x, y: foe.y });
  if (foe.hp <= 0) {
    player.kills += 1;
    pushFx(state, { k: "die", x: foe.x, y: foe.y, c: ENEMY_COLORS[foe.type] });
    if (foe.type === "slime") {
      player.coins += 1;
      pushFx(state, { k: "txt", x: foe.x, y: foe.y, txt: "+1", c: "#facc15" });
    }
  }
}

function hitPlayer(
  state: DungeonState,
  srcSeat: number | null,
  target: number,
  d: [number, number],
  srcPos?: Vec | null,
): void {
  const victim = state.players[target];
  if (!victim) return;
  const source = srcPos ?? (srcSeat === null ? null : state.players[srcSeat]);
  if (source) {
    pushFx(state, {
      k: "atk",
      x: source.x,
      y: source.y,
      dx: d[0],
      dy: d[1],
      tx: victim.x,
      ty: victim.y,
      src: srcSeat === null ? "e" : `p${srcSeat}`,
    });
  }
  if (victim.god) {
    pushFx(state, { k: "txt", x: victim.x, y: victim.y, txt: "0", c: "#38bdf8" });
  } else {
    victim.hp -= 1;
    pushFx(state, { k: "hit", x: victim.x, y: victim.y });
    pushFx(state, { k: "shake", x: victim.x, y: victim.y });
  }
  if (!victim.god && victim.hp <= 0) killPlayer(state, target);
}

function pickups(state: DungeonState, seat: number): void {
  const player = state.players[seat];
  if (!player) return;
  const key = state.key;
  if (key.holder === -1 && key.x === player.x && key.y === player.y) {
    key.holder = seat;
    key.cool = 2;
    pushFx(state, { k: "txt", x: player.x, y: player.y, txt: "+key", c: "#facc15" });
    say(state, null, "key", seat);
  }
  for (const potion of state.potions) {
    if (!potion.taken && potion.x === player.x && potion.y === player.y && player.hp < MAX_HP) {
      potion.taken = true;
      player.hp = Math.min(MAX_HP, player.hp + 1);
      pushFx(state, { k: "heal", x: player.x, y: player.y });
      pushFx(state, { k: "txt", x: player.x, y: player.y, txt: "+1 HP", c: "#f472b6" });
    }
  }
  for (const coin of state.coins) {
    if (!coin.taken && coin.x === player.x && coin.y === player.y) {
      coin.taken = true;
      player.coins += 1;
      pushFx(state, { k: "txt", x: player.x, y: player.y, txt: "+1", c: "#facc15" });
    }
  }
  const trap = trapAt(state, player.x, player.y);
  if (trap) {
    trap.sprung = true;
    if (!player.god) {
      player.hp -= 1;
      pushFx(state, { k: "hit", x: player.x, y: player.y });
      pushFx(state, { k: "shake", x: player.x, y: player.y });
      say(state, "A spike trap!");
      if (player.hp <= 0) {
        killPlayer(state, seat);
        return;
      }
    }
  }
  if (player.x === state.exit.x && player.y === state.exit.y) {
    if (key.holder === seat) escape(state, seat);
    else say(state, null, "locked");
  }
}

function stepToward(state: DungeonState, level: ParsedLevel, enemy: EnemyState, target: Vec): void {
  const dx = target.x - enemy.x;
  const dy = target.y - enemy.y;
  const candidates: Array<[number, number]> = [];
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx) candidates.push([Math.sign(dx), 0]);
    if (dy) candidates.push([0, Math.sign(dy)]);
  } else {
    if (dy) candidates.push([0, Math.sign(dy)]);
    if (dx) candidates.push([Math.sign(dx), 0]);
  }
  for (const [sx, sy] of candidates) {
    const nx = enemy.x + sx;
    const ny = enemy.y + sy;
    if (floorAt(level, nx, ny) && !enemyAt(state, nx, ny) && playerAt(state, nx, ny) < 0) {
      enemy.x = nx;
      enemy.y = ny;
      return;
    }
  }
}

function wander(state: DungeonState, level: ParsedLevel, enemy: EnemyState): void {
  if (rand(state) < 0.5) {
    const dir = DIRS4[(rand(state) * 4) | 0] ?? DIRS4[0];
    if (!dir) return;
    const [dx, dy] = dir;
    const nx = enemy.x + dx;
    const ny = enemy.y + dy;
    if (floorAt(level, nx, ny) && !enemyAt(state, nx, ny) && playerAt(state, nx, ny) < 0) {
      enemy.x = nx;
      enemy.y = ny;
    }
  }
}

function enemyBeat(state: DungeonState, level: ParsedLevel): void {
  pushFx(state, { k: "beat", x: 0, y: 0, n: state.round });
  for (const enemy of state.enemies) {
    if (enemy.hp <= 0) continue;
    if (state.cheats.freeze) {
      enemy.windup = false;
      continue;
    }
    if (enemy.type === "slime") continue;
    let target: PlayerState | null = null;
    let best = 1e9;
    let targetSeat = -1;
    for (let seat = 0; seat < state.players.length; seat += 1) {
      const player = state.players[seat];
      if (!player || !active(state, seat)) continue;
      const distance = manhattan(enemy, player);
      if (distance < best) {
        best = distance;
        target = player;
        targetSeat = seat;
      }
    }
    if (!target) {
      enemy.windup = false;
      continue;
    }
    const cadence = ENEMY_DEFS[enemy.type].cadence;
    const onBeat = cadence > 0 && state.round % cadence === enemy.phase % cadence;
    if (!onBeat) {
      enemy.windup = enemy.type === "imp" && best === 1;
      continue;
    }
    if (best === 1) {
      hitPlayer(state, null, targetSeat, [target.x - enemy.x, target.y - enemy.y], enemy);
      enemy.windup = false;
      if (state.phase !== "play") return;
    } else if (best <= CHASE) {
      stepToward(state, level, enemy, target);
      enemy.windup = enemy.type === "imp" && manhattan(enemy, target) === 1;
    } else {
      wander(state, level, enemy);
      enemy.windup = false;
    }
  }
}

/** Ends the player's turn, advances the round and runs one enemy beat. */
export function advance(state: DungeonState, level: ParsedLevel): void {
  if (state.key.cool > 0) state.key.cool -= 1;
  let guard = 0;
  for (;;) {
    state.turnIdx += 1;
    if (state.turnIdx >= state.order.length) {
      state.turnIdx = 0;
      state.round += 1;
      enemyBeat(state, level);
    }
    if (state.phase !== "play") return;
    if (active(state, current(state))) return;
    guard += 1;
    if (guard > 6) return;
  }
}

function applyCheat(state: DungeonState, seat: number, cheat: CheatKind): boolean {
  const player = state.players[seat];
  if (!player) return false;
  state.cheated = true;
  const needsLife = ["god", "heal", "key", "coins", "warp"].includes(cheat);
  if (needsLife && !active(state, seat)) return false;
  if (cheat === "god") {
    player.god = !player.god;
    pushFx(state, {
      k: "txt",
      x: player.x,
      y: player.y,
      txt: player.god ? "god on" : "god off",
      c: "#38bdf8",
    });
  } else if (cheat === "heal") {
    player.hp = MAX_HP;
    pushFx(state, { k: "heal", x: player.x, y: player.y });
  } else if (cheat === "key") {
    state.key.holder = seat;
    state.key.cool = 2;
    say(state, null, "key", seat);
  } else if (cheat === "slay") {
    for (const enemy of state.enemies) {
      if (enemy.hp > 0) {
        enemy.hp = 0;
        player.kills += 1;
        pushFx(state, { k: "die", x: enemy.x, y: enemy.y, c: ENEMY_COLORS[enemy.type] });
      }
    }
  } else if (cheat === "reveal") {
    state.cheats.reveal = !state.cheats.reveal;
  } else if (cheat === "freeze") {
    state.cheats.freeze = !state.cheats.freeze;
    for (const enemy of state.enemies) enemy.windup = false;
  } else if (cheat === "coins") {
    player.coins += 10;
    pushFx(state, { k: "txt", x: player.x, y: player.y, txt: "+10", c: "#facc15" });
  } else if (cheat === "warp") {
    player.x = state.exit.x;
    player.y = state.exit.y;
    pushFx(state, { k: "txt", x: player.x, y: player.y, txt: "warp", c: "#c084fc" });
    if (state.key.holder === seat) escape(state, seat);
  } else {
    return false;
  }
  return true;
}

/** One player action. Returns false when the action was rejected. */
export function act(state: DungeonState, level: ParsedLevel, action: DungeonAction, seat: number): boolean {
  if (!state || state.phase !== "play") return false;
  if (!state.players[seat]) return false;
  if (action.t === "cheat") return applyCheat(state, seat, action.c);
  if (current(state) !== seat || !active(state, seat)) return false;
  if (action.t === "wait") {
    advance(state, level);
    return true;
  }
  const d = action.d;
  if (!Array.isArray(d) || d.length !== 2 || Math.abs(d[0]) + Math.abs(d[1]) !== 1) return false;
  const player = state.players[seat];
  if (!player) return false;
  const nx = player.x + d[0];
  const ny = player.y + d[1];
  const foe = enemyAt(state, nx, ny);
  if (foe) {
    hitEnemy(state, seat, foe, d);
    advance(state, level);
    return true;
  }
  const other = playerAt(state, nx, ny);
  if (other >= 0 && other !== seat) {
    hitPlayer(state, seat, other, d);
    advance(state, level);
    return true;
  }
  if (!floorAt(level, nx, ny)) return false;
  player.x = nx;
  player.y = ny;
  player.steps += 1;
  pickups(state, seat);
  if (state.phase !== "play") return true;
  advance(state, level);
  return true;
}

/* ============================== view helpers ============================= */

export function visibleAt(state: DungeonState, x: number, y: number): boolean {
  if (state.cheats.reveal) return true;
  const player = state.players[0];
  if (!player) return false;
  return Math.max(Math.abs(x - player.x), Math.abs(y - player.y)) <= SIGHT;
}

export function score(state: DungeonState, seat: number): number {
  const player = state.players[seat];
  if (!player) return 0;
  return player.coins * 10 + player.kills * 25 + (player.escaped ? player.hp * 15 + 50 * state.level : 0);
}

export function levelLabel(index: number, campaignLevels = 100): string {
  return index > campaignLevels ? `E${index}` : `${index}/${campaignLevels}`;
}

/* ============================== generation =============================== */

/** Deterministic mulberry32 RNG used by the endless crypt generator. */
export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t = (t ^ ((t + Math.imul(t ^ (t >>> 7), t | 61)) >>> 0)) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type StringGrid = string[][];

const getCell = (grid: StringGrid, x: number, y: number): string => grid[y]?.[x] ?? "#";

function setCell(grid: StringGrid, x: number, y: number, value: string): void {
  const row = grid[y];
  if (row) row[x] = value;
}

function bfsStringGrid(grid: StringGrid, sx: number, sy: number): number[][] {
  const dist = Array.from({ length: H }, () => Array.from({ length: W }, () => -1));
  if (getCell(grid, sx, sy) === "#") return dist;
  dist[sy]![sx] = 0;
  const queue: Array<[number, number]> = [[sx, sy]];
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    if (!cell) continue;
    const [x, y] = cell;
    for (const [dx, dy] of DIRS4) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (getCell(grid, nx, ny) === "#") continue;
      if ((dist[ny]![nx] ?? -1) !== -1) continue;
      dist[ny]![nx] = (dist[y]![x] ?? 0) + 1;
      queue.push([nx, ny]);
    }
  }
  return dist;
}

function farthestFloor(
  grid: StringGrid,
  sx: number,
  sy: number,
  avoid: Set<string>,
): { x: number; y: number; d: number } | null {
  const dist = bfsStringGrid(grid, sx, sy);
  let best: { x: number; y: number; d: number } | null = null;
  for (let y = 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      if (getCell(grid, x, y) === "#") continue;
      if (avoid.has(`${x},${y}`)) continue;
      const d = dist[y]![x] ?? -1;
      if (d > (best?.d ?? -1)) best = { x, y, d };
    }
  }
  return best;
}

function randomFloor(
  grid: StringGrid,
  rng: () => number,
  avoid: Set<string>,
  dist?: number[][],
): [number, number] | null {
  const cells: Array<[number, number]> = [];
  for (let y = 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      if (getCell(grid, x, y) === "#") continue;
      if (avoid.has(`${x},${y}`)) continue;
      if (dist && (dist[y]![x] ?? -1) < 0) continue;
      cells.push([x, y]);
    }
  }
  const pick = cells[(rng() * cells.length) | 0];
  return pick ?? null;
}

const findMarker = (grid: StringGrid, marker: string): Vec | null => {
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      if (getCell(grid, x, y) === marker) return { x, y };
    }
  }
  return null;
};

function farthestOpenFloor(grid: StringGrid, from: Vec, blocked: Set<string>): Vec | null {
  const dist = bfsStringGrid(grid, from.x, from.y);
  let bestOpen: Vec | null = null;
  let bestOpenD = -1;
  let bestAny: Vec | null = null;
  let bestAnyD = -1;
  for (let y = 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) {
      if (getCell(grid, x, y) === "#") continue;
      if (blocked.has(`${x},${y}`)) continue;
      const d = dist[y]![x] ?? -1;
      if (d < 0) continue;
      if (d > bestAnyD) {
        bestAny = { x, y };
        bestAnyD = d;
      }
      if (getCell(grid, x, y) === "." && d > bestOpenD) {
        bestOpen = { x, y };
        bestOpenD = d;
      }
    }
  }
  return bestOpen ?? bestAny;
}

/**
 * The legacy generator can strand the key or the exit on an isolated island.
 * This deterministic repair moves them into the connected region, preferring
 * empty floor, so every generated crypt is completable.
 */
function repairReachability(rows: readonly string[]): string[] {
  const grid: StringGrid = rows.map((row) => row.split(""));
  const player = findMarker(grid, "P");
  if (!player) return rows.slice();

  const moveMarker = (marker: string, target: Vec | null): void => {
    if (!target) return;
    const from = findMarker(grid, marker);
    if (!from) return;
    setCell(grid, from.x, from.y, ".");
    setCell(grid, target.x, target.y, marker);
  };

  const key = findMarker(grid, "K");
  if (!key) return rows.slice();
  if ((bfsStringGrid(grid, player.x, player.y)[key.y]?.[key.x] ?? -1) < 0) {
    const exit = findMarker(grid, "E");
    const blocked = new Set([`${player.x},${player.y}`, `${key.x},${key.y}`]);
    if (exit) blocked.add(`${exit.x},${exit.y}`);
    moveMarker("K", farthestOpenFloor(grid, player, blocked));
  }

  const linkedKey = findMarker(grid, "K");
  const exit = findMarker(grid, "E");
  if (!linkedKey || !exit) return grid.map((row) => row.join(""));
  if ((bfsStringGrid(grid, linkedKey.x, linkedKey.y)[exit.y]?.[exit.x] ?? -1) < 0) {
    const blocked = new Set([
      `${player.x},${player.y}`,
      `${linkedKey.x},${linkedKey.y}`,
      `${exit.x},${exit.y}`,
    ]);
    moveMarker("E", farthestOpenFloor(grid, linkedKey, blocked));
  }

  return grid.map((row) => row.join(""));
}

/**
 * Endless crypt generator, ported from the legacy generateEndlessLevel.
 * Deterministic by level number: template variant, entities and repairs all
 * come from the seeded RNG.
 */
export function generateEndlessLevel(levelNumber: number): DungeonLevelDef {
  const n = levelNumber;
  const rng = makeRng((n * 1103515245 + 12345) >>> 0);
  const grid: StringGrid = Array.from({ length: H }, () => Array.from({ length: W }, () => "#"));
  for (let y = 1; y < H - 1; y += 1) {
    for (let x = 1; x < W - 1; x += 1) setCell(grid, x, y, ".");
  }

  const template = n % 6;
  if (template === 1) {
    for (let rx = 0; rx < 3; rx += 1) {
      for (let ry = 0; ry < 2; ry += 1) {
        const x1 = 1 + rx * 6;
        const y1 = 1 + ry * 6;
        const x2 = Math.min(19, x1 + 5);
        const y2 = Math.min(13, y1 + 5);
        for (let x = x1; x <= x2; x += 1) {
          setCell(grid, x, y1, "#");
          setCell(grid, x, y2, "#");
        }
        for (let y = y1; y <= y2; y += 1) {
          setCell(grid, x1, y, "#");
          setCell(grid, x2, y, "#");
        }
      }
    }
    const doors: Array<[number, number]> = [
      [4, 3], [4, 9], [10, 3], [10, 9], [16, 3], [16, 9],
      [7, 6], [13, 6], [3, 6], [9, 6], [15, 6],
    ];
    for (const [x, y] of doors) if (getCell(grid, x, y) === "#") setCell(grid, x, y, ".");
    for (let i = 0; i < 10; i += 1) {
      const x = 2 + ((rng() * 17) | 0);
      const y = 2 + ((rng() * 11) | 0);
      if (getCell(grid, x, y) === "#") setCell(grid, x, y, ".");
    }
  } else if (template === 2) {
    for (let y = 3; y <= 11; y += 4) {
      for (let x = 2; x <= 18; x += 1) setCell(grid, x, y, "#");
    }
    for (let y = 3; y <= 11; y += 4) {
      const gaps = 2 + ((rng() * 3) | 0);
      for (let i = 0; i < gaps; i += 1) {
        const x = 3 + ((rng() * 15) | 0);
        setCell(grid, x, y, ".");
        if (x + 1 < 19) setCell(grid, x + 1, y, ".");
      }
    }
    for (let x = 5; x <= 15; x += 5) {
      for (let y = 2; y <= 12; y += 1) if (rng() < 0.35) setCell(grid, x, y, "#");
    }
  } else if (template === 3) {
    for (let y = 2; y <= 12; y += 2) {
      for (let x = 2; x <= 18; x += 2) {
        setCell(grid, x, y, "#");
        const dir = DIRS4[(rng() * 4) | 0] ?? DIRS4[0];
        if (!dir) continue;
        const [dx, dy] = dir;
        const nx = x + dx;
        const ny = y + dy;
        if (nx > 0 && ny > 0 && nx < 20 && ny < 14) setCell(grid, nx, ny, "#");
      }
    }
    for (let x = 1; x < 20; x += 1) {
      setCell(grid, x, 1, ".");
      setCell(grid, x, 13, ".");
    }
    for (let y = 1; y < 14; y += 1) {
      setCell(grid, 1, y, ".");
      setCell(grid, 19, y, ".");
    }
  } else if (template === 4) {
    for (let y = 5; y <= 9; y += 1) {
      for (let x = 8; x <= 12; x += 1) {
        if (y === 5 || y === 9 || x === 8 || x === 12) setCell(grid, x, y, "#");
      }
    }
    setCell(grid, 8, 7, ".");
    setCell(grid, 12, 7, ".");
    setCell(grid, 10, 5, ".");
    setCell(grid, 10, 9, ".");
    const pillars: Array<[number, number]> = [[4, 4], [16, 4], [4, 10], [16, 10]];
    for (const [cx, cy] of pillars) {
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (Math.abs(dx) + Math.abs(dy) === 1) setCell(grid, cx + dx, cy + dy, "#");
        }
      }
    }
  } else if (template === 5) {
    for (let i = 0; i < 22; i += 1) {
      const cx = 2 + ((rng() * 17) | 0);
      const cy = 2 + ((rng() * 11) | 0);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (rng() < 0.5) {
            const x = cx + dx;
            const y = cy + dy;
            if (x > 1 && x < 18 && y > 1 && y < 12) setCell(grid, x, y, "#");
          }
        }
      }
    }
    for (let y = 2; y < 13; y += 1) setCell(grid, 10, y, ".");
    for (let x = 2; x < 19; x += 1) setCell(grid, x, 7, ".");
  }

  for (let x = 1; x < 20; x += 1) {
    if (getCell(grid, x, 1) === "#" && rng() < 0.25) setCell(grid, x, 1, ".");
    if (getCell(grid, x, 13) === "#" && rng() < 0.25) setCell(grid, x, 13, ".");
  }
  for (let y = 1; y < 14; y += 1) {
    if (getCell(grid, 1, y) === "#" && rng() < 0.25) setCell(grid, 1, y, ".");
    if (getCell(grid, 19, y) === "#" && rng() < 0.25) setCell(grid, 19, y, ".");
  }

  /* Pick a start inside the largest component. */
  let start: { x: number; y: number; dist: number[][] } | null = null;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const cell = randomFloor(grid, rng, new Set());
    if (!cell) break;
    const [x, y] = cell;
    const dist = bfsStringGrid(grid, x, y);
    let reach = 0;
    for (let yy = 1; yy < H - 1; yy += 1) {
      for (let xx = 1; xx < W - 1; xx += 1) if ((dist[yy]?.[xx] ?? -1) >= 0) reach += 1;
    }
    if (reach > 80) {
      start = { x, y, dist };
      break;
    }
  }
  if (!start) {
    let best: { x: number; y: number; dist: number[][] } | null = null;
    let bestCount = 0;
    for (let y = 1; y < H - 1; y += 1) {
      for (let x = 1; x < W - 1; x += 1) {
        if (getCell(grid, x, y) === "#") continue;
        const dist = bfsStringGrid(grid, x, y);
        let count = 0;
        for (let yy = 1; yy < H - 1; yy += 1) {
          for (let xx = 1; xx < W - 1; xx += 1) if ((dist[yy]?.[xx] ?? -1) >= 0) count += 1;
        }
        if (count > bestCount) {
          bestCount = count;
          best = { x, y, dist };
        }
      }
    }
    start = best;
  }
  if (!start) {
    return {
      name: `Endless ${n}`,
      rows: [
        "#####################",
        "#P..................#",
        "#...................#",
        "#...................#",
        "#...................#",
        "#...................#",
        "#...................#",
        "#...................#",
        "#...................#",
        "#...................#",
        "#...................#",
        "#...................#",
        "#.................K.#",
        "#.................E.#",
        "#####################",
      ],
    };
  }

  const distP = start.dist;
  const avoid = new Set([`${start.x},${start.y}`]);
  let exit = farthestFloor(grid, start.x, start.y, avoid);
  if (!exit) exit = { x: start.x, y: start.y, d: 0 };
  avoid.add(`${exit.x},${exit.y}`);
  let key = farthestFloor(grid, start.x, start.y, avoid);
  if (!key || key.d < 8) {
    let found: { x: number; y: number; d: number } | null = null;
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const cell = randomFloor(grid, rng, avoid, distP);
      if (!cell) break;
      const [x, y] = cell;
      const d = distP[y]?.[x] ?? -1;
      if (d > 6) {
        found = { x, y, d };
        break;
      }
    }
    if (found) key = found;
  }
  if (!key) {
    const cell = randomFloor(grid, rng, avoid, distP);
    key = cell ? { x: cell[0], y: cell[1], d: 0 } : exit;
  }
  avoid.add(`${key.x},${key.y}`);

  const keyDist = bfsStringGrid(grid, key.x, key.y);
  if ((keyDist[start.y]?.[start.x] ?? -1) < 0) {
    const cell = randomFloor(
      grid,
      rng,
      new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`]),
      distP,
    );
    if (cell) key = { x: cell[0], y: cell[1], d: 0 };
  }
  const keyDist2 = bfsStringGrid(grid, key.x, key.y);
  if ((keyDist2[exit.y]?.[exit.x] ?? -1) < 0) {
    const cell = farthestFloor(
      grid,
      key.x,
      key.y,
      new Set([`${start.x},${start.y}`, `${key.x},${key.y}`]),
    );
    if (cell) exit = { x: cell.x, y: cell.y, d: cell.d };
  }

  const depth = n - 100;
  const imps = Math.min(8, 2 + Math.floor(depth / 10) + (n % 3));
  const bats = Math.min(6, 1 + Math.floor(depth / 15));
  const slimes = Math.min(5, 1 + Math.floor(depth / 20));
  const traps = Math.min(10, 3 + Math.floor(depth / 8));
  const coins = Math.min(12, 4 + Math.floor(depth / 15));
  const potions = Math.min(4, 1 + Math.floor(depth / 30));

  const occupied = new Set([
    `${start.x},${start.y}`,
    `${exit.x},${exit.y}`,
    `${key.x},${key.y}`,
  ]);
  const placeRandom = (char: string, count: number, minDistFromPlayer: number): void => {
    let placed = 0;
    for (let attempt = 0; attempt < 220 && placed < count; attempt += 1) {
      const cell = randomFloor(grid, rng, occupied, distP);
      if (!cell) break;
      const [x, y] = cell;
      const k = `${x},${y}`;
      if (occupied.has(k)) continue;
      if (Math.abs(x - start.x) + Math.abs(y - start.y) < minDistFromPlayer) continue;
      setCell(grid, x, y, char);
      occupied.add(k);
      placed += 1;
    }
  };
  placeRandom("i", imps, 3);
  placeRandom("b", bats, 4);
  placeRandom("s", slimes, 3);
  placeRandom("t", traps, 2);
  placeRandom("c", coins, 1);
  placeRandom("p", potions, 2);
  setCell(grid, start.x, start.y, "P");
  setCell(grid, exit.x, exit.y, "E");
  setCell(grid, key.x, key.y, "K");

  return { name: `Endless ${n}`, rows: repairReachability(grid.map((row) => row.join(""))) };
}
