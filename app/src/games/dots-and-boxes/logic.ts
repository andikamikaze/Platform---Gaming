/*
 * Pure Dots and Boxes rules, setup and bot, ported from Gaming/dots-and-boxes.js.
 * No Phaser, no DOM: the scene, the campaign and the tests all reuse this file.
 *
 * A board is a square grid of dots (size x size boxes). Edges are keyed
 * "h-<row>-<col>" (horizontal, from dot row,col to row,col+1) and
 * "v-<row>-<col>" (vertical, from dot row,col to row+1,col).
 */

export type Seat = 1 | 2;
export type EdgeOwner = 0 | Seat;
export type BoxOwner = 0 | Seat;

export type DotsObjective =
  | { type: "win" }
  | { type: "winBy"; n: number }
  | { type: "minScore"; n: number };

/** The level fields the rules need (levels.ts extends this with name etc.). */
export interface DotsSetup {
  size: number;
  turn: "p" | "b" | "r";
  objective: DotsObjective;
  preEdges?: readonly (readonly [string, Seat])[];
  preBoxes?: readonly (readonly [number, number, Seat])[];
}

export interface BoardState {
  size: number;
  edges: Record<string, EdgeOwner>;
  /** Row-major, size * size. */
  boxes: BoxOwner[];
  scores: [number, number];
  claimed: number;
  turn: Seat;
  over: boolean;
  last: string | null;
}

export interface PlayResult {
  state: BoardState;
  gained: number;
  /** Box indexes claimed by this move, for effects. */
  claimedBoxes: number[];
}

export interface EdgeRef {
  kind: "h" | "v";
  row: number;
  col: number;
}

export const MIN_BOARD_SIZE = 3;
export const MAX_BOARD_SIZE = 6;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function edgeKey(kind: "h" | "v", row: number, col: number): string {
  return `${kind}-${row}-${col}`;
}

export function parseEdge(key: string): EdgeRef | null {
  const parts = key.split("-");
  if (parts.length !== 3) return null;
  const [kind, rowText, colText] = parts;
  if (kind !== "h" && kind !== "v") return null;
  const row = Number(rowText);
  const col = Number(colText);
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0) return null;
  return { kind, row, col };
}

/** True when the key exists on a board of this size. */
export function isValidEdge(size: number, key: string): boolean {
  const edge = parseEdge(key);
  if (!edge) return false;
  if (edge.kind === "h") return edge.row <= size && edge.col < size;
  return edge.row < size && edge.col <= size;
}

/** Legacy KEYS order: all horizontal edges, then all vertical edges. */
export function allEdgeKeys(size: number): string[] {
  const keys: string[] = [];
  for (let row = 0; row <= size; row += 1) {
    for (let col = 0; col < size; col += 1) keys.push(edgeKey("h", row, col));
  }
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col <= size; col += 1) keys.push(edgeKey("v", row, col));
  }
  return keys;
}

export function emptyEdges(size: number): Record<string, EdgeOwner> {
  const edges: Record<string, EdgeOwner> = {};
  for (const key of allEdgeKeys(size)) edges[key] = 0;
  return edges;
}

export function boxIndex(size: number, row: number, col: number): number {
  return row * size + col;
}

export function boxEdges(_size: number, row: number, col: number): string[] {
  return [
    edgeKey("h", row, col),
    edgeKey("h", row + 1, col),
    edgeKey("v", row, col),
    edgeKey("v", row, col + 1),
  ];
}

/** Boxes touching an edge (one or two). */
export function adjacentBoxes(size: number, key: string): Array<[number, number]> {
  const edge = parseEdge(key);
  if (!edge) return [];
  const out: Array<[number, number]> = [];
  if (edge.kind === "h") {
    if (edge.row > 0) out.push([edge.row - 1, edge.col]);
    if (edge.row < size) out.push([edge.row, edge.col]);
  } else {
    if (edge.col > 0) out.push([edge.row, edge.col - 1]);
    if (edge.col < size) out.push([edge.row, edge.col]);
  }
  return out;
}

