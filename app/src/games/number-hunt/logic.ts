/*
 * Pure Number Hunt rules, solver helpers and endless generator, ported from
 * Gaming/number-hunt.js. No Phaser, no DOM: shared by the scene, the campaign
 * validator and unit tests.
 *
 * A level hides one secret integer inside [min, max]. Every guess answers
 * higher/lower (or correct) and shrinks the range that is still possible.
 */

export const MIN = 1;
export const MAX = 100;
export const ATTEMPTS = 7;
/** Handcrafted levels shipped before the endless generator takes over. */
export const CAMPAIGN_LEVELS = 100;

export type HuntHint = "higher" | "lower" | "correct";

export interface HuntHistoryEntry {
  n: number;
  hint: HuntHint;
}

/** Plain serialisable level payload (the campaign data carries this). */
export interface HuntLevelData {
  min: number;
  max: number;
  attempts: number;
  secret: number;
  /** True for levels produced by the endless generator (101+). */
  endless?: boolean;
}

export interface HuntState {
  min: number;
  max: number;
  attempts: number;
  secret: number;
  /** Numbers still possible after the hints so far, inclusive. */
  range: [number, number];
  tries: number;
  history: HuntHistoryEntry[];
}

export type GuessEvent = "bad" | "higher" | "lower" | "correct" | "out";

export interface GuessResult {
  state: HuntState;
  ev: GuessEvent;
}

/** mulberry32-style RNG, ported 1:1 from the legacy game. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Random number inside [min, max] using the given RNG. */
export function makeSecret(rnd: () => number, min: number = MIN, max: number = MAX): number {
  const lo = Number.isFinite(min) ? min : MIN;
  const hi = Number.isFinite(max) ? max : MAX;
  return lo + Math.floor(rnd() * (hi - lo + 1));
}

/** Higher / lower hint for a guess. */
export function hintOf(secret: number, guessNum: number): HuntHint {
  if (guessNum === secret) return "correct";
  return guessNum < secret ? "higher" : "lower";
}

/** Knowledge range [lo, hi] still possible after a hint. */
export function narrow(
  range: readonly [number, number],
  guessNum: number,
  hint: HuntHint,
): [number, number] {
  let lo = range[0];
  let hi = range[1];
  if (hint === "higher") lo = Math.max(lo, guessNum + 1);
  if (hint === "lower") hi = Math.min(hi, guessNum - 1);
  return [lo, hi];
}

/** Fresh attempt state for a level. Never touches storage or the DOM. */
export function newGame(level: HuntLevelData, rnd: () => number = rng(1)): HuntState {
  const min = Number.isFinite(level.min) ? level.min : MIN;
  const max = Number.isFinite(level.max) ? level.max : MAX;
  const attempts = Number.isFinite(level.attempts) ? level.attempts : ATTEMPTS;
  const secret = Number.isFinite(level.secret) ? level.secret : makeSecret(rnd, min, max);
  return { min, max, attempts, secret, range: [min, max], tries: 0, history: [] };
}

/**
 * Applies one guess. Returns the next state plus the event:
 * bad (not a whole number inside the level), higher, lower, correct or out
 * (no tries left). The input state is never mutated.
 */
export function guess(state: HuntState, n: number): GuessResult {
  const { min, max, attempts } = state;
  if (!Number.isFinite(n) || n < min || n > max || Math.floor(n) !== n) {
    return { state, ev: "bad" };
  }
  if (state.tries >= attempts) return { state, ev: "out" };

  const hint = hintOf(state.secret, n);
  const next: HuntState = {
    ...state,
    range: narrow(state.range, n, hint),
    tries: state.tries + 1,
    history: [...state.history, { n, hint }],
  };
  if (hint === "correct") return { state: next, ev: "correct" };
  if (next.tries >= attempts) return { state: next, ev: "out" };
  return { state: next, ev: hint };
}

/**
 * Cheat helper: after a guess, clamp the visible range around the secret.
 * Mirrors the legacy "auto-narrow" toggle; the pure guess rule is untouched.
 */
export function applyQuickNarrow(state: HuntState): HuntState {
  if (state.range[0] < state.secret && state.range[1] > state.secret) {
    return {
      ...state,
      range: [Math.max(state.min, state.secret - 3), Math.min(state.max, state.secret + 3)],
    };
  }
  return state;
}

/** Endless 101+: deterministic generator with wider ranges per tier. */
export function generateEndlessLevel(n: number): HuntLevelData {
  const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(n));
  const tier = num - CAMPAIGN_LEVELS;
  const random = rng(num * 2654435761);
  const span = Math.min(500, 200 + Math.floor(tier * 6) + Math.floor(random() * 20));
  const offset = Math.floor(random() * Math.min(50, 5 + tier));
  const min = 1 + offset;
  const max = min + span - 1;
  // Keep the budget fair: enough for a binary search plus a little slack.
  const optimal = Math.ceil(Math.log2(span));
  const slack = tier < 30 ? 2 : 1;
  const attempts = Math.max(optimal + slack, 7);
  const secret = min + Math.floor(random() * span);
  return { min, max, attempts, secret, endless: true };
}

export function levelGoalText(level: HuntLevelData): string {
  return `${level.min}-${level.max} in ${level.attempts} tries`;
}

/** How many numbers the level range contains. */
export function rangeSize(min: number, max: number): number {
  return max - min + 1;
}

/**
 * Fewest guesses that guarantee finding the number among `size` candidates.
 * Each guess splits into lower / equal / higher, so the worst case satisfies
 * G(n) = 1 + G(ceil((n - 1) / 2)), which resolves to ceil(log2(n + 1)).
 */
export function minGuesses(size: number): number {
  if (size <= 1) return 1;
  return Math.ceil(Math.log2(size + 1));
}

/** A level is fair when the secret is inside the range and the budget suffices. */
export function isLevelSolvable(level: HuntLevelData): boolean {
  const { min, max, attempts, secret } = level;
  if (!Number.isInteger(min) || !Number.isInteger(max)) return false;
  if (!Number.isInteger(attempts) || !Number.isInteger(secret)) return false;
  if (min < 1 || max <= min || secret < min || secret > max) return false;
  return attempts >= minGuesses(rangeSize(min, max));
}

/** Split-the-range suggestion used by the hint feature. */
export function suggestGuess(range: readonly [number, number]): number {
  return Math.floor((range[0] + range[1]) / 2);
}
