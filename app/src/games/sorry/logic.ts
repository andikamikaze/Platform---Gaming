/*
 * Pure Sorry! rules, board geometry, card deck, AI and level helpers, ported
 * from Gaming/sorry.js. No Phaser, no DOM: shared by the scene, the campaign
 * validator and the unit tests.
 *
 * Pawn positions use the legacy encoding:
 *   -1      in the pen
 *   0..39   on the shared loop, relative to the seat's start cell
 *   40..41  on the seat's home branch
 *   42      home (finished)
 */

export const CELL = 36;
export const BOARD_COLS = 13;
export const BOARD_ROWS = 9;
export const BOARD_WIDTH = BOARD_COLS * CELL;
export const BOARD_HEIGHT = BOARD_ROWS * CELL;

export const LOOP_LENGTH = 40;
export const HOME_PROGRESS = 42;
export const PAWNS_PER_SEAT = 3;

export type Seat = 0 | 1 | 2 | 3;
export type RandomFn = () => number;
export type CellCoord = readonly [number, number];

/** Every seat a room may use; the campaign only fills seats 0 and 1. */
export const SEATS: readonly Seat[] = [0, 1, 2, 3];

export function isSeat(value: number): value is Seat {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

/** Next seat in a rotation, skipping seats that are not in `seats`. */
export function nextSeat(seat: Seat, seats: readonly Seat[] = SEATS): Seat {
  const ring = seats.length > 0 ? seats : SEATS;
  const index = ring.indexOf(seat);
  if (index < 0) return ring[0] ?? 0;
  return ring[(index + 1) % ring.length] ?? ring[0] ?? 0;
}

export interface Point {
  x: number;
  y: number;
}

export const SEAT_LABELS: readonly [string, string, string, string] = ["Red", "Blue", "Green", "Gold"];

/** Track index where each seat's start cell sits (10 cells apart). */
export const SEAT_START: readonly [number, number, number, number] = [0, 20, 10, 30];

/** CSS colours of the board, one entry per seat. */
export const SEAT_CSS_COLORS: readonly [string, string, string, string] = [
  "#ef4444",
  "#3b82f6",
  "#22c55e",
  "#eab308",
];
export const SEAT_PALE_CSS: readonly [string, string, string, string] = [
  "#fee2e2",
  "#dbeafe",
  "#dcfce7",
  "#fef9c3",
];
export const SEAT_DARK_CSS: readonly [string, string, string, string] = [
  "#b91c1c",
  "#1d4ed8",
  "#15803d",
  "#a16207",
];

/* ------------------------------- geometry --------------------------------- */

function buildLoop(): CellCoord[] {
  const loop: CellCoord[] = [];
  for (let column = 0; column <= 12; column += 1) loop.push([column, 8]);
  for (let row = 7; row >= 1; row -= 1) loop.push([12, row]);
  for (let column = 12; column >= 0; column -= 1) loop.push([column, 0]);
  for (let row = 1; row <= 7; row += 1) loop.push([0, row]);
  return loop;
}

/** 40 shared track cells, same order as the legacy LOOP table. */
export const LOOP: readonly CellCoord[] = buildLoop();

/** Three home-branch cells per seat, walked toward the flag. */
export const BRANCH: readonly (readonly CellCoord[])[] = [
  [[1, 7], [2, 7], [3, 7]],
  [[11, 1], [10, 1], [9, 1]],
  [[11, 7], [10, 7], [9, 7]],
  [[1, 1], [2, 1], [3, 1]],
];

/** Pen parking spots in board pixels. */
export const PEN: readonly (readonly Point[])[] = [
  [
    { x: 150, y: 234 },
    { x: 210, y: 234 },
    { x: 270, y: 234 },
  ],
  [
    { x: 198, y: 90 },
    { x: 258, y: 90 },
    { x: 318, y: 90 },
  ],
  [
    { x: 330, y: 234 },
    { x: 366, y: 234 },
    { x: 402, y: 234 },
  ],
  [
    { x: 66, y: 90 },
    { x: 102, y: 90 },
    { x: 138, y: 90 },
  ],
];

/** Offsets of the three home slots around the flag cell. */
export const HOME_SLOT_OFFSETS: readonly (readonly [number, number])[] = [
  [-11, -9],
  [11, -9],
  [0, 10],
];

export function trackCell(seat: Seat, progress: number): number {
  return (SEAT_START[seat] + progress) % LOOP_LENGTH;
}

export function homeSlot(seat: Seat, pawn: number): Point {
  const cell = BRANCH[seat]?.[2] ?? [0, 0];
  const offset = HOME_SLOT_OFFSETS[pawn] ?? [0, 0];
  return {
    x: cell[0] * CELL + CELL / 2 + offset[0],
    y: cell[1] * CELL + CELL / 2 + offset[1],
  };
}

/** Board-pixel point for one pawn, before stacking offsets. */
export function progressPos(seat: Seat, pawn: number, progress: number): Point {
  if (progress === -1) return PEN[seat]?.[pawn] ?? { x: 0, y: 0 };
  if (progress >= HOME_PROGRESS) return homeSlot(seat, pawn);
  if (progress <= 39) {
    const coord = LOOP[trackCell(seat, progress)] ?? [0, 0];
    return { x: coord[0] * CELL + CELL / 2, y: coord[1] * CELL + CELL / 2 };
  }
  const coord = BRANCH[seat]?.[progress - 40] ?? [0, 0];
  return { x: coord[0] * CELL + CELL / 2, y: coord[1] * CELL + CELL / 2 };
}

/** Stacking key: pawns sharing a cell fan out around it. */
export function locationKey(seat: Seat, pawn: number, progress: number): string {
  if (progress === -1 || progress >= HOME_PROGRESS) return `u${seat}-${pawn}`;
  if (progress <= 39) return `L${trackCell(seat, progress)}`;
  return `B${seat}-${progress}`;
}

/** Fans out pawns that share a cell, same radii as the legacy renderer. */
export function stackOffsets(count: number): Point[] {
  if (count <= 1) return [{ x: 0, y: 0 }];
  const radius = count === 2 ? 8 : 10;
  const out: Point[] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    out.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
  }
  return out;
}

