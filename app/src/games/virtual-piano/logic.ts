/*
 * Pure Virtual Piano rules, note helpers, melody data and the endless level
 * generator, ported from Gaming/virtual-piano.js. No Phaser, no DOM: reused by
 * the scene, the campaign and the headless tests.
 */
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";

export const NAMES: readonly string[] = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

export const WHITE_SEMI: readonly number[] = [0, 2, 4, 5, 7, 9, 11];

/** Legacy octave limits for the classic keyboard. */
export const BASE_MIN = 3;
export const BASE_MAX = 5;
/** Legacy default miss allowance shown before a challenge level starts. */
export const MISTAKES = 3;

/** The Luminote keyboard spans C3 (48) to C6 (84). */
export const LOW = 48;
export const HIGH = 84;

/** Levels 1-100 are handcrafted; 101+ comes from the endless generator. */
export const CAMPAIGN_LEVELS = 100;
export const MAX_LEVEL = 9999;

export interface PianoKey {
  note: string;
  black: boolean;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function noteToMidi(note: string): number | null {
  const match = /^([A-G]#?)(\d)$/.exec(note);
  if (!match) return null;
  const name = match[1];
  const octave = match[2];
  if (name === undefined || octave === undefined) return null;
  const pitch = NAMES.indexOf(name);
  if (pitch < 0) return null;
  return (Number(octave) + 1) * 12 + pitch;
}

/** ASCII note name (C#4) used by level data and the challenge rules. */
export function midiToName(midi: number): string {
  const m = Math.round(midi);
  return `${NAMES[((m % 12) + 12) % 12] ?? "C"}${Math.floor(m / 12) - 1}`;
}

export function noteFreq(note: string | number): number | null {
  if (typeof note === "number") return 440 * Math.pow(2, (note - 69) / 12);
  const midi = noteToMidi(note);
  if (midi === null) return null;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function isBlack(note: string): boolean {
  return note.indexOf("#") >= 0;
}

/** The 24 visible keys of the classic two-octave keyboard for a base octave. */
export function buildKeys(base: number): PianoKey[] {
  const keys: PianoKey[] = [];
  for (let octave = 0; octave < 2; octave += 1) {
    for (let step = 0; step < WHITE_SEMI.length; step += 1) {
      const semi = WHITE_SEMI[step] ?? 0;
      keys.push({ note: `${NAMES[semi] ?? "C"}${base + octave}`, black: false });
      if (semi === 0 || semi === 2 || semi === 5 || semi === 7 || semi === 9) {
        keys.push({ note: `${NAMES[semi + 1] ?? "C#"}${base + octave}`, black: true });
      }
    }
  }
  return keys;
}

/* ------------------------- Luminote pitch helpers ------------------------- */

export const PITCH_NAMES: readonly string[] = [
  "C",
  "C\u266f",
  "D",
  "D\u266f",
  "E",
  "F",
  "F\u266f",
  "G",
  "G\u266f",
  "A",
  "A\u266f",
  "B",
];

export const BLACK_PC: Record<number, number> = { 1: 1, 3: 1, 6: 1, 8: 1, 10: 1 };
/** Horizontal offsets of black keys between white keys. */
export const BOFF: Record<number, number> = { 1: -0.08, 3: 0.08, 6: -0.1, 8: 0, 10: 0.1 };

export function pc(midi: number): number {
  return ((midi % 12) + 12) % 12;
}

export function isBlackMidi(midi: number): boolean {
  return Boolean(BLACK_PC[pc(midi)]);
}

/** Display name with the sharp glyph (C♯4), used by labels and HUD text. */
export function nameOf(midi: number): string {
  return `${PITCH_NAMES[pc(midi)] ?? "C"}${Math.floor(midi / 12) - 1}`;
}

export function hueOf(midi: number): number {
  return (pc(midi) * 30 + 340) % 360;
}

/** Phaser wants 0xRRGGBB numbers, so convert the same HSL palette by hand. */
export function hslToColor(hue: number, saturation: number, lightness: number): number {
  const h = (((hue % 360) + 360) % 360) / 60;
  const s = clamp(saturation, 0, 100) / 100;
  const l = clamp(lightness, 0, 100) / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const x = chroma * (1 - Math.abs((h % 2) - 1));
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 1) {
    r = chroma;
    g = x;
  } else if (h < 2) {
    r = x;
    g = chroma;
  } else if (h < 3) {
    g = chroma;
    b = x;
  } else if (h < 4) {
    g = x;
    b = chroma;
  } else if (h < 5) {
    r = x;
    b = chroma;
  } else {
    r = chroma;
    b = x;
  }
  const m = l - chroma / 2;
  const channel = (value: number): number => Math.round((value + m) * 255);
  return (channel(r) << 16) | (channel(g) << 8) | channel(b);
}

/* ----------------------------- melody parsing ----------------------------- */

const REF_BASE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C4" / "F#5" / "Bb3" / "-" -> midi or null. */
export function parseRef(note: string | null | undefined): number | null {
  if (!note || note === "-") return null;
  const match = /^([A-G])(#|b)?(\d)$/.exec(String(note).trim());
  if (!match) return null;
  const letter = match[1];
  const accidental = match[2];
  const octave = match[3];
  if (letter === undefined || octave === undefined) return null;
  const base = (REF_BASE[letter] ?? 0) + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0);
  return 12 * (Number(octave) + 1) + base;
}

export type MelodyToken = readonly [note: string | null, duration: number];

/** "E4:1 E4:1 -:0.5" -> [[note, duration], ...]. */
export function parseMelody(source: string): MelodyToken[] {
  return source
    .trim()
    .split(/\s+/)
    .map((token) => {
      const parts = token.split(":");
      const note = parts[0] === "-" ? null : (parts[0] ?? "").replace(/\+/g, " ");
      return [note, Number.parseFloat(parts[1] ?? "0")] as const;
    });
}

export interface SongEvent {
  t: number;
  n: number;
  d: number;
  mel: boolean;
}

export interface Song {
  title: string;
  by: string;
  bpm: number;
  ev: SongEvent[];
  len: number;
  legacy?: boolean;
}

/** Appends a parsed melody to an event list and returns the new time cursor. */
export function appendSequence(
  list: readonly MelodyToken[],
  start: number,
  mel: boolean,
  out: SongEvent[],
): number {
  let t = start;
  for (const [raw, duration] of list) {
    if (raw) {
      for (const note of raw.split(" ")) {
        const midi = parseRef(note);
        if (midi !== null) out.push({ t, n: midi, d: duration, mel });
      }
    }
    t += duration;
  }
  return t;
}

function odeToJoy(): Song {
  const ev: SongEvent[] = [];
  let t = 0;
  const a = "E4:1 E4:1 F4:1 G4:1 G4:1 F4:1 E4:1 D4:1 C4:1 C4:1 D4:1 E4:1 ";
  t = appendSequence(parseMelody(`${a}E4:1.5 D4:0.5 D4:2`), t, true, ev);
  t = appendSequence(parseMelody(`${a}D4:1.5 C4:0.5 C4:2`), t, true, ev);
  t = appendSequence(
    parseMelody(
      "D4:1 D4:1 E4:1 C4:1 D4:1 E4:0.5 F4:0.5 E4:1 C4:1 D4:1 E4:0.5 F4:0.5 E4:1 D4:1 C4:1 D4:1 G3:2",
    ),
    t,
    true,
    ev,
  );
  t = appendSequence(parseMelody(`${a}D4:1.5 C4:0.5 C4:2`), t, true, ev);
  return {
    title: "Ode to Joy",
    by: "Ludwig van Beethoven \u00b7 Symphony No. 9 \u00b7 1824",
    bpm: 108,
    ev,
    len: t,
  };
}

function furElise(): Song {
  const ev: SongEvent[] = [];
  const bar1 = "E5:.25 D#5:.25 E5:.25 B4:.25 D5:.25 C5:.25 ";
  const t = appendSequence(
    parseMelody(
      `E5:.25 D#5:.25 ${bar1}A4:.5 -:.25 C4:.25 E4:.25 A4:.25 B4:.5 -:.25 E4:.25 G#4:.25 B4:.25 C5:.5 -:.25 E4:.25 E5:.25 D#5:.25 ` +
        `${bar1}A4:.5 -:.25 C4:.25 E4:.25 A4:.25 B4:.5 -:.25 E4:.25 C5:.25 B4:.25 A4:1.5`,
    ),
    0,
    true,
    ev,
  );
  return {
    title: "F\u00fcr Elise",
    by: "Ludwig van Beethoven \u00b7 1810 \u00b7 the opening",
    bpm: 84,
    ev,
    len: t,
  };
}

function twinkle(): Song {
  const ev: SongEvent[] = [];
  const a = "C4:1 C4:1 G4:1 G4:1 A4:1 A4:1 G4:2 F4:1 F4:1 E4:1 E4:1 D4:1 D4:1 C4:2 ";
  const b = "G4:1 G4:1 F4:1 F4:1 E4:1 E4:1 D4:2 ";
  const t = appendSequence(parseMelody(a + b + b + a), 0, true, ev);
  return {
    title: "Twinkle, Twinkle, Little Star",
    by: "Traditional \u00b7 French melody first printed in 1761",
    bpm: 100,
    ev,
    len: t,
  };
}

function gymnopedie(): Song {
  const ev: SongEvent[] = [];
  for (let bar = 0; bar < 12; bar += 1) {
    const root = bar % 2 === 0;
    ev.push({ t: bar * 3, n: parseRef(root ? "G3" : "D3") ?? 55, d: 1, mel: false });
    const chord = root ? ["B3", "D4", "F#4"] : ["A3", "C#4", "F#4"];
    for (const note of chord) {
      if (bar >= 8 && note === "F#4") continue;
      const midi = parseRef(note);
      if (midi !== null) ev.push({ t: bar * 3 + 1, n: midi, d: 2, mel: false });
    }
  }
  for (const note of ["G3", "B3", "D4"]) {
    const midi = parseRef(note);
    if (midi !== null) ev.push({ t: 36, n: midi, d: 3, mel: false });
  }
  appendSequence(
    parseMelody("-:13 F#5:1 A5:1 G5:1 F#5:1 C#5:1 B4:1 C#5:1 D5:1 A4:3 F#4:9"),
    0,
    true,
    ev,
  );
  ev.sort((a, b) => a.t - b.t || a.n - b.n);
  return {
    title: "Gymnop\u00e9die No. 1",
    by: "Erik Satie \u00b7 1888 \u00b7 the opening, lent et douloureux",
    bpm: 70,
    ev,
    len: 39,
  };
}

/** The four public-domain melodies from the legacy Listen mode. */
export const PUBLIC_SONGS: readonly Song[] = [
  odeToJoy(),
  furElise(),
  twinkle(),
  gymnopedie(),
];

/** Original challenge melodies stay playable in Listen / Learn. */
export function classicSong(name: string, notes: readonly string[]): Song {
  const ev: SongEvent[] = [];
  let t = 0;
  for (const note of notes) {
    const midi = parseRef(note);
    if (midi !== null) ev.push({ t, n: midi, d: 0.9, mel: true });
    t += 1;
  }
  return {
    title: `${name} (Classic)`,
    by: "Virtual Piano challenge \u00b7 simple melody",
    bpm: 100,
    ev,
    len: t,
    legacy: true,
  };
}

/* --------------------------- keyboard mappings --------------------------- */

/** Legacy challenge letters -> index in buildKeys(4). */
export const KEYMAP: Record<string, number> = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 14,
  o: 15,
  l: 16,
  p: 17,
};

/** Physical codes of the Luminote keyboard rows. */
export const CODE: Record<string, number> = {
  KeyZ: 48,
  KeyS: 49,
  KeyX: 50,
  KeyD: 51,
  KeyC: 52,
  KeyV: 53,
  KeyG: 54,
  KeyB: 55,
  KeyH: 56,
  KeyN: 57,
  KeyJ: 58,
  KeyM: 59,
  Comma: 60,
  KeyL: 61,
  Period: 62,
  Semicolon: 63,
  Slash: 64,
  KeyQ: 60,
  Digit2: 61,
  KeyW: 62,
  Digit3: 63,
  KeyE: 64,
  KeyR: 65,
  Digit5: 66,
  KeyT: 67,
  Digit6: 68,
  KeyY: 69,
  Digit7: 70,
  KeyU: 71,
  KeyI: 72,
  Digit9: 73,
  KeyO: 74,
  Digit0: 75,
  KeyP: 76,
  BracketLeft: 77,
  Equal: 78,
  BracketRight: 79,
};

const SHOW: Record<string, string> = {
  KeyZ: "Z",
  KeyS: "S",
  KeyX: "X",
  KeyD: "D",
  KeyC: "C",
  KeyV: "V",
  KeyG: "G",
  KeyB: "B",
  KeyH: "H",
  KeyN: "N",
  KeyJ: "J",
  KeyM: "M",
  KeyQ: "Q",
  Digit2: "2",
  KeyW: "W",
  Digit3: "3",
  KeyE: "E",
  KeyR: "R",
  Digit5: "5",
  KeyT: "T",
  Digit6: "6",
  KeyY: "Y",
  Digit7: "7",
  KeyU: "U",
  KeyI: "I",
  Digit9: "9",
  KeyO: "O",
  Digit0: "0",
  KeyP: "P",
  BracketLeft: "[",
  Equal: "=",
  BracketRight: "]",
};

/** Keyboard shortcut shown on each midi key (physical codes win). */
export const LABEL: Record<number, string> = {};
for (const [code, label] of Object.entries(SHOW)) {
  const midi = CODE[code];
  if (midi !== undefined && LABEL[midi] === undefined) LABEL[midi] = label;
}
const OLD_SHOW: Record<string, string> = {
  a: "A",
  w: "W",
  s: "S",
  e: "E",
  d: "D",
  f: "F",
  t: "T",
  g: "G",
  y: "Y",
  h: "H",
  u: "U",
  j: "J",
  k: "K",
  o: "O",
  l: "L",
  p: "P",
};
const OLD_KEYS = buildKeys(4);
for (const [key, label] of Object.entries(OLD_SHOW)) {
  const index = KEYMAP[key];
  const oldKey = index === undefined ? undefined : OLD_KEYS[index];
  if (!oldKey) continue;
  const midi = noteToMidi(oldKey.note);
  if (midi !== null && LABEL[midi] === undefined) LABEL[midi] = label;
}

/* -------------------------------- levels --------------------------------- */

export interface VirtualPianoLevel extends PuzzleLevelData {
  /** The melody, as note names (C#4 ...). */
  notes: string[];
  bpm: number;
  /** Legacy timing window in ms (kept as level metadata). */
  windowMs: number;
  /** Accuracy percentage needed to pass (legacy 55-100). */
  targetScore: number;
  name: string;
  endless: boolean;
}

export interface RawVirtualPianoLevel {
  name?: string;
  bpm?: number;
  windowMs?: number;
  targetScore?: number;
  notes?: readonly string[];
  endless?: boolean;
}

export type RawLevelDef = RawVirtualPianoLevel | null | undefined;

/** Normalizes legacy level data into a playable, serialisable level. */
export function normalizeLevelDef(def: RawLevelDef, index: number): VirtualPianoLevel {
  const n = Math.max(1, index | 0 || 1);
  const notes: string[] = [];
  for (const raw of def?.notes ?? []) {
    const note = String(raw).trim();
    if (noteToMidi(note) !== null) notes.push(note);
  }
  if (notes.length === 0) notes.push("C4", "D4", "E4");
  return {
    notes,
    bpm: clamp(Math.round(Number(def?.bpm) || 60), 30, 240),
    windowMs: clamp(Math.round(Number(def?.windowMs) || 400), 60, 2000),
    targetScore: clamp(Math.round(Number(def?.targetScore) || 60), 1, 100),
    name: String(def?.name || (n > CAMPAIGN_LEVELS ? `Endless ${n}` : `Level ${n}`)),
    endless: n > CAMPAIGN_LEVELS || Boolean(def?.endless),
    objective: { type: "clear" },
  };
}

/** Legacy seeded RNG (xor-shift style), deterministic for every level number. */
export function vpSeeded(seed: number): () => number {
  let x = (seed | 0) ^ 0x6d2b79f5;
  return () => {
    x |= 0;
    x = (x + 0x6d2b79f5) | 0;
    let t = Math.imul(x ^ (x >>> 15), 1 | x);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Endless generator (101+), ported from the legacy generateEndlessLevel. */
export function generateEndlessLevel(levelNum: number): VirtualPianoLevel {
  const lvl = Math.max(CAMPAIGN_LEVELS + 1, levelNum | 0);
  const rnd = vpSeeded(lvl * 1013 + 77);
  const extra = lvl - CAMPAIGN_LEVELS - 1;
  const tier = Math.floor(extra / 25);
  const len = clamp(24 + Math.floor(extra / 8), 24, 40);
  const bpm = clamp(150 + Math.floor(extra * 0.6), 150, 190);
  const windowMs = clamp(220 - Math.floor(extra * 0.5), 90, 220);
  const targetScore = 100;
  const baseOct = 4 + (tier % 2);
  const midiBase = 12 * (baseOct + 1);
  const scales: readonly (readonly number[])[] = [
    [0, 2, 4, 5, 7, 9, 11, 12],
    [0, 2, 3, 5, 7, 8, 10, 12],
    [0, 3, 5, 6, 7, 10, 12],
    [0, 2, 4, 7, 9, 12, 14],
  ];
  const scale = scales[tier % scales.length] ?? scales[0] ?? [0, 2, 4, 5, 7, 9, 11, 12];
  const notes: string[] = [];
  for (let step = 0; step < len; step += 1) {
    const degree = scale[Math.floor(rnd() * scale.length)] ?? 0;
    const wiggle = Math.floor(rnd() * 3) - 1;
    let midi = midiBase + degree + wiggle + (step % 4 === 0 ? Math.floor(rnd() * 5) - 2 : 0);
    midi = clamp(midi, LOW, HIGH);
    notes.push(midiToName(midi));
  }
  return normalizeLevelDef(
    {
      name: `Endless ${lvl}`,
      bpm,
      windowMs,
      targetScore,
      notes,
      endless: true,
    },
    lvl,
  );
}

/** Reads a static level (1-100) or falls through to the generator (101+). */
export function getLevelDef(levelNum: number, levels: readonly RawLevelDef[]): VirtualPianoLevel {
  const n = Math.max(1, levelNum | 0);
  if (n <= levels.length) return normalizeLevelDef(levels[n - 1], n);
  return generateEndlessLevel(n);
}

/**
 * A level is well formed when it is a repeatable melody: 1-64 known notes
 * inside the C3-C6 keyboard, sane tempo/window, an accuracy target and a name.
 */
export function isWellFormedLevel(level: VirtualPianoLevel): boolean {
  if (!level || typeof level !== "object") return false;
  const { notes } = level;
  if (!Array.isArray(notes) || notes.length < 1 || notes.length > 64) return false;
  if (
    !notes.every((note) => {
      const midi = noteToMidi(note);
      return midi !== null && midi >= LOW && midi <= HIGH;
    })
  ) {
    return false;
  }
  if (!Number.isInteger(level.bpm) || level.bpm < 30 || level.bpm > 240) return false;
  if (!Number.isFinite(level.windowMs) || level.windowMs < 60 || level.windowMs > 2000) return false;
  if (
    !Number.isInteger(level.targetScore) ||
    level.targetScore < 1 ||
    level.targetScore > 100
  ) {
    return false;
  }
  if (typeof level.name !== "string" || level.name.trim().length === 0) return false;
  if (typeof level.endless !== "boolean") return false;
  return level.objective?.type === "clear";
}

/** The melody is fixed data, so a well-formed level has exactly one answer. */
export function countLevelSolutions(level: VirtualPianoLevel): number {
  return isWellFormedLevel(level) ? 1 : 0;
}

/* ------------------------------ challenge math --------------------------- */

/** Misses allowed by a level: legacy ceil(total * (100 - target) / 100), min 1. */
export function allowedMistakes(totalNotes: number, targetScore: number): number {
  const total = Math.max(1, totalNotes | 0 || 1);
  const target = clamp(targetScore, 0, 100);
  return Math.max(1, Math.ceil((total * Math.max(0, 100 - target)) / 100));
}

/** Legacy accuracy: share of the melody already repeated. */
export function challengeAccuracy(progress: number, totalNotes: number): number {
  if (totalNotes <= 0) return 0;
  return Math.round((clamp(progress, 0, totalNotes) / totalNotes) * 100);
}

/** Challenge letters -> midi values on the classic C4-B5 keyboard. */
export function challengeKeyMap(): Map<string, number> {
  const map = new Map<string, number>();
  const keys = buildKeys(4);
  for (const [letter, index] of Object.entries(KEYMAP)) {
    const key = keys[index];
    if (!key) continue;
    const midi = noteToMidi(key.note);
    if (midi !== null) map.set(letter, midi);
  }
  return map;
}
