/*
 * Pure dice-roller rules: seeded dice, roll scoring, match state, cheats and
 * the campaign winnability check. No Phaser, no DOM - shared by the scene,
 * the level validator and unit tests.
 *
 * Ported from Gaming/dice-roller.js (scoreRoll, makeRng, rngForRoll, the
 * match state machine and the bot dice-count logic).
 */
export const MAX_DICE = 6;

export type Seat = 0 | 1;

/** The scenario fields the rules need. Campaign levels extend this. */
export interface DuelSetup {
  target: number;
  rolls: number;
  /** Starting totals by seat: [player, bot]. */
  start: [number, number];
  seed: number;
}

export interface RollScore {
  sum: number;
  bonus: number;
  total: number;
  bonusName: string;
}

export interface LastRoll extends RollScore {
  id: number;
  seat: Seat;
  dice: number[];
}

export interface MatchState {
  level: number;
  target: number;
  rollsMax: number;
  scores: [number, number];
  left: [number, number];
  counts: [number, number];
  turn: Seat;
  first: Seat;
  phase: "play" | "over";
  winner: Seat | "draw" | null;
  last: LastRoll | null;
  rollId: number;
  seed: number;
  lucky: boolean;
  skipBot: boolean;
}

export type CheatKind = "points" | "rolls" | "lucky" | "skip";

export interface CountOdds {
  count: number;
  expected: number;
}

export function clampCount(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_DICE, Math.floor(value)));
}

