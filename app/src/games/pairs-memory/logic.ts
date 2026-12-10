/*
 * Pure pairs-memory rules ported from Gaming/pairs-memory.js. No Phaser, no
 * DOM: reused by the scene, the level validator and unit tests.
 */

export interface Shape {
  id: string;
  color: string;
  body: string;
}

/* Card faces ported verbatim from the legacy game (pure SVG, no emoji). */
export const SHAPES: readonly Shape[] = [
  { id: "sun", color: "#fbbf24", body: '<circle cx="24" cy="24" r="13" fill="#fbbf24"/>' },
  { id: "moon", color: "#a5b4fc", body: '<path d="M30 8a16 16 0 1 0 10 28A18 18 0 0 1 30 8z" fill="#a5b4fc"/>' },
  { id: "tri", color: "#34d399", body: '<polygon points="24,9 39,38 9,38" fill="#34d399"/>' },
  { id: "dia", color: "#f472b6", body: '<polygon points="24,8 40,24 24,40 8,24" fill="#f472b6"/>' },
  {
    id: "star",
    color: "#facc15",
    body: '<polygon points="24,7 29,19 42,20 32,29 35,42 24,35 13,42 16,29 6,20 19,19" fill="#facc15"/>',
  },
  {
    id: "heart",
    color: "#f87171",
    body: '<path d="M24 40C10 30 6 22 6 16a9 9 0 0 1 18-3 9 9 0 0 1 18 3c0 6-4 14-18 24z" fill="#f87171"/>',
  },
  { id: "cross", color: "#60a5fa", body: '<path d="M19 8h10v11h11v10H29v11H19V29H8V19h11z" fill="#60a5fa"/>' },
  {
    id: "ring",
    color: "#2dd4bf",
    body: '<circle cx="24" cy="24" r="14" fill="none" stroke="#2dd4bf" stroke-width="8"/>',
  },
  { id: "hex", color: "#fb7185", body: '<polygon points="24,7 38,15 38,33 24,41 10,33 10,15" fill="#fb7185"/>' },
  { id: "bolt", color: "#fde047", body: '<polygon points="27,6 14,26 22,26 19,42 35,20 26,20" fill="#fde047"/>' },
  {
    id: "drop",
    color: "#38bdf8",
    body: '<path d="M24 7C24 7 10 22 10 30a14 14 0 1 0 28 0C38 22 24 7 24 7z" fill="#38bdf8"/>',
  },
  {
    id: "leaf",
    color: "#4ade80",
    body: '<path d="M38 10C26 10 14 18 10 30c-2 6 0 10 4 10 10 0 22-10 24-24 0-3 0-5 0-6z" fill="#4ade80"/>',
  },
  {
    id: "clover",
    color: "#86efac",
    body: '<path d="M24 14a5 5 0 1 1 5 5 5 5 0 1 1-5 5 5 5 0 1 1-5-5 5 5 0 1 1 5-5zm-2 12h4l2 12h-8z" fill="#86efac"/>',
  },
  {
    id: "spade",
    color: "#c4b5fd",
    body: '<path d="M24 7C16 14 8 20 8 28a8 8 0 0 0 13 6l-3 7h12l-3-7a8 8 0 0 0 13-6c0-8-8-14-16-21z" fill="#c4b5fd"/>',
  },
  {
    id: "club",
    color: "#a78bfa",
    body: '<circle cx="24" cy="14" r="6" fill="#a78bfa"/><circle cx="16" cy="24" r="6" fill="#a78bfa"/><circle cx="32" cy="24" r="6" fill="#a78bfa"/><path d="M22 26h4l2 13h-8z" fill="#a78bfa"/>',
  },
  {
    id: "note",
    color: "#f9a8d4",
    body: '<path d="M34 8v22a5 5 0 1 1-4-4.9V16h-10v14a5 5 0 1 1-4-4.9V10z" fill="#f9a8d4"/>',
  },
  {
    id: "cloud",
    color: "#93c5fd",
    body: '<path d="M17 37a7 7 0 0 1-1-14 9 9 0 0 1 17-2 7 7 0 0 1 1 14z" fill="#93c5fd"/>',
  },
  {
    id: "flame",
    color: "#fb923c",
    body: '<path d="M24 6c2 8 10 10 10 20a10 10 0 1 1-20 0c0-6 4-9 6-13 1 4 3 6 5 8 1-4-1-9-1-15z" fill="#fb923c"/>',
  },
];

const FALLBACK_SHAPE: Shape = {
  id: "dot",
  color: "#94a3b8",
  body: '<circle cx="24" cy="24" r="10" fill="#94a3b8"/>',
};