export function scoreOf(state: BoardState, seat: Seat): number {
  return seat === 1 ? state.scores[0] : state.scores[1];
}

function addScore(scores: [number, number], seat: Seat): void {
  if (seat === 1) scores[0] += 1;
  else scores[1] += 1;
}

export function cloneState(state: BoardState): BoardState {
  return {
    size: state.size,
    edges: { ...state.edges },
    boxes: state.boxes.slice(),
    scores: [state.scores[0], state.scores[1]],
    claimed: state.claimed,
    turn: state.turn,
    over: state.over,
    last: state.last,
  };
}

/** Resolves the legacy turn field: p = player, b = bot, r = random. */
export function resolveStarter(turn: DotsSetup["turn"], random: () => number): Seat {
  if (turn === "p") return 1;
  if (turn === "b") return 2;
  return random() < 0.5 ? 1 : 2;
}

function inBox(size: number, row: number, col: number): boolean {
  return Number.isInteger(row) && Number.isInteger(col) && row >= 0 && col >= 0 && row < size && col < size;
}

/**
 * Legacy freshStateFromLevel: pre-claimed boxes force their four edges, loose
 * pre-edges fill only empty slots, then any box completed by those edges is
 * claimed (majority owner, ties to seat 2).
 */
export function applySetup(setup: DotsSetup, starter: Seat): BoardState {
  const size = clamp(Math.trunc(setup.size) || 4, MIN_BOARD_SIZE, MAX_BOARD_SIZE);
  const edges = emptyEdges(size);
  const boxes: BoxOwner[] = new Array<BoxOwner>(size * size).fill(0);
  const scores: [number, number] = [0, 0];
  let claimed = 0;

  for (const entry of setup.preBoxes ?? []) {
    const row = Number(entry[0]);
    const col = Number(entry[1]);
    const seat: Seat = Number(entry[2]) === 2 ? 2 : 1;
    if (!inBox(size, row, col)) continue;
    const index = boxIndex(size, row, col);
    if (boxes[index]) continue;
    for (const key of boxEdges(size, row, col)) edges[key] = seat;
    boxes[index] = seat;
    addScore(scores, seat);
    claimed += 1;
  }

  for (const entry of setup.preEdges ?? []) {
    const key = String(entry[0]);
    const seat: Seat = Number(entry[1]) === 2 ? 2 : 1;
    if (!(key in edges)) continue;
    if (edges[key]) continue;
    edges[key] = seat;
  }

  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const index = boxIndex(size, row, col);
      if (boxes[index]) continue;
      const around = boxEdges(size, row, col);
      if (!around.every((key) => edges[key])) continue;
      let first = 0;
      let second = 0;
      for (const key of around) {
        if (edges[key] === 1) first += 1;
        else if (edges[key] === 2) second += 1;
      }
      const owner: Seat = first > second ? 1 : 2;
      boxes[index] = owner;
      addScore(scores, owner);
      claimed += 1;
    }
  }

  return {
    size,
    edges,
    boxes,
    scores,
    claimed,
    turn: starter,
    over: claimed >= size * size,
    last: null,
  };
}

export function sideCount(state: BoardState, row: number, col: number): number {
  return boxEdges(state.size, row, col).reduce((count, key) => count + (state.edges[key] ? 1 : 0), 0);
}

/** Boxes this edge would complete right now. */
export function gainOf(state: BoardState, key: string): number {
  return adjacentBoxes(state.size, key).reduce((gain, [row, col]) => {
    const index = boxIndex(state.size, row, col);
    if ((state.boxes[index] ?? 0) !== 0) return gain;
    return gain + (sideCount(state, row, col) === 3 ? 1 : 0);
  }, 0);
}

/** True when drawing this edge hands the opponent a third side of a box. */
export function givesThird(state: BoardState, key: string): boolean {
  return adjacentBoxes(state.size, key).some(([row, col]) => {
    const index = boxIndex(state.size, row, col);
    return (state.boxes[index] ?? 0) === 0 && sideCount(state, row, col) === 2;
  });
}

export function freeKeys(state: BoardState): string[] {
  return Object.keys(state.edges).filter((key) => !state.edges[key]);
}