/* --------------------------------- cards ---------------------------------- */

export type SorryCard =
  | { t: "n"; v: number }
  | { t: "swipe" }
  | { t: "sorry" }
  | { t: "split" };

export function cardName(card: SorryCard): string {
  if (card.t === "n") return `Move ${card.v}`;
  if (card.t === "swipe") return "Swipe";
  if (card.t === "sorry") return "Sorry";
  return "Split";
}

export function cardHint(card: SorryCard): string {
  if (card.t === "n") {
    return `Advance one pawn ${card.v} step${card.v === 1 ? "" : "s"}. From the pen, step 1 enters the track.`;
  }
  if (card.t === "swipe") return "Swap one of your track pawns with the nearest foe pawn.";
  if (card.t === "sorry") return "Send one foe pawn on the board back to its pen.";
  return "Split 4 steps between pawns: 1+3 or 2+2 (the same pawn may take both).";
}

/** Step values a deck can produce, used by the fairness check. */
export function deckSteps(deck: readonly SorryCard[]): number[] {
  const steps = new Set<number>();
  for (const card of deck) {
    if (card.t === "n") steps.add(card.v);
    else if (card.t === "split") {
      steps.add(1);
      steps.add(2);
      steps.add(3);
    }
  }
  return [...steps].sort((a, b) => a - b);
}

/* --------------------------------- rules ---------------------------------- */

/**
 * Step-by-step progress path. Overshooting the flag bounces back
 * (41 + 2 -> 42, 41), exactly like the legacy board.
 */
export function movePath(position: number, amount: number): number[] {
  const path: number[] = [];
  let pos = position;
  let steps = Math.max(0, Math.floor(amount));
  if (pos >= HOME_PROGRESS) return path;
  if (pos === -1) {
    path.push(0);
    pos = 0;
    steps -= 1;
  }
  if (steps <= 0) return path;
  const target = pos + steps;
  const end = target <= HOME_PROGRESS ? target : 2 * HOME_PROGRESS - target;
  for (let value = pos + 1; value <= Math.min(target, HOME_PROGRESS); value += 1) path.push(value);
  if (target > HOME_PROGRESS) {
    for (let value = HOME_PROGRESS - 1; value >= end; value -= 1) path.push(value);
  }
  return path;
}

/**
 * Fairness BFS from the legacy validator: can a pawn starting at `start`
 * reach home using only the step values the deck can produce?
 */