/** Card face for a deck value, cycling through the legacy shape list. */
export function shapeAt(card: number): Shape {
  const index = ((card % SHAPES.length) + SHAPES.length) % SHAPES.length;
  return SHAPES[index] ?? FALLBACK_SHAPE;
}

/** Legacy mulberry32-style RNG; every level shuffle is seeded and deterministic. */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function levelPairs(cols: number, rows: number): number {
  return Math.floor((cols * rows) / 2);
}

function swap(values: number[], i: number, j: number): void {
  const a = values[i];
  const b = values[j];
  if (a === undefined || b === undefined) return;
  values[i] = b;
  values[j] = a;
}

/** Builds a shuffled deck where every shape appears exactly twice. */
export function makeDeck(pairs: number, random: () => number): number[] {
  const deck: number[] = [];
  for (let p = 0; p < pairs; p += 1) {
    const shape = p % SHAPES.length;
    deck.push(shape, shape);
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    swap(deck, i, j);
  }
  return deck;
}

/** True when every deck value is a known shape and appears exactly twice. */
export function deckIsComplete(deck: readonly number[]): boolean {
  if (deck.length === 0 || deck.length % 2 !== 0) return false;
  const counts = new Map<number, number>();
  for (const card of deck) {
    if (!Number.isInteger(card) || card < 0 || card >= SHAPES.length) return false;
    counts.set(card, (counts.get(card) ?? 0) + 1);
  }
  return [...counts.values()].every((count) => count === 2);
}

export interface MemoryRound {
  deck: number[];
  open: number[];
  matched: number[];
  moves: number;
  time: number;
}

export function newRound(cols: number, rows: number, seed: number): MemoryRound {
  return {
    deck: makeDeck(levelPairs(cols, rows), createSeededRandom(seed)),
    open: [],
    matched: [],
    moves: 0,
    time: 0,
  };
}

export type FlipEventType = "locked" | "already" | "flip" | "match" | "miss" | "win";

export interface FlipResult {
  round: MemoryRound;
  event: { type: FlipEventType };
}

/**
 * Flips one card. The second card of a pair costs one move: a match keeps the
 * cards open, a miss leaves them open until closeMiss().
 */
export function flipCard(round: MemoryRound, index: number): FlipResult {
  if (index < 0 || index >= round.deck.length) return { round, event: { type: "locked" } };
  if (round.matched.includes(index) || round.open.includes(index)) {
    return { round, event: { type: "already" } };
  }
  if (round.open.length >= 2) return { round, event: { type: "locked" } };

  const next: MemoryRound = {
    ...round,
    open: [...round.open, index],
    matched: [...round.matched],
  };
  if (next.open.length < 2) return { round: next, event: { type: "flip" } };

  next.moves = round.moves + 1;
  const first = next.open[0];
  const second = next.open[1];
  if (first !== undefined && second !== undefined && next.deck[first] === next.deck[second]) {
    next.matched = [...next.matched, first, second];
    next.open = [];
    return { round: next, event: { type: isWin(next) ? "win" : "match" } };
  }
  return { round: next, event: { type: "miss" } };
}

export function closeMiss(round: MemoryRound): MemoryRound {
  return { ...round, open: [] };
}

export function isWin(round: MemoryRound): boolean {
  return round.matched.length === round.deck.length;
}

export function isLose(round: MemoryRound, moveLimit: number, timeLimit: number): boolean {
  return !isWin(round) && (round.moves >= moveLimit || round.time >= timeLimit);
}

export function pairsFound(round: MemoryRound): number {
  return round.matched.length / 2;
}

/** First fully hidden matching pair, used by the "match one pair" cheat. */
export function findMatchPair(round: MemoryRound): [number, number] | null {
  for (let a = 0; a < round.deck.length; a += 1) {
    if (round.matched.includes(a) || round.open.includes(a)) continue;
    for (let b = a + 1; b < round.deck.length; b += 1) {
      if (round.deck[a] !== round.deck[b]) continue;
      if (round.matched.includes(b) || round.open.includes(b)) continue;
      return [a, b];
    }
  }
  return null;
}

/**
 * Hint target: the partner of the currently open card, or the first hidden
 * pair when nothing is open.
 */
export function findHintPair(round: MemoryRound): [number, number] | null {
  const open = round.open[0];
  if (open === undefined) return findMatchPair(round);
  for (let index = 0; index < round.deck.length; index += 1) {
    if (index === open || round.matched.includes(index) || round.open.includes(index)) continue;
    if (round.deck[index] === round.deck[open]) return [open, index];
  }
  return null;
}
