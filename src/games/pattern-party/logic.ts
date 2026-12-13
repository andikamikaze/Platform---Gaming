/*
 * Pure Pattern Party rules, pattern generator and validators, ported from
 * Gaming/pattern-party.js. No Phaser, no DOM: reused by the scene, the level
 * campaign and the unit tests.
 */

export const SHAPES = ["circle", "square", "triangle", "diamond", "star"] as const;
export type Shape = (typeof SHAPES)[number];

export const COLORS = ["red", "blue", "yellow", "green", "purple"] as const;
export type Color = (typeof COLORS)[number];

export interface PatternTile {
  shape: Shape;
  color: Color;
}

export type PatternKind =
  | "ab"
  | "abColor"
  | "abc"
  | "aab"
  | "aabb"
  | "abb"
  | "abcColor"
  | "abSync"
  | "wave"
  | "abcd"
  | "mix23"
  | "mix32";

/** Rule labels from the legacy game. */
export const LABELS: Record<PatternKind, string> = {
  ab: "Alternating shapes",
  abColor: "Alternating colors",
  abc: "Three-shape cycle",
  aab: "Two-and-one rhythm",
  aabb: "Pair rhythm",
  abb: "One-and-two rhythm",
  abcColor: "Three-color cycle",
  abSync: "Shapes + colors together",
  wave: "Bouncing pattern",
  abcd: "Four-shape cycle",
  mix23: "Mixed cycles: 2 shapes x 3 colors",
  mix32: "Mixed cycles: 3 shapes x 2 colors",
};

/** Levels 1-100 are handcrafted; 101+ comes from the endless generator. */
export const CAMPAIGN_LEVELS = 100;

export function tile(shape: Shape, color: Color): PatternTile {
  return { shape, color };
}

export function cloneTile(t: PatternTile): PatternTile {
  return { shape: t.shape, color: t.color };
}

export function tileKey(t: PatternTile): string {
  return `${t.shape}:${t.color}`;
}

/** xorshift32 + avalanche mix, deterministic per seed (legacy makeRng). */
export function makeRng(seed: number): () => number {
  let s = (Math.imul(seed >>> 0, 2654435761) + 2) >>> 0;
  s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) >>> 0;
  s = Math.imul(s ^ (s >>> 12), 0x297a2d39) >>> 0;
  s = (s ^ (s >>> 15)) >>> 0;
  if (s === 0) s = 0x9e3779b9;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 4294967296;
  };
}

/** Fisher-Yates with a seeded RNG; never mutates the input (legacy shuffle). */
export function shuffle<T>(arr: readonly T[], r: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(r() * (i + 1));
    const current = a[i];
    const target = a[j];
    if (current === undefined || target === undefined) continue;
    a[i] = target;
    a[j] = current;
  }
  return a;
}

export interface PatternShape {
  readonly seq: readonly PatternTile[];
  readonly options: readonly PatternTile[];
  readonly answerIdx: number;
  readonly kind: PatternKind;
}

/** Legacy check(): the picked option index is the answer index. */
export function check(pattern: Pick<PatternShape, "answerIdx">, index: number): boolean {
  return index === pattern.answerIdx;
}

/**
 * The tile that continues the shown sequence for a known rule. `shown` is the
 * four visible tiles; the answer is the fifth.
 */
export function expectedNext(kind: PatternKind, shown: readonly PatternTile[]): PatternTile | null {
  if (shown.length < 4) return null;
  const a = shown[0];
  const b = shown[1];
  if (!a || !b) return null;

  switch (kind) {
    case "ab":
    case "abColor":
    case "abSync":
    case "aab":
    case "aabb":
    case "wave":
    case "abcd":
      return cloneTile(a);
    case "abc":
    case "abcColor":
    case "abb":
      return cloneTile(b);
    case "mix23":
      return { shape: a.shape, color: b.color };
    case "mix32":
      return { shape: b.shape, color: a.color };
  }
}

/** How many options continue the sequence; 1 means the answer is unambiguous. */
export function countPatternSolutions(pattern: Pick<PatternShape, "seq" | "options" | "kind">): number {
  const expected = expectedNext(pattern.kind, pattern.seq.slice(0, 4));
  if (!expected) return 0;
  const key = tileKey(expected);
  return pattern.options.filter((option) => tileKey(option) === key).length;
}