export function reachable(start: number, steps: readonly number[]): boolean {
  const seen = new Set<number>([start]);
  const queue: number[] = [start];
  while (queue.length > 0) {
    const pos = queue.shift();
    if (pos === undefined) continue;
    for (const amount of steps) {
      const next = pos === -1 ? amount - 1 : pos + amount <= HOME_PROGRESS ? pos + amount : 2 * HOME_PROGRESS - (pos + amount);
      if (next === HOME_PROGRESS) return true;
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}

export function isPawnOnBoard(progress: number): boolean {
  return progress >= 0 && progress <= 41;
}

export function hasLoopPawns(pawns: readonly number[]): boolean {
  return pawns.some((progress) => progress >= 0 && progress <= 39);
}

export function isWin(pawns: readonly number[]): boolean {
  return pawns.every((progress) => progress === HOME_PROGRESS);
}

export function homeCount(pawns: readonly number[]): number {
  return pawns.filter((progress) => progress === HOME_PROGRESS).length;
}

/** Nearest rival pawn on the loop across every other seat, by circular distance. */
export function nearestRival(
  pawns: readonly number[][],
  seat: Seat,
  pawn: number,
): { seat: Seat; pi: number } | null {
  const position = pawns[seat]?.[pawn] ?? -1;
  if (position < 0 || position > 39) return null;
  const mine = trackCell(seat, position);
  let best: { seat: Seat; pi: number } | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let otherSeat = 0; otherSeat < pawns.length; otherSeat += 1) {
    if (otherSeat === seat || !isSeat(otherSeat)) continue;
    const foe = pawns[otherSeat] ?? [];
    for (let index = 0; index < PAWNS_PER_SEAT; index += 1) {
      const other = foe[index] ?? -1;
      if (other < 0 || other > 39) continue;
      const abs = trackCell(otherSeat, other);
      const distance = Math.min(
        (mine - abs + LOOP_LENGTH) % LOOP_LENGTH,
        (abs - mine + LOOP_LENGTH) % LOOP_LENGTH,
      );
      if (distance < bestDistance) {
        bestDistance = distance;
        best = { seat: otherSeat, pi: index };
      }
    }
  }
  return best;
}

/** Nearest foe pawn on the loop, by circular distance; -1 when none. */
export function nearestOpponent(
  pawns: readonly number[][],
  seat: Seat,
  pawn: number,
): number {
  const position = pawns[seat]?.[pawn] ?? -1;
  if (position < 0 || position > 39) return -1;
  const mine = trackCell(seat, position);
  const foe = pawns[seat === 0 ? 1 : 0] ?? [];
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < PAWNS_PER_SEAT; index += 1) {
    const other = foe[index] ?? -1;
    if (other < 0 || other > 39) continue;
    const abs = trackCell(seat === 0 ? 1 : 0, other);
    const distance = Math.min((mine - abs + LOOP_LENGTH) % LOOP_LENGTH, (abs - mine + LOOP_LENGTH) % LOOP_LENGTH);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}

/* ----------------------------------- AI ----------------------------------- */

export interface SorryAiConfig {
  skill: number;
  jitter: number;
}

export interface AiCandidate {
  pi: number;
  path: number[];
  fin: number;
  score: number;
}

/**
 * Legacy aiBest(): score every pawn for a step card, add jitter, then let the
 * skill probability decide between the best and a weaker candidate.
 */
export function bestPawn(
  pawns: readonly number[],
  amount: number,
  ai: SorryAiConfig,
  random: RandomFn = Math.random,
): AiCandidate | null {
  const candidates: AiCandidate[] = [];
  for (let pi = 0; pi < PAWNS_PER_SEAT; pi += 1) {
    const pos = pawns[pi] ?? -1;
    if (pos === HOME_PROGRESS) continue;
    const path = movePath(pos, amount);
    const fin = path[path.length - 1];
    if (fin === undefined) continue;
    let score = pos === -1 ? 8 : fin - pos;
    if (fin === HOME_PROGRESS) score += 60;
    if (pos > -1 && pos < 40 && fin >= 40) score += 15;
    if (pos >= 40) score += 5;
    score += random() * (ai.jitter ?? 2);
    candidates.push({ pi, path, fin, score });
  }
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  if (random() > (ai.skill ?? 0.6) && candidates.length > 1) {
    const index = 1 + Math.floor(random() * (candidates.length - 1));
    return candidates[index] ?? candidates[0] ?? null;
  }
  return candidates[0] ?? null;
}

export interface SwipeChoice {
  pi: number;
  j: number;
  gain: number;
}

/** Legacy aiSwipe(), generalised to either seat. */
export function bestSwipe(pawns: readonly number[][], seat: Seat): SwipeChoice | null {
  const foe = seat === 0 ? 1 : 0;
  let best: SwipeChoice | null = null;
  for (let pi = 0; pi < PAWNS_PER_SEAT; pi += 1) {
    const pos = pawns[seat]?.[pi] ?? -1;
    if (pos < 0 || pos > 39) continue;
    for (let j = 0; j < PAWNS_PER_SEAT; j += 1) {
      const other = pawns[foe]?.[j] ?? -1;
      if (other < 0 || other > 39) continue;
      const otherAbs = trackCell(foe, other);
      const gain = ((otherAbs - SEAT_START[seat] + LOOP_LENGTH) % LOOP_LENGTH) - pos;
      if (!best || gain > best.gain) best = { pi, j, gain };
    }
  }
  return best && best.gain > 1 ? best : null;
}

export type SplitMode = readonly [number, number];

export const SPLIT_MODES: readonly SplitMode[] = [
  [1, 3],
  [3, 1],
  [2, 2],
];

export const UI_SPLIT_MODES: readonly SplitMode[] = [
  [1, 3],
  [2, 2],
];

/** Legacy aiSplitMode(): try each 4-step split and keep the best total. */
export function bestSplit(
  pawns: readonly number[],
  ai: SorryAiConfig,
  random: RandomFn = Math.random,
  modes: readonly SplitMode[] = SPLIT_MODES,
): SplitMode {
  let bestMode: SplitMode = modes[0] ?? [2, 2];
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const mode of modes) {
    const simulated = pawns.slice();
    let score = 0;
    let ok = true;
    for (const amount of mode) {
      const candidate = bestPawn(simulated, amount, ai, random);
      if (!candidate) {
        ok = false;
        break;
      }
      score += candidate.score;
      simulated[candidate.pi] = candidate.fin;
    }
    if (ok && score > bestScore) {
      bestScore = score;
      bestMode = mode;
    }
  }
  return bestMode;
}