/**
 * Legacy playEdge: draw an edge for a seat, claim completed boxes, keep the
 * turn after a claim and pass it otherwise. Returns null for an illegal move.
 */
export function playEdge(state: BoardState, key: string, seat: Seat): PlayResult | null {
  if (state.over || state.turn !== seat) return null;
  if (!(key in state.edges) || state.edges[key]) return null;

  const next = cloneState(state);
  next.edges[key] = seat;
  const claimedBoxes: number[] = [];
  for (const [row, col] of adjacentBoxes(next.size, key)) {
    const index = boxIndex(next.size, row, col);
    if ((next.boxes[index] ?? 0) !== 0) continue;
    if (!boxEdges(next.size, row, col).every((edge) => next.edges[edge])) continue;
    next.boxes[index] = seat;
    addScore(next.scores, seat);
    claimedBoxes.push(index);
  }
  const gained = claimedBoxes.length;
  next.claimed += gained;
  next.last = key;
  if (next.claimed >= next.size * next.size) next.over = true;
  else if (gained === 0) next.turn = seat === 1 ? 2 : 1;
  return { state: next, gained, claimedBoxes };
}

export function meetsObjective(objective: DotsObjective, state: BoardState, seat: Seat = 1): boolean {
  const you = scoreOf(state, seat);
  const them = scoreOf(state, seat === 1 ? 2 : 1);
  if (objective.type === "winBy") return you - them >= Math.max(1, objective.n);
  if (objective.type === "minScore") return you >= Math.max(1, objective.n) && you > them;
  return you > them;
}

/**
 * Solvability for a vs-bot position: the objective is still reachable when
 * the player claims every remaining box (the best possible outcome).
 */
export function objectiveReachable(objective: DotsObjective, state: BoardState, seat: Seat = 1): boolean {
  if (state.over) return meetsObjective(objective, state, seat);
  const you = scoreOf(state, seat);
  const them = scoreOf(state, seat === 1 ? 2 : 1);
  const remaining = state.size * state.size - state.claimed;
  const bestYou = you + remaining;
  if (objective.type === "winBy") return bestYou - them >= Math.max(1, objective.n);
  if (objective.type === "minScore") return bestYou >= Math.max(1, objective.n) && bestYou > them;
  return bestYou > them;
}

export function objectiveText(objective: DotsObjective): string {
  if (objective.type === "winBy") return `Win by ${objective.n}+ boxes`;
  if (objective.type === "minScore") return `Score at least ${objective.n} boxes`;
  return "Win the round";
}

export function objectiveLabel(objective: DotsObjective): string {
  if (objective.type === "winBy") return `Win by ${objective.n}+`;
  if (objective.type === "minScore") return `${objective.n}+ boxes`;
  return "Win";
}

/* ------------------------------- seeded RNG ------------------------------- */

/** Legacy seededRand (mulberry-style), used by the endless generator. */
export function seededRandom(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state += 0x6d2b79f5;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable mix for per-level/per-attempt seeds. */
export function mixSeed(first: number, second: number): number {
  let hash = (Math.imul(first >>> 0, 374761393) + Math.imul(second >>> 0, 668265263)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0;
  return (hash ^ (hash >>> 16)) >>> 0;
}

/* ---------------------------------- bot ----------------------------------- */

/**
 * Legacy pickMove: with `dumbRate` chance play a random edge, otherwise take
 * a box, otherwise prefer an edge that does not give away a third side.
 */
export function pickMove(state: BoardState, dumbRate: number, random: () => number): string | null {
  const free = freeKeys(state);
  if (free.length === 0) return null;
  if (random() < dumbRate) return free[Math.floor(random() * free.length)] ?? null;

  let best: string | null = null;
  let bestGain = 0;
  for (const key of free) {
    const gain = gainOf(state, key);
    if (gain > bestGain) {
      bestGain = gain;
      best = key;
    }
  }
  if (best) return best;

  const safe = free.filter((key) => !givesThird(state, key));
  const pool = safe.length > 0 ? safe : free;
  return pool[Math.floor(random() * pool.length)] ?? null;
}
