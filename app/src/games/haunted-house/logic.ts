/*
 * Haunted House - pure rules and house generation, ported from
 * Gaming/haunted-house.js. No Phaser, no DOM: this module is fully headless so
 * the campaign can be validated and unit tested.
 */

export const VIEW_W = 960;
export const VIEW_H = 540;
export const WORLD_H = 600;
/** Attic, upper, ground, basement floor lines. */
export const FLOOR_Y = [110, 250, 390, 530] as const;
export const ROOM_H = 118;
export const GAME_SECONDS = 240;
export const NERVES = 3;
export const PLAYER_SPEED = 175;
/** Stair progress per second. */
export const STAIR_SPEED = 0.9;
export const GHOST_HUNT = 102;
export const GHOST_ROAM = 62;
export const GHOST_FLEE = 155;
export const CHASE_P = 0.7;
/** Head start when the coin toss favours the player. */
export const DORM_S = 5;
export const INV_S = 2.5;
export const MATCH_S = 8;
/** Percent of battery drained per second while the torch is on. */
export const BATTERY_DRAIN = 2.4;
export const CATCH_R = 26;
/** Half horizontal run of one staircase. */
export const STAIR_HALF = 35;

export const CLUE_KINDS = ["books", "clock", "roses", "calendar"] as const;
export type ClueKind = (typeof CLUE_KINDS)[number];

export const CLUE_LABELS: Record<ClueKind, string> = {
  books: "Books",
  clock: "Clock",
  roses: "Roses",
  calendar: "Calendar",
};

export interface HauntedLevelDef {
  id: number;
  name: string;
  objective: string;
  seed: number;
  time: number;
  nerves: number;
  rooms: { attic: number; upper: number; ground: number; basement: number };
  doors: { openChance: number };
  lamps: { startLitChance: number };
  ghost: {
    hunt: number;
    roam: number;
    flee: number;
    dorm: number;
    chaseP: number;
    repathHunt: readonly number[];
    repathRoam: readonly number[];
  };
  items: { batteries: number; matches: number; salts: number };
  requiredClues: number;
  hasNote: boolean;
  hasKey: boolean;
  endless?: boolean;
}

export interface HauntedRoom {
  id: string;
  f: number;
  i: number;
  x0: number;
  x1: number;
  type: string;
  sw: { x: number } | null;
  lampOn: boolean;
}

export interface HauntedDoor {
  id: string;
  f: number;
  x: number;
  open: boolean;
}

export interface HauntedStair {
  id: string;
  x: number;
  fTop: number;
  fBot: number;
  ra: string;
  rb: string;
  locked: boolean;
}

export interface HauntedItem {
  id: string;
  kind: string;
  f: number;
  x: number;
  room: string;
  taken: boolean;
}

export interface HauntedFloor {
  f: number;
  name: string;
  y: number;
  x0: number;
  x1: number;
  rooms: string[];
}

export interface HauntedHouse {
  seed: number;
  worldW: number;
  foyerRight: boolean;
  floors: HauntedFloor[];
  rooms: HauntedRoom[];
  doors: HauntedDoor[];
  stairs: HauntedStair[];
  items: HauntedItem[];
  exit: { f: number; x: number };
  digits: Record<ClueKind, number>;
  spawn: { f: number; x: number };
  ghostSpawn: { f: number; x: number };
  levelDef: HauntedLevelDef;
}

export interface AdjEntry {
  to: string;
  stair: string | null;
}

export type GhostWaypoint =
  | { t: "walk"; f: number; x: number }
  | { t: "stair"; id: string; to: 0 | 1 };

function must<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new Error(message);
  return value;
}

/** Legacy mulberry32: tiny deterministic 32-bit PRNG. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function codeOf(digits: Record<ClueKind, number>): string {
  return CLUE_KINDS.map((kind) => digits[kind]).join("");
}

export function roomAt(level: HauntedHouse, f: number, x: number): HauntedRoom {
  const floor = level.floors[f];
  if (!floor) return must(level.rooms[0], "house without rooms");
  for (const id of floor.rooms) {
    const room = level.rooms.find((candidate) => candidate.id === id);
    if (room && x >= room.x0 && x <= room.x1) return room;
  }
  const first = level.rooms.find((room) => room.id === floor.rooms[0]);
  const last = level.rooms.find((room) => room.id === floor.rooms[floor.rooms.length - 1]);
  return (x < floor.x0 ? first : last) ?? must(level.rooms[0], "house without rooms");
}

/*
 * Random house: 4 floors, rooms separated by doors, stairs between floors.
 * The basement hatch is locked; the brass key never spawns in the basement, so
 * every generated house is provably finishable. Level config drives room
 * counts, door/lamp chances and item placement.
 */
