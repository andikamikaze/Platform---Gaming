/*
 * Pure EDM Pad rules, ported from Gaming/edm-pad.js: 8 synth pads, a 16-step
 * sequencer, greedy echo matching and the campaign timing helpers. No Phaser,
 * no DOM, so the scene, the session, the level generator and the tests share it.
 */

export const PADS = 8;
export const STEPS = 16;
export const LIVES = 3;
export const TOL = 1;
export const BASE_STEP_MS = 150;
export const MAX_HITS = 64;
export const MAX_EVENTS = 8;

/** Legacy phase lengths, in sequencer cycles. */
export const PHASE_CYCLES = { preview: 2, input: 2 } as const;
export type EdmPhaseName = keyof typeof PHASE_CYCLES;

export const PAD_LABELS = [
  "Kick",
  "Snare",
  "Hat",
  "Clap",
  "Bass C",
  "Bass F",
  "Stab",
  "Lead",
] as const;

export const PAD_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8"] as const;

/** Legacy pad palette (used by the Phaser view and the step strip). */
export const PAD_HUES = [
  "#f472b6",
  "#fb923c",
  "#facc15",
  "#4ade80",
  "#38bdf8",
  "#a78bfa",
  "#f87171",
  "#2dd4bf",
] as const;

export interface EdmEvent {
  step: number;
  pad: number;
}

export interface EdmHit extends EdmEvent {
  /** Sequencer cycle the hit happened in (input phase has 2). */
  cycle: number;
}

export interface MatchResult {
  matched: number;
  extras: number;
  total: number;
}

export interface EchoJudgement extends MatchResult {
  ok: boolean;
  target: number;
}

/** Circular distance on the 16-step ring (legacy circDiff). */
export function circDiff(a: number, b: number): number {
  const d = Math.abs(a - b) % STEPS;
  return Math.min(d, STEPS - d);
}

/** One step in ms: 16th notes at the level BPM (legacy levelStepMs). */
export function levelStepMs(bpm: number): number {
  const safe = Math.max(60, Math.min(220, Number(bpm) || 100));
  return Math.round(60000 / safe / 4);
}

export function levelTol(tol: number): number {
  const value = Number(tol);
  return Number.isFinite(value) ? Math.max(0, Math.min(3, value)) : TOL;
}

export function levelTarget(targetScore: number, eventCount: number): number {
  const target = Number(targetScore);
  const count = Math.max(0, eventCount);
  return Math.max(1, Math.min(count || 1, Number.isFinite(target) ? target : count || 1));
}

export function clampPad(pad: number): number {
  return Math.max(0, Math.min(PADS - 1, Math.floor(Number(pad) || 0)));
}

export function normalizeEvent(raw: { step?: number; pad?: number }): EdmEvent {
  const step = Math.floor(Number(raw.step) || 0);
  return {
    step: ((step % STEPS) + STEPS) % STEPS,
    pad: clampPad(Number(raw.pad) || 0),
  };
}

/**
 * Greedy one-to-one echo matching (legacy matchEvents): a player hit matches a
 * target event when the pad is equal and the step is within `tol`.
 */
export function matchEvents(
  player: readonly EdmEvent[],
  target: readonly EdmEvent[],
  tol: number,
): MatchResult {
  const used = new Array<boolean>(target.length).fill(false);
  let matched = 0;
  for (const hit of player) {
    for (let index = 0; index < target.length; index += 1) {
      if (used[index]) continue;
      const event = target[index];
      if (!event) continue;
      if (event.pad === hit.pad && circDiff(event.step, hit.step) <= tol) {
        used[index] = true;
        matched += 1;
        break;
      }
    }
  }
  return { matched, extras: player.length - matched, total: target.length };
}

/** Best cycle of the echo window, plus the pass/fail decision (legacy judge). */
export function judgeEcho(
  hits: readonly EdmHit[],
  target: readonly EdmEvent[],
  tol: number,
  cycles: number,
  targetScore: number,
): EchoJudgement {
  let best: MatchResult = { matched: -1, extras: 0, total: target.length };
  for (let cycle = 0; cycle < cycles; cycle += 1) {
    const result = matchEvents(
      hits.filter((hit) => hit.cycle === cycle),
      target,
      tol,
    );
    if (result.matched > best.matched || (result.matched === best.matched && result.extras < best.extras)) {
      best = result;
    }
  }
  if (best.matched < 0) best = { matched: 0, extras: 0, total: target.length };
  const needed = levelTarget(targetScore, target.length);
  return { ...best, ok: best.matched >= needed, target: needed };
}

/** A perfect player echo: one hit per target event, in the first cycle. */
export function perfectEcho(target: readonly EdmEvent[]): EdmHit[] {
  return target.map((event) => ({ step: event.step, pad: event.pad, cycle: 0 }));
}

/**
 * Legacy LCG used by the endless generator. Same sequence as
 * `s = (s * 1664525 + 1013904223) >>> 0` in the old file.
 */
export function createLegacyRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}
