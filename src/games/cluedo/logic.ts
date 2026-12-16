/*
 * Pure Cluedo rules and mansion board data: 9 rooms with doors on a corridor
 * grid, dice-reachability (BFS), secret passages, card deck and refutation
 * order. No Phaser, no DOM: shared by the scene, the session and unit tests.
 */

export type RandomFn = () => number;

export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: RandomFn): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = tmp;
  }
  return copy;
}

/* ---------------------------------- cards --------------------------------- */

export const SUSPECTS = [
  { id: "scarlett", name: "Miss Scarlett", color: "red" },
  { id: "mustard", name: "Colonel Mustard", color: "mustard" },
  { id: "white", name: "Mrs White", color: "white" },
  { id: "green", name: "Reverend Green", color: "green" },
  { id: "peacock", name: "Mrs Peacock", color: "peacock" },
  { id: "plum", name: "Professor Plum", color: "plum" },
] as const;
export type SuspectId = (typeof SUSPECTS)[number]["id"];

export const WEAPONS = [
  { id: "candlestick", name: "Candlestick" },
  { id: "dagger", name: "Dagger" },
  { id: "lead-pipe", name: "Lead Pipe" },
  { id: "revolver", name: "Revolver" },
  { id: "rope", name: "Rope" },
  { id: "wrench", name: "Wrench" },
] as const;
export type WeaponId = (typeof WEAPONS)[number]["id"];

export type CardCategory = "suspect" | "weapon" | "room";

export interface CardRef {
  id: string;
  category: CardCategory;
  name: string;
}

export const ALL_CARDS: readonly CardRef[] = [
  ...SUSPECTS.map((s) => ({ id: `suspect:${s.id}`, category: "suspect" as const, name: s.name })),
  ...WEAPONS.map((w) => ({ id: `weapon:${w.id}`, category: "weapon" as const, name: w.name })),
];

export function cardById(id: string): CardRef | null {
  if (id.startsWith("room:")) {
    const room = ROOMS.find((r) => r.id === id.slice(5));
    return room ? { id, category: "room", name: room.name } : null;
  }
  return ALL_CARDS.find((c) => c.id === id) ?? null;
}

export function suspectCard(id: SuspectId): string {
  return `suspect:${id}`;
}
export function weaponCard(id: WeaponId): string {
  return `weapon:${id}`;
}
export function roomCard(id: string): string {
  return `room:${id}`;
}

/* ---------------------------------- board --------------------------------- */

export const GRID_W = 18;
export const GRID_H = 13;