export function genLevel(cfg: HauntedLevelDef): HauntedHouse {
  const seed = (cfg.seed >>> 0) || 1;
  const rnd = mulberry32(seed);
  const ri = (a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));
  const pick = <T>(arr: readonly T[]): T => {
    const item = arr[Math.floor(rnd() * arr.length)];
    if (item === undefined) throw new Error("pick() from an empty list");
    return item;
  };
  const shuffle = <T>(arr: readonly T[]): T[] => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rnd() * (i + 1));
      const ai = a[i];
      const aj = a[j];
      if (ai === undefined || aj === undefined) continue;
      a[i] = aj;
      a[j] = ai;
    }
    return a;
  };

  const roomCfg = cfg.rooms;
  const defs = [
    { name: "Attic", types: ["Attic", "Storage", "Crawl Space"], n: Math.max(2, roomCfg.attic || 3) },
    { name: "Upper Floor", types: ["Bedroom", "Study", "Library", "Bathroom"], n: Math.max(3, roomCfg.upper || 4) },
    { name: "Ground Floor", types: ["Kitchen", "Dining", "Living Room", "Hall"], n: Math.max(3, roomCfg.ground || 4) },
    { name: "Basement", types: ["Cellar", "Boiler Room", "Wine Cellar"], n: Math.max(2, roomCfg.basement || 3) },
  ];
  const doorOpenChance = cfg.doors.openChance;
  const lampChance = cfg.lamps.startLitChance;
  const batteriesCount = Math.max(0, cfg.items.batteries | 0);
  const matchesCount = Math.max(0, cfg.items.matches | 0);
  const saltsCount = Math.max(0, cfg.items.salts | 0);
  const hasNote = cfg.hasNote !== false;
  const hasKey = cfg.hasKey !== false;

  const foyerRight = rnd() < 0.5;
  const rooms: HauntedRoom[] = [];
  const doors: HauntedDoor[] = [];
  const stairs: HauntedStair[] = [];
  const items: HauntedItem[] = [];
  const floors: HauntedFloor[] = [];
  let worldW = 0;

  defs.forEach((d, f) => {
    let types: string[] = [];
    for (let i = 0; i < d.n; i += 1) types.push(pick(d.types));
    if (f === 2) types = foyerRight ? types.concat("Foyer") : ["Foyer"].concat(types);
    let x = 40;
    const floorRooms: HauntedRoom[] = [];
    const ids: string[] = [];
    types.forEach((type, i) => {
      const w = ri(200, 270);
      const room: HauntedRoom = {
        id: `${f}:${i}`,
        f,
        i,
        x0: x,
        x1: x + w,
        type,
        sw: null,
        lampOn: false,
      };
      if (type === "Foyer" || rnd() < 0.55) room.sw = { x: x + ri(45, w - 45) };
      room.lampOn = type === "Foyer" ? true : rnd() < lampChance;
      rooms.push(room);
      floorRooms.push(room);
      ids.push(room.id);
      x += w;
    });
    floors.push({ f, name: d.name, y: FLOOR_Y[f] ?? 110, x0: 40, x1: x, rooms: ids });
    worldW = Math.max(worldW, x + 40);
    for (let i = 1; i < floorRooms.length; i += 1) {
      const room = floorRooms[i];
      if (!room) continue;
      doors.push({ id: `d${doors.length}`, f, x: room.x0, open: rnd() < doorOpenChance });
    }
  });

  const byId = new Map<string, HauntedRoom>(rooms.map((room) => [room.id, room]));
  const roomAtLocal = (f: number, x: number): HauntedRoom => {
    const floor = must(floors[f], `missing floor ${f}`);
    for (const id of floor.rooms) {
      const room = byId.get(id);
      if (room && x >= room.x0 && x <= room.x1) return room;
    }
    const first = byId.get(floor.rooms[0] ?? "");
    const last = byId.get(floor.rooms[floor.rooms.length - 1] ?? "");
    return (x < floor.x0 ? first : last) ?? must(rooms[0], "house without rooms");
  };

  for (let f = 0; f < 3; f += 1) {
    const fa = must(floors[f], `missing floor ${f}`);
    const fb = must(floors[f + 1], `missing floor ${f + 1}`);
    const span0 = Math.max(fa.x0, fb.x0) + 70;
    const span1 = Math.min(fa.x1, fb.x1) - 70;
    const n = rnd() < 0.35 ? 2 : 1;
    const placed: number[] = [];
    for (let k = 0; k < n; k += 1) {
      let sx: number | null = null;
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const cand = ri(span0, span1);
        const okDoor = doors.every(
          (d) =>
            (d.f !== f && d.f !== f + 1) ||
            (Math.abs(d.x - (cand - STAIR_HALF)) > 30 && Math.abs(d.x - (cand + STAIR_HALF)) > 30),
        );
        const okStair = placed.every((p) => Math.abs(p - cand) > 150);
        if (okDoor && okStair) {
          sx = cand;
          break;
        }
      }
      if (sx === null) sx = Math.round(span0 + ((span1 - span0) * (k + 1)) / (n + 1));
      placed.push(sx);
      const ra = roomAtLocal(f, sx + STAIR_HALF).id;
      const rb = roomAtLocal(f + 1, sx - STAIR_HALF).id;
      stairs.push({ id: `s${stairs.length}`, x: sx, fTop: f, fBot: f + 1, ra, rb, locked: f + 1 === 3 });
    }
  }

  const foyer = must(
    rooms.find((room) => room.type === "Foyer"),
    "generated house without a foyer",
  );
  const groundFloor = must(floors[2], "generated house without a ground floor");
  const exit = { f: 2, x: foyerRight ? groundFloor.x1 - 10 : 50 };
  /* Score-based placement: first fully-clear spot, else the least-bad one (no stacking). */
  const placeIn = (room: HauntedRoom, kind: string): void => {
    const obstacles: { x: number; r: number }[] = [];
    doors.forEach((door) => {
      if (door.f === room.f) obstacles.push({ x: door.x, r: 26 });
    });
    stairs.forEach((stair) => {
      if (stair.fTop === room.f || stair.fBot === room.f) {
        obstacles.push({ x: stair.x - STAIR_HALF, r: 30 }, { x: stair.x + STAIR_HALF, r: 30 });
      }
    });
    if (room.sw) obstacles.push({ x: room.sw.x, r: 22 });
    items.forEach((item) => {
      if (item.f === room.f) obstacles.push({ x: item.x, r: 34 });
    });
    const lo = room.x0 + 42;
    const hi = room.x1 - 42;
    let bestX = Math.round((lo + hi) / 2);
    let bestScore = -Infinity;
    for (let attempt = 0; attempt < 90; attempt += 1) {
      const cand = attempt === 0 ? Math.round((lo + hi) / 2) : ri(lo, hi);
      let score = Infinity;
      for (const obstacle of obstacles) {
        const distance = Math.abs(cand - obstacle.x) - obstacle.r;
        if (distance < score) score = distance;
      }
      if (score >= 0) {
        bestX = cand;
        break;
      }
      if (score > bestScore) {
        bestScore = score;
        bestX = cand;
      }
    }
    items.push({ id: `i${items.length}`, kind, f: room.f, x: bestX, room: room.id, taken: false });
  };

  const free = shuffle(rooms.filter((room) => room.type !== "Foyer"));
  CLUE_KINDS.forEach((kind, index) => {
    const room = free[index];
    if (room) placeIn(room, `clue-${kind}`);
  });
  let freeIndex = CLUE_KINDS.length;
  if (hasNote) {
    const room = free[freeIndex];
    if (room) {
      placeIn(room, "note");
      freeIndex += 1;
    }
  }
  if (hasKey) placeIn(pick(rooms.filter((room) => room.f !== 3)), "key");
  for (let k = 0; k < batteriesCount; k += 1) placeIn(pick(rooms), "battery");
  for (let k = 0; k < matchesCount; k += 1) placeIn(pick(rooms), "matches");
  for (let k = 0; k < saltsCount; k += 1) placeIn(pick(rooms.filter((room) => room.f === 3)), "salts");

  const digits: Record<ClueKind, number> = { books: 0, clock: 0, roses: 0, calendar: 0 };
  for (const kind of CLUE_KINDS) digits[kind] = ri(0, 9);

  const foyerCenter = (foyer.x0 + foyer.x1) / 2;
  const atticFloor = must(floors[0], "missing attic");
  const attic = atticFloor.rooms
    .map((id) => must(byId.get(id), `missing room ${id}`))
    .sort(
      (a, b) =>
        Math.abs((b.x0 + b.x1) / 2 - foyerCenter) - Math.abs((a.x0 + a.x1) / 2 - foyerCenter),
    )[0];
  const ghostRoom = must(attic, "attic without rooms");

  return {
    seed,
    worldW,
    foyerRight,
    floors,
    rooms,
    doors,
    stairs,
    items,
    exit,
    digits,
    spawn: { f: 2, x: Math.round(foyerCenter) },
    ghostSpawn: { f: 0, x: Math.round((ghostRoom.x0 + ghostRoom.x1) / 2) },
    levelDef: cfg,
  };
}