export function splitModeKey(mode: SplitMode): "1+3" | "3+1" | "2+2" {
  if (mode[0] === 3) return "3+1";
  if (mode[0] === 2) return "2+2";
  return "1+3";
}

/* --------------------------------- random --------------------------------- */

/** Legacy mulberry32 from Gaming/sorry.js (same bit mixing, same output). */
export function mulberry32(seed: number): RandomFn {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------ normalisation ----------------------------- */

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function clampProgress(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return -1;
  if (number <= -1) return -1;
  if (number >= HOME_PROGRESS) return HOME_PROGRESS;
  return Math.round(number);
}

export function normalizeStarts(raw: unknown): [number[], number[]] {
  const list = Array.isArray(raw) ? raw : [];
  const norm = (value: unknown): number[] => {
    const source = Array.isArray(value) ? value.slice(0, PAWNS_PER_SEAT).map(clampProgress) : [];
    while (source.length < PAWNS_PER_SEAT) source.push(-1);
    return source;
  };
  return [norm(list[0]), norm(list[1])];
}

export function normalizeAi(raw: unknown): SorryAiConfig {
  const source = asRecord(raw);
  const skill = Number(source.skill);
  const jitter = Number(source.jitter);
  return {
    skill: Number.isFinite(skill) ? Math.max(0, Math.min(1, skill)) : 0.5,
    jitter: Number.isFinite(jitter) ? Math.max(0, jitter) : 2,
  };
}

export function normalizeCard(raw: unknown): SorryCard | null {
  const source = asRecord(raw);
  if (source.t === "swipe" || source.t === "sorry" || source.t === "split") return { t: source.t };
  if (source.t === "n") {
    const value = Math.round(Number(source.v));
    if (value >= 1 && value <= 4) return { t: "n", v: value };
  }
  return null;
}

export function normalizeDeck(raw: unknown): SorryCard[] {
  const list = Array.isArray(raw) ? raw : [];
  const deck: SorryCard[] = [];
  for (const entry of list) {
    const card = normalizeCard(entry);
    if (card) deck.push(card);
  }
  return deck;
}