function isPatternTile(value: PatternTile): boolean {
  if (!value || typeof value !== "object") return false;
  const shape: unknown = value.shape;
  const color: unknown = value.color;
  return (
    typeof shape === "string" &&
    (SHAPES as readonly string[]).includes(shape) &&
    typeof color === "string" &&
    (COLORS as readonly string[]).includes(color)
  );
}

/** Full structural + rule check for one pattern. */
export function isWellFormedPattern(pattern: PatternShape): boolean {
  const { seq, options, answerIdx } = pattern;
  if (seq.length !== 5 || options.length !== 3) return false;
  if (!Number.isInteger(answerIdx) || answerIdx < 0 || answerIdx >= options.length) return false;
  if (![...seq, ...options].every(isPatternTile)) return false;
  if (new Set(options.map(tileKey)).size !== options.length) return false;

  const expected = expectedNext(pattern.kind, seq.slice(0, 4));
  if (!expected) return false;
  const expectedKey = tileKey(expected);
  const answer = seq[4];
  if (!answer || tileKey(answer) !== expectedKey) return false;
  const chosen = options[answerIdx];
  if (!chosen || tileKey(chosen) !== expectedKey) return false;
  return countPatternSolutions(pattern) === 1;
}

export interface GeneratedPattern {
  seq: PatternTile[];
  options: PatternTile[];
  answerIdx: number;
  timer: number;
  kind: PatternKind;
  label: string;
}

/**
 * Endless generator (101+), ported from the legacy generateEndlessLevel. The
 * same level number always produces the same pattern.
 */
