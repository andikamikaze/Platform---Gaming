/*
 * Pure Beat Maker rules shared by the scene, the level campaign and the
 * tests. Ported from Gaming/beat-maker.js. No Phaser, no DOM.
 */

export const ROWS = 8;
export const STEPS = 16;
export const DEFAULT_BPM = 120;
export const MIN_BPM = 60;
export const MAX_BPM = 200;
export const CAMPAIGN_LEVELS = 100;
export const MAX_CHAIN = 64;

export interface BeatCell {
  /** Track row, 0..ROWS-1. */
  r: number;
  /** Step column, 0..STEPS-1. */
  s: number;
}

export interface Track {
  name: string;
  hue: string;
}

/** Drum lanes, in legacy order. */
export const TRACKS: readonly Track[] = [
  { name: "Kick", hue: "#e2635c" },
  { name: "Snare", hue: "#e89a5b" },
  { name: "Clap", hue: "#d9c26a" },
  { name: "Hat", hue: "#8fbf7f" },
  { name: "OpenHat", hue: "#63b8a6" },
  { name: "Tom", hue: "#6fa8dc" },
  { name: "Rim", hue: "#9d8fd8" },
  { name: "Cowbell", hue: "#d18fc4" },
];

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function cellKey(r: number, s: number): number {
  return r * STEPS + s;
}

export function seqKey(seq: readonly BeatCell[]): string {
  return seq
    .map((cell) => `${cell.r}:${cell.s}`)
    .sort()
    .join("|");
}

export function isValidCell(r: number, s: number): boolean {
  return Number.isInteger(r) && Number.isInteger(s) && r >= 0 && r < ROWS && s >= 0 && s < STEPS;
}

/** Legacy mulberry32 PRNG: deterministic level generation without Math.random(). */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** One 16th-note step in milliseconds (4 steps per beat). */
export function stepMs(bpm: number): number {
  return 60000 / Math.max(1, bpm) / 4;
}

export function cellSet(seq: readonly BeatCell[]): Set<number> {
  const set = new Set<number>();
  for (const cell of seq) set.add(cellKey(cell.r, cell.s));
  return set;
}

export function hasCell(seq: readonly BeatCell[], r: number, s: number): boolean {
  const key = cellKey(r, s);
  return seq.some((cell) => cellKey(cell.r, cell.s) === key);
}

/** Adds or removes one pad and reports whether it is now switched on. */
export function toggleCell(seq: readonly BeatCell[], r: number, s: number): { seq: BeatCell[]; on: boolean } {
  const copy = seq.map((cell) => ({ ...cell }));
  if (!isValidCell(r, s)) return { seq: copy, on: false };
  const key = cellKey(r, s);
  const index = copy.findIndex((cell) => cellKey(cell.r, cell.s) === key);
  if (index >= 0) {
    copy.splice(index, 1);
    return { seq: copy, on: false };
  }
  copy.push({ r, s });
  return { seq: copy, on: true };
}

/** Legacy makeLevel cleanup: clamp, dedupe and sort by step then track. */
export function sanitizeSeq(seq: readonly BeatCell[]): BeatCell[] {
  const clean: BeatCell[] = [];
  const seen = new Set<number>();
  for (const cell of seq) {
    const r = clamp(Math.trunc(cell.r) || 0, 0, ROWS - 1);
    const s = clamp(Math.trunc(cell.s) || 0, 0, STEPS - 1);
    const key = cellKey(r, s);
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push({ r, s });
  }
  clean.sort((a, b) => a.s - b.s || a.r - b.r);
  return clean;
}

/** Legacy campaign score: hits minus half a point per wrong pad, as a percentage. */
export function calcCampaignScore(targetSeq: readonly BeatCell[], playerSeq: readonly BeatCell[]): number {
  const target = cellSet(targetSeq);
  const player = cellSet(playerSeq);
  let hit = 0;
  for (const key of target) if (player.has(key)) hit += 1;
  const wrong = Math.max(0, player.size - hit);
  const total = Math.max(1, target.size);
  return clamp(Math.round(((hit - wrong * 0.5) / total) * 100), 0, 100);
}

/** First target pad the player has not placed yet (hint cheat). */
export function hintCell(targetSeq: readonly BeatCell[], playerSeq: readonly BeatCell[]): BeatCell | null {
  const player = cellSet(playerSeq);
  for (const cell of targetSeq) {
    if (!player.has(cellKey(cell.r, cell.s))) return { r: cell.r, s: cell.s };
  }
  return null;
}