export interface RoomDef {
  id: string;
  name: string;
  /** Top-left cell and size in grid units. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export const ROOMS: readonly RoomDef[] = [
  { id: "study", name: "Study", x: 0, y: 0, w: 4, h: 3 },
  { id: "hall", name: "Hall", x: 7, y: 0, w: 4, h: 3 },
  { id: "lounge", name: "Lounge", x: 14, y: 0, w: 4, h: 3 },
  { id: "library", name: "Library", x: 0, y: 5, w: 4, h: 3 },
  { id: "billiard-room", name: "Billiard Room", x: 7, y: 5, w: 4, h: 3 },
  { id: "dining-room", name: "Dining Room", x: 14, y: 5, w: 4, h: 3 },
  { id: "conservatory", name: "Conservatory", x: 0, y: 10, w: 4, h: 3 },
  { id: "ballroom", name: "Ballroom", x: 7, y: 10, w: 4, h: 3 },
  { id: "kitchen", name: "Kitchen", x: 14, y: 10, w: 4, h: 3 },
];

export const ALL_ROOM_CARDS: readonly CardRef[] = ROOMS.map((r) => ({
  id: roomCard(r.id),
  category: "room" as const,
  name: r.name,
}));

export const ALL_GAME_CARDS: readonly CardRef[] = [...ALL_CARDS, ...ALL_ROOM_CARDS];

/** [roomCell, corridorCell] door connections (grammar of the graph). */
export const DOORS: readonly (readonly [readonly [number, number], readonly [number, number]])[] = [
  [[3, 1], [4, 1]], [[1, 2], [1, 3]],       // Study
  [[7, 1], [6, 1]], [[10, 2], [10, 3]],     // Hall
  [[14, 1], [13, 1]], [[16, 2], [16, 3]],   // Lounge
  [[3, 6], [4, 6]], [[1, 7], [1, 8]],       // Library
  [[7, 6], [6, 6]], [[10, 7], [10, 8]],     // Billiard Room
  [[14, 6], [13, 6]], [[16, 7], [16, 8]],   // Dining Room
  [[3, 11], [4, 11]], [[1, 10], [1, 9]],    // Conservatory
  [[7, 11], [6, 11]], [[10, 10], [10, 9]],  // Ballroom
  [[14, 11], [13, 11]], [[16, 10], [16, 9]],// Kitchen
];

export const SECRET_PASSAGES: Readonly<Record<string, string>> = {
  kitchen: "study",
  study: "kitchen",
  conservatory: "lounge",
  lounge: "conservatory",
};

export const START_CELLS: Readonly<Record<SuspectId, readonly [number, number]>> = {
  scarlett: [5, 3],
  mustard: [12, 3],
  white: [5, 9],
  green: [12, 9],
  peacock: [4, 4],
  plum: [13, 8],
};

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function roomAt(x: number, y: number): RoomDef | null {
  return (
    ROOMS.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? null
  );
}

export function roomById(id: string): RoomDef | null {
  return ROOMS.find((r) => r.id === id) ?? null;
}

export function isDoorRoomCell(x: number, y: number): boolean {
  return DOORS.some(([roomCell]) => roomCell[0] === x && roomCell[1] === y);
}

const DOOR_LINKS = new Set<string>();
for (const [roomCell, corridorCell] of DOORS) {
  DOOR_LINKS.add(`${cellKey(roomCell[0], roomCell[1])}|${cellKey(corridorCell[0], corridorCell[1])}`);
  DOOR_LINKS.add(`${cellKey(corridorCell[0], corridorCell[1])}|${cellKey(roomCell[0], roomCell[1])}`);
}

/** Adjacency respecting doors: corridor-corridor free, room entry only via doors, room interior free. */
export function neighbors(x: number, y: number): { x: number; y: number }[] {
  const result: { x: number; y: number }[] = [];
  const roomHere = roomAt(x, y);
  const dirs: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dx, dy] of dirs) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= GRID_W || ny >= GRID_H) continue;
    const roomThere = roomAt(nx, ny);
    if (roomHere && roomThere) {
      if (roomHere.id === roomThere.id) result.push({ x: nx, y: ny });
      continue;
    }
    if (!roomHere && !roomThere) {
      result.push({ x: nx, y: ny });
      continue;
    }
    // Crossing the room boundary requires a door link.
    if (DOOR_LINKS.has(`${cellKey(x, y)}|${cellKey(nx, ny)}`)) {
      result.push({ x: nx, y: ny });
    }
  }
  return result;
}

/**
 * Cells reachable with exactly the dice budget: BFS levels, never revisiting
 * a cell, blocked cells (other tokens in corridors) impassable, and entering
 * a room ends movement (room cells are terminal).
 */
