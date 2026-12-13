/*
 * Pure Guess Who rules ported from Gaming/guess-who.js. No Phaser, no DOM:
 * shared by the Phaser scene, the level validator and unit tests.
 *
 * Legacy rules: read the clues, name the hidden animal. A wrong guess costs a
 * life and unlocks another clue; you have three lives and three clues.
 */

export type Random = () => number;

/** One case: a hidden animal, three progressive clues and four name options. */
export interface GuessWhoCase {
  answer: string;
  clues: readonly string[];
  options: readonly string[];
}

export const LIVES = 3;
export const MAX_CLUES = 3;
export const MAX_OPTIONS = 4;
export const MAX_LEVEL = 9999;

export function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value)));
}

/** Legacy mulberry32-style RNG (`makeRng` in Gaming/guess-who.js). */
export function createSeededRandom(seed: number): Random {
  let t = (seed >>> 0) || 1;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Legacy `shuffleFn`, but with an injected RNG so level prep is deterministic. */
export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const values = items.slice();
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const a = values[index];
    const b = values[swap];
    if (a === undefined || b === undefined) continue;
    values[index] = b;
    values[swap] = a;
  }
  return values;
}

/** Structural problems in one case, shared by the validator and the tests. */
export function caseProblems(data: GuessWhoCase): string[] {
  const problems: string[] = [];
  if (!data || typeof data !== "object") return ["Case data must be an object."];
  if (typeof data.answer !== "string" || data.answer.trim() === "") {
    problems.push("The answer must be a non-empty animal name.");
  }
  if (!Array.isArray(data.clues) || data.clues.length !== MAX_CLUES) {
    problems.push(`A case needs exactly ${MAX_CLUES} clues.`);
  } else if (data.clues.some((clue) => typeof clue !== "string" || clue.trim() === "")) {
    problems.push("Every clue must be a non-empty string.");
  }
  if (!Array.isArray(data.options) || data.options.length !== MAX_OPTIONS) {
    problems.push(`A case needs exactly ${MAX_OPTIONS} options.`);
  } else {
    if (data.options.some((option) => typeof option !== "string" || option.trim() === "")) {
      problems.push("Every option must be a non-empty animal name.");
    }
    if (new Set(data.options).size !== data.options.length) {
      problems.push("Options must be unique.");
    }
    if (typeof data.answer === "string" && !data.options.includes(data.answer)) {
      problems.push(`The answer "${data.answer}" is missing from the options.`);
    }
  }
  return problems;
}

/** Number of options that can be the answer; the validator wants exactly one. */
export function countCorrectOptions(data: GuessWhoCase): number {
  if (!Array.isArray(data.options) || typeof data.answer !== "string") return 0;
  return data.options.filter((option) => option === data.answer).length;
}

/* -------------------------------- round ---------------------------------- */

export type FeedbackTone = "good" | "bad" | "";
export type RoundPhase = "playing" | "won" | "lost";

export interface RoundState {
  levelNumber: number;
  answer: string;
  clues: readonly string[];
  /** Options in play order (deterministically shuffled from the level data). */
  options: readonly string[];
  lives: number;
  /** How many clues are visible: 1-3. */
  clueCount: number;
  /** True while the board reacts to a guess (the legacy 900 ms lock). */
  locked: boolean;
  feedback: string;
  feedbackTone: FeedbackTone;
  phase: RoundPhase;
  /** Index of the option picked last, for board tinting. */
  pickedIndex: number | null;
  /** Cheat: index of the right answer highlighted on the board. */
  markedIndex: number | null;
}

export type GuessKind = "locked" | "correct" | "wrong" | "lost";

export interface GuessOutcome {
  kind: GuessKind;
  chosen?: string;
  lives: number;
  clueCount: number;
}

/** Builds a fresh round: deterministic option order, three lives, one clue. */
export function prepareRound(levelNumber: number, data: GuessWhoCase): RoundState {
  const n = clampLevel(levelNumber);
  const random = createSeededRandom((n * 2654435761 + 1013904223) >>> 0);
  const options = shuffle(data.options.slice(), random);
  if (!options.includes(data.answer)) options.unshift(data.answer);
  return {
    levelNumber: n,
    answer: data.answer,
    clues: data.clues.slice(),
    options,
    lives: LIVES,
    clueCount: 1,
    locked: false,
    feedback: "",
    feedbackTone: "",
    phase: "playing",
    pickedIndex: null,
    markedIndex: null,
  };
}

export function revealedClues(state: RoundState): string[] {
  return state.clues.slice(0, state.clueCount);
}

export function correctOptionIndex(state: RoundState): number {
  return state.options.indexOf(state.answer);
}

export function revealNextClue(state: RoundState): RoundState {
  if (state.phase !== "playing" || state.clueCount >= MAX_CLUES) return state;
  return { ...state, clueCount: state.clueCount + 1 };
}

export function revealAllClues(state: RoundState): RoundState {
  if (state.phase !== "playing") return state;
  return { ...state, clueCount: MAX_CLUES };
}

export function markAnswer(state: RoundState): RoundState {
  const index = correctOptionIndex(state);
  return index < 0 ? state : { ...state, markedIndex: index };
}

/** Legacy cheat: restore one life, capped at LIVES + 2. */
export function restoreLife(state: RoundState): RoundState {
  if (state.lives >= LIVES + 2) return state;
  return { ...state, lives: state.lives + 1 };
}

/** Releases the post-guess lock on a round that is still being played. */
export function unlock(state: RoundState): RoundState {
  return state.locked && state.phase === "playing" ? { ...state, locked: false } : state;
}

export function applyGuess(
  state: RoundState,
  optionIndex: number,
): { state: RoundState; outcome: GuessOutcome } {
  const chosen = state.options[optionIndex];
  if (state.phase !== "playing" || state.locked || chosen === undefined) {
    return { state, outcome: { kind: "locked", lives: state.lives, clueCount: state.clueCount } };
  }

  if (chosen === state.answer) {
    const next: RoundState = {
      ...state,
      phase: "won",
      locked: true,
      pickedIndex: optionIndex,
      markedIndex: optionIndex,
      feedback: `It was a ${state.answer}!`,
      feedbackTone: "good",
    };
    return {
      state: next,
      outcome: { kind: "correct", chosen, lives: next.lives, clueCount: next.clueCount },
    };
  }

  const lives = state.lives - 1;
  const article = /^[aeiou]/i.test(chosen) ? "an" : "a";
  const feedback = `Not ${article} ${chosen}...`;
  if (lives <= 0) {
    const next: RoundState = {
      ...state,
      lives: 0,
      phase: "lost",
      locked: true,
      pickedIndex: optionIndex,
      feedback,
      feedbackTone: "bad",
    };
    return { state: next, outcome: { kind: "lost", chosen, lives: 0, clueCount: next.clueCount } };
  }

  const clueCount = Math.min(MAX_CLUES, state.clueCount + 1);
  const next: RoundState = {
    ...state,
    lives,
    clueCount,
    locked: true,
    pickedIndex: optionIndex,
    feedback,
    feedbackTone: "bad",
  };
  return { state: next, outcome: { kind: "wrong", chosen, lives, clueCount } };
}

/** Cheat: answers the case correctly (used by the "Solve this level" card). */
export function solveRound(state: RoundState): { state: RoundState; outcome: GuessOutcome } {
  const index = correctOptionIndex(state);
  if (index < 0 || state.phase !== "playing") {
    return { state, outcome: { kind: "locked", lives: state.lives, clueCount: state.clueCount } };
  }
  return applyGuess({ ...state, locked: false }, index);
}
