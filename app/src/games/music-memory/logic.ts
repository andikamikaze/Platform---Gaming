/*
 * Pure Music Memory rules, timing helpers and the endless generator, ported
 * from Gaming/music-memory.js. No Phaser, no DOM: reused by the scene, the
 * level campaign and the unit tests.
 */
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";

/** Four pads, exactly like the legacy Simon-style board. */
export const PADS = 4;
/** Legacy pad frequencies (C4, E4, G4, B4); audio is wired later by the shell. */
export const PAD_FREQ = [262, 330, 392, 494] as const;
export const PAD_NOTES = ["C4", "E4", "G4", "B4"] as const;

/** Levels 1-100 are handcrafted; 101+ comes from the endless generator. */
export const CAMPAIGN_LEVELS = 100;
export const MAX_LEVEL = 9999;

export interface MusicMemoryLevel extends PuzzleLevelData {
  /** The notes of the tune, each 0-3 (pad index). */
  sequence: number[];
  bpm: number;
  /** Base time a pad stays lit, in milliseconds. */
  windowMs: number;
  /** Rounds needed to clear the level (never more than sequence.length). */
  targetScore: number;
  name: string;
  endless: boolean;
}

export type RawLevelDef = Partial<Omit<MusicMemoryLevel, "objective">> | null | undefined;

/**
 * Builds `n` random pads. The caller passes a seeded RNG so gameplay helpers
 * stay deterministic and testable (the legacy game used Math.random here).
 */
export function makeSequence(n: number, random: () => number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) out.push(Math.floor(random() * PADS));
  return out;
}

/**
 * Index of the first mismatch, or -1 when the input matches seq[0..len).
 * -2 means "correct so far, keep going" (legacy checkInput).
 */
export function checkInput(input: readonly number[], seq: readonly number[]): number {
  for (let i = 0; i < input.length; i += 1) {
    if (i >= seq.length || input[i] !== seq[i]) return i;
  }
  return input.length >= seq.length ? -1 : -2;
}

export function clampLevelWindowMs(ms: number): number {
  return Math.max(180, Math.min(900, ms | 0));
}

/** Pad light duration for a level + round; each round tightens the window. */
export function levelFlashMs(
  level: Pick<MusicMemoryLevel, "windowMs" | "sequence"> | null,
  round: number,
): number {
  const base = clampLevelWindowMs(level && level.windowMs ? level.windowMs : 520);
  const len = Math.max(1, level && level.sequence ? level.sequence.length : 8);
  const r = Math.max(1, round | 0);
  const tighten = Math.floor((r - 1) * Math.max(2, (base - 200) / Math.max(8, len * 1.5)));
  return Math.max(180, base - tighten);
}

/** Silence between two notes, derived from the level BPM. */
export function levelGapMs(level: Pick<MusicMemoryLevel, "bpm"> | null): number {
  const bpm = Math.max(60, Math.min(220, (level?.bpm ?? 0) | 0 || 100));
  return Math.max(90, Math.round((60000 / bpm) * 0.35));
}

/** Legacy overloaded helper: a level object uses levelFlashMs, a number uses the round curve. */
export function flashMs(roundOrLevel: MusicMemoryLevel | number, maybeRound?: number): number {
  if (roundOrLevel && typeof roundOrLevel === "object") {
    return levelFlashMs(roundOrLevel, maybeRound ?? 1);
  }
  return Math.max(280, 580 - (Number(roundOrLevel) || 0) * 32);
}