export function reachableCells(
  start: { x: number; y: number },
  steps: number,
  blocked: ReadonlySet<string>,
): Map<string, { x: number; y: number; dist: number }> {
  const reached = new Map<string, { x: number; y: number; dist: number }>();
  const visited = new Set<string>([cellKey(start.x, start.y)]);
  let frontier = [start];
  // A token that starts inside a room (moved by a suggestion) may walk the
  // room interior to any door; entering any other room still ends the move.
  const startRoomId = roomAt(start.x, start.y)?.id;
  for (let dist = 1; dist <= steps; dist += 1) {
    const next: { x: number; y: number }[] = [];
    for (const cell of frontier) {
      for (const n of neighbors(cell.x, cell.y)) {
        const key = cellKey(n.x, n.y);
        if (visited.has(key)) continue;
        visited.add(key);
        const room = roomAt(n.x, n.y);
        if (blocked.has(key) && !room) continue;
        reached.set(key, { x: n.x, y: n.y, dist });
        if (!room || room.id === startRoomId) next.push(n);
      }
    }
    frontier = next;
    if (frontier.length === 0) break;
  }
  return reached;
}

/** Distance (shortest path) to the nearest room cell, for bot movement. */
export function distanceToRoom(
  start: { x: number; y: number },
  blocked: ReadonlySet<string>,
): number {
  const visited = new Set<string>([cellKey(start.x, start.y)]);
  let frontier = [start];
  for (let dist = 1; dist <= GRID_W + GRID_H; dist += 1) {
    const next: { x: number; y: number }[] = [];
    for (const cell of frontier) {
      for (const n of neighbors(cell.x, cell.y)) {
        const key = cellKey(n.x, n.y);
        if (visited.has(key)) continue;
        visited.add(key);
        if (roomAt(n.x, n.y) && !(cell.x === start.x && cell.y === start.y && roomAt(cell.x, cell.y))) {
          // Entering a different room than the start counts as reaching one;
          // starting inside a room means distance 0 handled by the caller.
          if (roomAt(start.x, start.y)?.id !== roomAt(n.x, n.y)?.id) return dist;
        }
        if (blocked.has(key) && !roomAt(n.x, n.y)) continue;
        next.push(n);
      }
    }
    frontier = next;
    if (frontier.length === 0) break;
  }
  return 999;
}

export function rollDice(rng: RandomFn): { d1: number; d2: number; total: number } {
  const d1 = 1 + Math.floor(rng() * 6);
  const d2 = 1 + Math.floor(rng() * 6);
  return { d1, d2, total: d1 + d2 };
}

/** Clockwise refutation order: every other seat after the suggester. */
export function refutationOrder(seatCount: number, suggester: number): number[] {
  const order: number[] = [];
  for (let i = 1; i < seatCount; i += 1) {
    order.push((suggester + i) % seatCount);
  }
  return order;
}

/** First cell well inside a room (for suggested-token placement). */
export function roomCenter(roomId: string): { x: number; y: number } {
  const room = roomById(roomId);
  if (!room) return { x: 0, y: 0 };
  return { x: room.x + Math.floor(room.w / 2), y: room.y + Math.floor(room.h / 2) };
}

export interface DeductionSets {
  suspect: Set<string>;
  weapon: Set<string>;
  room: Set<string>;
}

/**
 * What a player can still believe: every card not in their hand, minus cards
 * shown to them; a suggestion nobody could refute pins all three named
 * cards to the case file (or their own hand, already excluded).
 */
export function possibleCards(
  handIds: ReadonlySet<string>,
  shownToMe: ReadonlySet<string>,
  unrefuted: readonly { suspect: string; weapon: string; room: string }[],
): DeductionSets {
  const sets: DeductionSets = { suspect: new Set(), weapon: new Set(), room: new Set() };
  for (const card of ALL_GAME_CARDS) {
    if (handIds.has(card.id) || shownToMe.has(card.id)) continue;
    sets[card.category].add(card.id);
  }
  for (const suggestion of unrefuted) {
    sets.suspect = intersect(sets.suspect, new Set([suggestion.suspect]));
    sets.weapon = intersect(sets.weapon, new Set([suggestion.weapon]));
    sets.room = intersect(sets.room, new Set([suggestion.room]));
  }
  return sets;
}

function intersect(a: Set<string>, b: Set<string>): Set<string> {
  return new Set([...a].filter((v) => b.has(v)));
}