/** Room graph: doors connect neighbours, stairs connect two rooms across floors. */
export function buildAdj(level: HauntedHouse, ignoreLocks = false): Record<string, AdjEntry[]> {
  const adj: Record<string, AdjEntry[]> = {};
  level.rooms.forEach((room) => {
    adj[room.id] = [];
  });
  level.floors.forEach((floor) => {
    for (let i = 1; i < floor.rooms.length; i += 1) {
      const prev = floor.rooms[i - 1];
      const cur = floor.rooms[i];
      if (!prev || !cur) continue;
      adj[prev]?.push({ to: cur, stair: null });
      adj[cur]?.push({ to: prev, stair: null });
    }
  });
  level.stairs.forEach((stair) => {
    if (stair.locked && !ignoreLocks) return;
    adj[stair.ra]?.push({ to: stair.rb, stair: stair.id });
    adj[stair.rb]?.push({ to: stair.ra, stair: stair.id });
  });
  return adj;
}

/** Rooms reachable from `from`. */
export function reachableRooms(adj: Record<string, AdjEntry[]>, from: string): Set<string> {
  const seen = new Set<string>([from]);
  const queue: string[] = [from];
  for (let i = 0; i < queue.length; i += 1) {
    const cur = queue[i];
    if (cur === undefined) continue;
    for (const edge of adj[cur] ?? []) {
      if (seen.has(edge.to)) continue;
      seen.add(edge.to);
      queue.push(edge.to);
    }
  }
  return seen;
}