/** Normalizes legacy level data (clamped pads, BPM, window, target). */
export function normalizeLevelDef(def: RawLevelDef, index: number): MusicMemoryLevel {
  const n = Math.max(1, index | 0 || 1);
  const seqRaw = def?.sequence;
  const sequence = (Array.isArray(seqRaw) ? seqRaw : []).map((value) => {
    const v = Number(value);
    return Number.isFinite(v) ? ((Math.round(v) % PADS) + PADS) % PADS : 0;
  });
  if (sequence.length === 0) sequence.push(0, 1, 2);
  const bpm = Math.max(60, Math.min(220, Math.round(Number(def?.bpm) || 100)));
  const windowMs = clampLevelWindowMs(Math.round(Number(def?.windowMs) || 520));
  const targetScore = Math.max(
    1,
    Math.min(sequence.length, Math.round(Number(def?.targetScore) || sequence.length)),
  );
  const endless = n > CAMPAIGN_LEVELS || Boolean(def?.endless);
  return {
    sequence,
    bpm,
    windowMs,
    targetScore,
    endless,
    name: String(
      def?.name || (n > CAMPAIGN_LEVELS ? `Endless ${n - CAMPAIGN_LEVELS}` : `Level ${n}`),
    ),
    objective: { type: "clear" },
  };
}

/** Linear congruential RNG from the legacy game; deterministic per seed. */
export function seededRand(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** Endless generator (101+), ported from the legacy generateLevel. */
export function generateLevel(levelNum: number): MusicMemoryLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, levelNum | 0);
  const rand = seededRand((n * 2654435761 + 1013904223) >>> 0);
  const extra = n - CAMPAIGN_LEVELS;
  const len = Math.min(16, 8 + Math.floor(extra / 8) + (rand() < 0.35 ? 1 : 0));
  const bpm = Math.min(210, 150 + Math.floor(extra * 1.8) + Math.floor(rand() * 12));
  const windowMs = Math.max(170, 320 - Math.floor(extra * 2.2) - Math.floor(rand() * 18));
  const sequence: number[] = [];
  let prev = Math.floor(rand() * PADS);
  for (let i = 0; i < len; i += 1) {
    let note = Math.floor(rand() * PADS);
    if (i > 0 && note === prev && rand() < 0.55) {
      note = (note + 1 + Math.floor(rand() * (PADS - 1))) % PADS;
    }
    if (i >= 2 && note === sequence[i - 1] && note === sequence[i - 2]) note = (note + 1) % PADS;
    sequence.push(note);
    prev = note;
  }
  return normalizeLevelDef(
    {
      sequence,
      bpm,
      windowMs,
      targetScore: len,
      name: `Endless ${extra}`,
      endless: true,
    },
    n,
  );
}

/** Reads a static level (1-100) or falls through to the generator (101+). */
export function getLevelDef(levelNum: number, levels: readonly RawLevelDef[]): MusicMemoryLevel {
  const n = Math.max(1, levelNum | 0);
  if (n <= levels.length) return normalizeLevelDef(levels[n - 1], n);
  return generateLevel(n);
}

/**
 * A music-memory level is valid when it is a playable pad sequence: 1-32 notes
 * in range, sane BPM/window, a target within the sequence and a name. Any such
 * sequence can always be cleared by watching and repeating it.
 */
export function isWellFormedLevel(level: MusicMemoryLevel): boolean {
  if (!level || typeof level !== "object") return false;
  const { sequence } = level;
  if (!Array.isArray(sequence) || sequence.length < 1 || sequence.length > 32) return false;
  if (!sequence.every((note) => Number.isInteger(note) && note >= 0 && note < PADS)) return false;
  if (!Number.isInteger(level.bpm) || level.bpm < 60 || level.bpm > 220) return false;
  if (!Number.isFinite(level.windowMs) || level.windowMs < 180 || level.windowMs > 900) return false;
  if (
    !Number.isInteger(level.targetScore) ||
    level.targetScore < 1 ||
    level.targetScore > sequence.length
  ) {
    return false;
  }
  if (typeof level.name !== "string" || level.name.trim().length === 0) return false;
  if (typeof level.endless !== "boolean") return false;
  return level.objective?.type === "clear";
}

/** The tune is fixed data, so a well-formed level has exactly one answer. */
export function countLevelSolutions(level: MusicMemoryLevel): number {
  return isWellFormedLevel(level) ? 1 : 0;
}