/** Mulberry32, the seeded PRNG used by the legacy game. */
export function createSeededRandom(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function rollDice(count: number, random: () => number): number[] {
  const dice: number[] = [];
  const total = Math.max(0, Math.min(MAX_DICE, Math.floor(count)));
  for (let index = 0; index < total; index += 1) dice.push(1 + Math.floor(random() * 6));
  return dice;
}

/**
 * Sum of the pips plus one combo bonus:
 * N of a kind = 50 x N, straight 1..N = 40, three pairs = 30.
 */
export function scoreRoll(dice: readonly number[]): RollScore {
  const size = dice.length;
  const counts = [0, 0, 0, 0, 0, 0, 0];
  let sum = 0;
  for (const value of dice) {
    if (value >= 1 && value <= 6) {
      counts[value] = (counts[value] ?? 0) + 1;
      sum += value;
    }
  }

  let bonus = 0;
  let bonusName = "";
  if (size >= 2) {
    const first = dice[0] ?? 0;
    if (first >= 1 && first <= 6 && counts[first] === size) {
      bonus = 50 * size;
      bonusName = `${size} of a kind`;
    } else {
      let straight = size <= 6;
      for (let face = 1; face <= size; face += 1) {
        if (counts[face] !== 1) straight = false;
      }
      if (straight) {
        bonus = 40;
        bonusName = `straight 1-${size}`;
      } else {
        let pairs = 0;
        for (let face = 1; face <= 6; face += 1) pairs += Math.floor((counts[face] ?? 0) / 2);
        if (pairs >= 3) {
          bonus = 30;
          bonusName = "three pairs";
        }
      }
    }
  }

  return { sum, bonus, total: sum + bonus, bonusName };
}

/** Deterministic dice seed for one roll: level seed, roll id, seat and count. */
export function rollSeed(seed: number, rollId: number, actor: Seat, count: number): number {
  return (
    ((seed >>> 0) ^
      ((rollId + 1) * 2654435761) ^
      ((actor + 1) * 1013904223) ^
      (count * 374761393)) >>>
    0
  );
}

/** The dice for one roll of the campaign - always reproducible from the seed. */
export function rollFor(seed: number, rollId: number, actor: Seat, count: number): number[] {
  return rollDice(count, createSeededRandom(rollSeed(seed, rollId, actor, count)));
}

/** Legacy bot heuristic: 60% six dice, 40% five dice - seeded per roll. */
export function botCountFor(seed: number, rollId: number): number {
  const random = createSeededRandom((seed ^ ((rollId + 1) * 0x9e3779b1)) >>> 0);
  return random() < 0.6 ? MAX_DICE : 5;
}

/** The legacy coin flip, made reproducible: seat 0 or 1 opens the match. */
export function firstSeatFor(seed: number): Seat {
  return createSeededRandom((seed ^ 0xa5a5a5a5) >>> 0)() < 0.5 ? 0 : 1;
}

export function createMatch(
  level: DuelSetup,
  levelIndex: number,
  first: Seat = firstSeatFor(level.seed),
): MatchState {
  return {
    level: levelIndex,
    target: level.target,
    rollsMax: level.rolls,
    scores: [level.start[0], level.start[1]],
    left: [level.rolls, level.rolls],
    counts: [5, 5],
    turn: first,
    first,
    phase: "play",
    winner: null,
    last: null,
    rollId: 0,
    seed: level.seed >>> 0,
    lucky: false,
    skipBot: false,
  };
}

export function canAct(state: MatchState, actor: Seat): boolean {
  return state.phase === "play" && state.turn === actor && state.left[actor] > 0;
}

function checkEnd(state: MatchState, actor: Seat): boolean {
  if (state.scores[actor] >= state.target) {
    state.phase = "over";
    state.winner = actor;
    return true;
  }
  if (state.left[0] <= 0 && state.left[1] <= 0) {
    state.phase = "over";
    state.winner =
      state.scores[0] === state.scores[1] ? "draw" : state.scores[0] > state.scores[1] ? 0 : 1;
    return true;
  }
  return false;
}

function advance(state: MatchState, actor: Seat): void {
  const other: Seat = actor === 0 ? 1 : 0;
  if (state.skipBot && other === 1) {
    state.skipBot = false;
    if (state.left[actor] > 0) {
      state.turn = actor;
      return;
    }
  }
  state.turn = state.left[other] > 0 ? other : actor;
}

/**
 * Rolls for `actor`. Returns a new state, or null when the seat cannot roll.
 * The lucky cheat makes every die show one seeded face.
 */
export function applyRoll(state: MatchState, actor: Seat): MatchState | null {
  if (!canAct(state, actor)) return null;

  const count = state.counts[actor];
  let dice = rollFor(state.seed, state.rollId, actor, count);
  let lucky = state.lucky;
  if (actor === 0 && lucky) {
    const face =
      1 + Math.floor(createSeededRandom(rollSeed(state.seed, state.rollId, actor, MAX_DICE + 1))() * 6);
    dice = dice.map(() => face);
    lucky = false;
  }

  const score = scoreRoll(dice);
  const scores: [number, number] = [state.scores[0], state.scores[1]];
  scores[actor] += score.total;
  const left: [number, number] = [state.left[0], state.left[1]];
  left[actor] -= 1;
  const rollId = state.rollId + 1;
  const next: MatchState = {
    ...state,
    scores,
    left,
    rollId,
    lucky,
    last: { id: rollId, seat: actor, dice, ...score },
  };
  if (!checkEnd(next, actor)) advance(next, actor);
  return next;
}

/** Applies a solo cheat. Returns a new state, or null when the match is over. */
export function applyCheat(state: MatchState, kind: CheatKind): MatchState | null {
  if (state.phase !== "play") return null;
  const next: MatchState = {
    ...state,
    scores: [state.scores[0], state.scores[1]],
    left: [state.left[0], state.left[1]],
  };
  switch (kind) {
    case "points":
      next.scores[0] += 25;
      checkEnd(next, 0);
      break;
    case "rolls":
      next.left[0] += 3;
      break;
    case "lucky":
      next.lucky = true;
      break;
    case "skip":
      next.skipBot = true;
      break;
    default:
      return null;
  }
  return next;
}

const EXPECTED_CACHE = new Map<number, number>();

/** Average roll total for `count` dice, by enumerating every outcome once. */
export function expectedTotal(count: number): number {
  const size = clampCount(count);
  const cached = EXPECTED_CACHE.get(size);
  if (cached !== undefined) return cached;

  const dice: number[] = [];
  let total = 0;
  const walk = (depth: number): void => {
    if (depth === size) {
      total += scoreRoll(dice).total;
      return;
    }
    for (let face = 1; face <= 6; face += 1) {
      dice.push(face);
      walk(depth + 1);
      dice.pop();
    }
  };
  walk(0);
  const expected = total / 6 ** size;
  EXPECTED_CACHE.set(size, expected);
  return expected;
}

/** Every dice-count option with its average total, best first. */
export function countOdds(): CountOdds[] {
  const odds: CountOdds[] = [];
  for (let count = 1; count <= MAX_DICE; count += 1) {
    odds.push({ count, expected: expectedTotal(count) });
  }
  return odds.sort((a, b) => b.expected - a.expected || a.count - b.count);
}

/**
 * Exact winnability for a scenario: with perfect count choices, can the
 * player reach the target first or finish ahead? Bot dice are deterministic
 * from the level seed, so only the player's choices branch.
 */
export function canWin(level: DuelSetup, first: Seat = firstSeatFor(level.seed)): boolean {
  const target = level.target;
  let playerScores = new Set<number>([level.start[0]]);
  let botScore = level.start[1];

  for (let rollId = 0; rollId < level.rolls * 2; rollId += 1) {
    const actor: Seat = rollId % 2 === 0 ? first : first === 0 ? 1 : 0;
    if (actor === 1) {
      botScore += scoreRoll(rollFor(level.seed, rollId, 1, botCountFor(level.seed, rollId))).total;
      if (botScore >= target) return false;
      continue;
    }
    const next = new Set<number>();
    for (const score of playerScores) {
      for (let count = 1; count <= MAX_DICE; count += 1) {
        const total = scoreRoll(rollFor(level.seed, rollId, 0, count)).total;
        if (score + total >= target) return true;
        next.add(score + total);
      }
    }
    playerScores = next;
  }

  let best = Number.NEGATIVE_INFINITY;
  for (const score of playerScores) best = Math.max(best, score);
  return best > botScore;
}