/** Shortest room path, or null when unreachable. */
export function shortestPath(
  adj: Record<string, AdjEntry[]>,
  from: string,
  to: string,
): string[] | null {
  const prev = new Map<string, string | null>([[from, null]]);
  const queue: string[] = [from];
  for (let i = 0; i < queue.length; i += 1) {
    const cur = queue[i];
    if (cur === undefined) continue;
    if (cur === to) break;
    for (const edge of adj[cur] ?? []) {
      if (prev.has(edge.to)) continue;
      prev.set(edge.to, cur);
      queue.push(edge.to);
    }
  }
  if (!prev.has(to)) return null;
  const path: string[] = [];
  let cur: string | null = to;
  while (cur !== null) {
    path.push(cur);
    cur = prev.get(cur) ?? null;
  }
  return path.reverse();
}

/**
 * A house is finishable when the key is reachable without the locked basement
 * hatch and every room is reachable once the hatch is open.
 */
export function isSolvable(level: HauntedHouse): boolean {
  const foyer = level.rooms.find((room) => room.type === "Foyer");
  if (!foyer) return false;
  const key = level.items.find((item) => item.kind === "key");
  const reachLocked = reachableRooms(buildAdj(level, false), foyer.id);
  if (key && !reachLocked.has(key.room)) return false;
  const reachAll = reachableRooms(buildAdj(level, true), foyer.id);
  return level.rooms.every((room) => reachAll.has(room.id));
}

/** Retries seeds until the generated house is solvable (legacy behaviour). */
export function makeLevel(def: HauntedLevelDef): HauntedHouse {
  let seed = (def.seed >>> 0) || 1;
  let level = genLevel({ ...def, seed });
  for (let i = 0; i < 30 && !isSolvable(level); i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    level = genLevel({ ...def, seed });
  }
  return level;
}

/** Turns a room path into ghost waypoints (walk / stair). */
export function ghostWaypoints(level: HauntedHouse, path: readonly string[]): GhostWaypoint[] {
  const byId = new Map<string, HauntedRoom>(level.rooms.map((room) => [room.id, room]));
  const stairById = new Map<string, HauntedStair>(level.stairs.map((stair) => [stair.id, stair]));
  const adj = buildAdj(level, true);
  const waypoints: GhostWaypoint[] = [];
  for (let k = 1; k < path.length; k += 1) {
    const a = byId.get(path[k - 1] ?? "");
    const b = byId.get(path[k] ?? "");
    if (!a || !b) continue;
    const edge = (adj[a.id] ?? []).find((entry) => entry.to === b.id);
    if (!edge) continue;
    if (!edge.stair) {
      waypoints.push({ t: "walk", f: a.f, x: Math.round((b.x0 + b.x1) / 2) });
    } else {
      const stair = stairById.get(edge.stair);
      if (!stair) continue;
      const up = a.f === stair.fBot;
      waypoints.push({ t: "walk", f: a.f, x: stair.x + (up ? -STAIR_HALF : STAIR_HALF) });
      waypoints.push({ t: "stair", id: stair.id, to: up ? 1 : 0 });
    }
  }
  return waypoints;
}