export function generateEndlessLevel(n: number): GeneratedPattern {
  const id = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(n || CAMPAIGN_LEVELS + 1));
  const seed = (Math.imul(id, 0x9e3779b9) ^ 0xa53c9e1d) >>> 0;
  const r = makeRng(seed);
  const pick = <T>(list: readonly T[]): T => {
    const value = list[Math.floor(r() * list.length) % list.length];
    if (value === undefined) throw new Error("Cannot pick from an empty list");
    return value;
  };
  const other = <T>(list: readonly T[], not: T): T => pick(list.filter((x) => x !== not));
  const sample = <T>(list: readonly T[], k: number): T[] => shuffle(list, r).slice(0, k);

  const tier = id - CAMPAIGN_LEVELS;
  const pool: PatternKind[] =
    tier <= 20
      ? ["abSync", "wave", "abcd", "abcColor"]
      : tier <= 50
        ? ["abSync", "wave", "abcd", "mix23", "mix32"]
        : ["mix23", "mix32", "abSync", "wave", "abcd"];
  const kind = pick(pool);
  const col = pick(COLORS);

  let seq: PatternTile[];
  let answer: PatternTile;
  let focus: "shape" | "color" | "both";

  if (kind === "ab") {
    const a = pick(SHAPES);
    const b = other(SHAPES, a);
    const A = tile(a, col);
    const B = tile(b, col);
    seq = [A, B, A, B];
    answer = A;
    focus = "shape";
  } else if (kind === "abColor") {
    const s = pick(SHAPES);
    const ca = pick(COLORS);
    const cb = other(COLORS, ca);
    const A = tile(s, ca);
    const B = tile(s, cb);
    seq = [A, B, A, B];
    answer = A;
    focus = "color";
  } else if (kind === "abc") {
    const [a = "circle", b = "square", c = "triangle"] = sample(SHAPES, 3);
    const t0 = tile(a, col);
    const t1 = tile(b, col);
    const t2 = tile(c, col);
    seq = [t0, t1, t2, t0];
    answer = t1;
    focus = "shape";
  } else if (kind === "aab") {
    const a = pick(SHAPES);
    const b = other(SHAPES, a);
    const A = tile(a, col);
    const B = tile(b, col);
    seq = [A, A, B, A];
    answer = A;
    focus = "shape";
  } else if (kind === "aabb") {
    const a = pick(SHAPES);
    const b = other(SHAPES, a);
    const A = tile(a, col);
    const B = tile(b, col);
    seq = [A, A, B, B];
    answer = A;
    focus = "shape";
  } else if (kind === "abb") {
    const a = pick(SHAPES);
    const b = other(SHAPES, a);
    const A = tile(a, col);
    const B = tile(b, col);
    seq = [A, B, B, A];
    answer = B;
    focus = "shape";
  } else if (kind === "abcColor") {
    const s = pick(SHAPES);
    const [c0 = "red", c1 = "blue", c2 = "yellow"] = sample(COLORS, 3);
    const t0 = tile(s, c0);
    const t1 = tile(s, c1);
    const t2 = tile(s, c2);
    seq = [t0, t1, t2, t0];
    answer = t1;
    focus = "color";
  } else if (kind === "abSync") {
    const a = pick(SHAPES);
    const b = other(SHAPES, a);
    const ca = pick(COLORS);
    const cb = other(COLORS, ca);
    const A = tile(a, ca);
    const B = tile(b, cb);
    seq = [A, B, A, B];
    answer = A;
    focus = "both";
  } else if (kind === "wave") {
    const [a = "circle", b = "square", c = "triangle"] = sample(SHAPES, 3);
    const A = tile(a, col);
    const B = tile(b, col);
    const C = tile(c, col);
    seq = [A, B, C, B];
    answer = A;
    focus = "shape";
  } else if (kind === "abcd") {
    const [a = "circle", b = "square", c = "triangle", d = "diamond"] = sample(SHAPES, 4);
    const t0 = tile(a, col);
    const t1 = tile(b, col);
    const t2 = tile(c, col);
    const t3 = tile(d, col);
    seq = [t0, t1, t2, t3];
    answer = t0;
    focus = "shape";
  } else if (kind === "mix23") {
    const [a = "circle", b = "square"] = sample(SHAPES, 2);
    const [c0 = "red", c1 = "blue", c2 = "yellow"] = sample(COLORS, 3);
    seq = [tile(a, c0), tile(b, c1), tile(a, c2), tile(b, c0)];
    answer = tile(a, c1);
    focus = "both";
  } else {
    const [a = "circle", b = "square", c = "triangle"] = sample(SHAPES, 3);
    const [c0 = "red", c1 = "blue"] = sample(COLORS, 2);
    seq = [tile(a, c0), tile(b, c1), tile(c, c0), tile(a, c1)];
    answer = tile(b, c0);
    focus = "both";
  }

  let distractors: PatternTile[];
  if (focus === "shape") {
    distractors = shuffle(
      SHAPES.filter((s) => s !== answer.shape).map((s) => tile(s, answer.color)),
      r,
    ).slice(0, 2);
  } else if (focus === "color") {
    distractors = shuffle(
      COLORS.filter((c) => c !== answer.color).map((c) => tile(answer.shape, c)),
      r,
    ).slice(0, 2);
  } else {
    const nearMisses: PatternTile[] = [];
    for (const s of SHAPES) {
      for (const c of COLORS) {
        const shared = (s === answer.shape ? 1 : 0) + (c === answer.color ? 1 : 0);
        if (shared === 1) nearMisses.push(tile(s, c));
      }
    }
    distractors = shuffle(nearMisses, r).slice(0, 2);
  }

  if (distractors.length < 2) {
    outer: for (const s of SHAPES) {
      for (const c of COLORS) {
        const candidate = tile(s, c);
        if (
          tileKey(candidate) !== tileKey(answer) &&
          !distractors.some((d) => tileKey(d) === tileKey(candidate))
        ) {
          distractors.push(candidate);
          if (distractors.length === 2) break outer;
        }
      }
    }
  }

  seq = [...seq, answer];
  const first = distractors[0];
  const second = distractors[1];
  if (!first || !second) throw new Error("Pattern generator could not build distractors");

  const options = shuffle([answer, first, second], r);
  const answerIdx = options.findIndex((option) => tileKey(option) === tileKey(answer));
  // Endless timer ramps down gently, floor at 6s for kid-fair play.
  const timer = Math.max(6, 12 - Math.floor(tier / 25));
  return { seq, options, answerIdx, timer, kind, label: LABELS[kind] };
}
