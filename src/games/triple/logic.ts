/*
 * Pure Triple (SET-style) card rules, deck helpers and solver, ported from
 * Gaming/triple.js. No Phaser, no DOM: reused by the session, the campaign
 * validator and the unit tests.
 *
 * A card is an integer 0..80 encoding four features in base 3:
 * shape (div 27), color (div 9), number (div 3) and shading (div 1).
 */

export const DECK_SIZE = 81;
export const FEATURE_COUNT = 4;
/** shape, color, number, shading */
export const FEATURE_DIV = [27, 9, 3, 1] as const;

export type SetTriple = readonly [number, number, number];

export function feature(card: number, f: number): number {
  const div = FEATURE_DIV[f] ?? 1;
  return Math.floor(card / div) % 3;
}

/** The unique third card that completes a set with `a` and `b`. */
export function thirdCard(a: number, b: number): number {
  let c = 0;
  for (let f = 0; f < FEATURE_COUNT; f += 1) {
    const value = (3 - ((feature(a, f) + feature(b, f)) % 3)) % 3;
    c += value * (FEATURE_DIV[f] ?? 1);
  }
  return c;
}

/** True when every feature is all the same or all different across the 3 cards. */
export function isSet(a: number, b: number, c: number): boolean {
  for (let f = 0; f < FEATURE_COUNT; f += 1) {
    if ((feature(a, f) + feature(b, f) + feature(c, f)) % 3 !== 0) return false;
  }
  return true;
}

/** Legacy mulberry32 PRNG: same seed, same stream. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function rand(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic Fisher-Yates shuffle of the 81-card deck. */
export function shuffledDeck(seed: number): number[] {
  const deck = Array.from({ length: DECK_SIZE }, (_, index) => index);
  const rand = mulberry32(seed >>> 0);
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const a = deck[i];
    const b = deck[j];
    if (a === undefined || b === undefined) continue;
    deck[i] = b;
    deck[j] = a;
  }
  return deck;
}

/** All sets in a table, as index triples. O(n^2) via the unique third card. */
export function findSets(table: readonly number[]): SetTriple[] {
  const out: SetTriple[] = [];
  const at = new Map<number, number>();
  for (let i = 0; i < table.length; i += 1) {
    const card = table[i];
    if (card !== undefined && !at.has(card)) at.set(card, i);
  }
  for (let i = 0; i < table.length; i += 1) {
    const a = table[i];
    if (a === undefined) continue;
    for (let j = i + 1; j < table.length; j += 1) {
      const b = table[j];
      if (b === undefined) continue;
      const k = at.get(thirdCard(a, b));
      if (k !== undefined && k > j) out.push([i, j, k]);
    }
  }
  return out;
}

export function hasSet(table: readonly number[]): boolean {
  for (let i = 0; i < table.length; i += 1) {
    const a = table[i];
    if (a === undefined) continue;
    for (let j = i + 1; j < table.length; j += 1) {
      const b = table[j];
      if (b === undefined) continue;
      if (table.indexOf(thirdCard(a, b)) > j) return true;
    }
  }
  return false;
}

/**
 * Plays the seeded deal like a real game: clear a set, draw 3 replacements;
 * if no set is visible, add 3 cards (max 21, where a set is guaranteed).
 * The smart strategy picks the set that leaves the most sets on the table.
 * Returns how many sets the line cleared.
 */
export function playout(
  deck: readonly number[],
  tableSize: number,
  goal: number,
  rand: () => number,
  smart: boolean,
): number {
  let ptr = tableSize;
  let table = deck.slice(0, tableSize);
  let cleared = 0;
  let guard = 0;

  while (cleared < goal && guard < 600) {
    guard += 1;
    const sets = findSets(table);
    if (sets.length === 0) {
      if (ptr + 3 <= deck.length && table.length < 21) {
        const a = deck[ptr];
        const b = deck[ptr + 1];
        const c = deck[ptr + 2];
        if (a !== undefined && b !== undefined && c !== undefined) table.push(a, b, c);
        ptr += 3;
        continue;
      }
      break;
    }

    let chosen: SetTriple | undefined;
    if (!smart) {
      chosen = sets[Math.floor(rand() * sets.length)];
    } else {
      let best = -1;
      let pool: SetTriple[] = [];
      for (const set of sets) {
        const drop = new Set(set);
        const next = table.filter((_, index) => !drop.has(index));
        for (let d = 0; d < 3 && ptr + d < deck.length; d += 1) {
          const card = deck[ptr + d];
          if (card !== undefined) next.push(card);
        }
        const score = findSets(next).length;
        if (score > best) {
          best = score;
          pool = [set];
        } else if (score === best) {
          pool.push(set);
        }
      }
      chosen = pool[Math.floor(rand() * pool.length)];
    }
    if (!chosen) break;

    const drop = new Set(chosen);
    table = table.filter((_, index) => !drop.has(index));
    for (let d = 0; d < 3 && ptr < deck.length; d += 1) {
      const card = deck[ptr];
      ptr += 1;
      if (card !== undefined) table.push(card);
    }
    cleared += 1;
  }

  return cleared;
}

/** Max sets clearable on a seed (stops early once `goal` is reached). */
export function solveSeed(seed: number, tableSize: number, goal: number, trials = 16): number {
  const deck = shuffledDeck(seed);
  if (findSets(deck.slice(0, tableSize)).length === 0) return 0;
  const rand = mulberry32((seed ^ 0x5bd1e995) >>> 0);
  let best = 0;
  for (let t = 0; t < trials; t += 1) {
    const got = playout(deck, tableSize, goal, rand, t % 2 === 0);
    if (got > best) best = got;
    if (best >= goal) break;
  }
  return best;
}

/** Solvability gate used by the endless generator (legacy 8 trials). */
export function dealSolvable(seed: number, tableSize: number, goal: number): boolean {
  if (goal <= 0) return true;
  return solveSeed(seed, tableSize, goal, 8) >= goal;
}

/* ------------------------------ card text ------------------------------ */

export const SHAPE_NAMES = ["diamond", "oval", "squiggle"] as const;
export const COLOR_NAMES = ["red", "green", "purple"] as const;
export const SHADE_NAMES = ["solid", "striped", "outline"] as const;

/** Accessible card description, e.g. "2 striped purple ovals". */
export function cardLabel(card: number): string {
  const n = feature(card, 2) + 1;
  const shade = SHADE_NAMES[feature(card, 3)] ?? "solid";
  const color = COLOR_NAMES[feature(card, 1)] ?? "red";
  const shape = SHAPE_NAMES[feature(card, 0)] ?? "diamond";
  return `${n} ${shade} ${color} ${shape}${n > 1 ? "s" : ""}`;
}
