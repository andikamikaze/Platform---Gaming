/*
 * Pure Shape Sorter rules ported from Gaming/shape-sorter.js. No Phaser, no
 * DOM: reused by the scene, the level campaign, the validator and unit tests.
 *
 * A puzzle shows a prompt, an item and four bins; exactly one bin matches.
 * The match is a two-seat race: a correct pick scores a point, a wrong pick
 * costs a heart, and the first seat to TARGET points (or the last seat with
 * hearts left) wins.
 */

export const SHAPES = ["circle", "square", "triangle", "star"] as const;
export type ShapeKind = (typeof SHAPES)[number];

export const COLORS = [
  { name: "RED", hex: "#ef4444" },
  { name: "ORANGE", hex: "#f97316" },
  { name: "YELLOW", hex: "#eab308" },
  { name: "GREEN", hex: "#22c55e" },
  { name: "BLUE", hex: "#3b82f6" },
  { name: "PURPLE", hex: "#8b5cf6" },
] as const;
export type ColorName = (typeof COLORS)[number]["name"];

export const NUM_WORD = ["ONE", "TWO", "THREE", "FOUR"] as const;

/** Points needed to win a match. */
export const TARGET = 8;
/** Hearts each seat starts with. */
export const HEARTS = 3;
/** Heart cap for the +1 heart cheat. */
export const MAX_HEARTS = 5;
/** Legacy tier step: every 6 puzzles the endless pool widens. */
export const LEVEL_STEP = 6;
/** Normal bot accuracy. */
export const BOT_ACCURACY = 0.78;
/** Bot accuracy while the "Clumsy bot" cheat is on. */
export const BOT_ACCURACY_DIZZY = 0.12;

export const PUZZLE_KINDS = ["shape", "color", "word", "count", "pattern", "odd"] as const;
export type PuzzleKind = (typeof PUZZLE_KINDS)[number];

export interface KindMeta {
  readonly label: string;
  readonly prompt: string;
  readonly hint: string;
}

export const KIND_META: Record<PuzzleKind, KindMeta> = {
  shape: { label: "SHAPES", prompt: "MATCH THE SHAPE", hint: "Tap the bin with the same shape." },
  color: { label: "COLORS", prompt: "MATCH THE COLOR", hint: "Tap the bin with the same color." },
  word: { label: "WORDS", prompt: "FIND ITS NAME", hint: "Look at the shape, then tap its name." },
  count: { label: "COUNTING", prompt: "COUNT THE SHAPES", hint: "Count the shapes, then tap that number." },
  pattern: { label: "PATTERNS", prompt: "FINISH THE PATTERN", hint: "What comes next? Tap the missing shape." },
  odd: { label: "ODD ONE", prompt: "SPOT THE ODD ONE", hint: "Three are the same \u2014 tap the different one." },
};

export type BinType = "shape" | "color" | "word" | "count";

export interface Bin {
  type: BinType;
  value: string | number;
  label: string;
  sub?: string;
}

/** A shape bin (used by the shape, word, pattern and odd-one-out puzzles). */
export interface ShapeBin extends Bin {
  type: "shape" | "word";
  value: ShapeKind;
}

export interface PuzzleItem {
  shape?: ShapeKind;
  color?: string;
  n?: number;
  seq?: ShapeKind[];
  cells?: ShapeKind[];
}

export interface Ghost {
  shape: ShapeKind;
  color: string;
}

/** One shape-sorter puzzle: the item to sort, four bins and the answer. */
export interface ShapeSorterPuzzle {
  kind: PuzzleKind;
  label: string;
  prompt: string;
  hint: string;
  bins: Bin[];
  /** Index into bins; always the only matching bin. */
  answer: number;
  item: PuzzleItem;
  ghost: Ghost;
  endless?: boolean;
}

/* ------------------------------ legacy builders ------------------------------ */

export function colorHex(name: ColorName): string {
  return COLORS.find((entry) => entry.name === name)?.hex ?? "#334155";
}

function basePuzzle(
  kind: PuzzleKind,
  bins: Bin[],
  answer: number,
  item: PuzzleItem,
  ghost: Ghost,
): ShapeSorterPuzzle {
  const meta = KIND_META[kind];
  return { kind, label: meta.label, prompt: meta.prompt, hint: meta.hint, bins, answer, item, ghost };
}

/** Legacy mkShape: a shape item sorted into the matching shape bin. */
export function makeShapePuzzle(answerShape: ShapeKind, colorName: ColorName): ShapeSorterPuzzle {
  const bins: Bin[] = SHAPES.map((shape) => ({
    type: "shape",
    value: shape,
    label: shape.toUpperCase(),
  }));
  const color = colorHex(colorName);
  return basePuzzle(
    "shape",
    bins,
    SHAPES.indexOf(answerShape),
    { shape: answerShape, color },
    { shape: answerShape, color },
  );
}

/** Legacy color rotation table (indexed by level id). */
const COLOR_SETS: readonly (readonly ColorName[])[] = [
  ["RED", "BLUE", "GREEN", "YELLOW"],
  ["RED", "ORANGE", "GREEN", "PURPLE"],
  ["BLUE", "YELLOW", "GREEN", "PURPLE"],
  ["RED", "BLUE", "YELLOW", "PURPLE"],
  ["ORANGE", "BLUE", "GREEN", "YELLOW"],
  ["RED", "ORANGE", "BLUE", "GREEN"],
];

/** Legacy mkColor: four distinct color bins that always include the answer. */
export function makeColorPuzzle(id: number, itemShape: ShapeKind, colorName: ColorName): ShapeSorterPuzzle {
  const rotation =
    COLOR_SETS[((id % COLOR_SETS.length) + COLOR_SETS.length) % COLOR_SETS.length] ?? COLOR_SETS[0] ?? [];
  let picks: ColorName[] = rotation.includes(colorName)
    ? [...rotation]
    : ([colorName, "RED", "BLUE", "GREEN"] as ColorName[])
        .filter((value, index, all) => all.indexOf(value) === index)
        .slice(0, 4);
  for (const color of COLORS) {
    if (picks.length >= 4) break;
    if (!picks.includes(color.name)) picks.push(color.name);
  }
  picks = picks.slice(0, 4);

  const bins: Bin[] = picks.map((name) => ({ type: "color", value: colorHex(name), label: name }));
  const color = colorHex(colorName);
  return basePuzzle(
    "color",
    bins,
    picks.indexOf(colorName),
    { shape: itemShape, color },
    { shape: itemShape, color },
  );
}

/** Legacy mkWord: a shape item sorted into the bin showing its name. */
export function makeWordPuzzle(shape: ShapeKind, colorName: ColorName): ShapeSorterPuzzle {
  const bins: Bin[] = SHAPES.map((value) => ({ type: "word", value, label: value.toUpperCase() }));
  const color = colorHex(colorName);
  return basePuzzle(
    "word",
    bins,
    SHAPES.indexOf(shape),
    { shape, color },
    { shape, color },
  );
}

/** Legacy mkCount: n shapes sorted into the bin with that number. */
export function makeCountPuzzle(n: number, shape: ShapeKind, colorName: ColorName): ShapeSorterPuzzle {
  const bins: Bin[] = [1, 2, 3, 4].map((value) => ({
    type: "count",
    value,
    label: String(value),
    sub: NUM_WORD[value - 1],
  }));
  const color = colorHex(colorName);
  return basePuzzle(
    "count",
    bins,
    n - 1,
    { n, shape, color },
    { shape, color },
  );
}

/** Legacy mkPattern: five visible shapes, tap the shape that comes next. */
export function makePatternPuzzle(seq: ShapeKind[], next: ShapeKind): ShapeSorterPuzzle {
  const bins: Bin[] = SHAPES.map((shape) => ({
    type: "shape",
    value: shape,
    label: shape.toUpperCase(),
  }));
  return basePuzzle(
    "pattern",
    bins,
    SHAPES.indexOf(next),
    { seq: seq.slice() },
    { shape: next, color: "#334155" },
  );
}

/** Legacy mkOdd: four cells, three alike; tap the different shape. */
export function makeOddPuzzle(cells: ShapeKind[], odd: ShapeKind, colorName: ColorName): ShapeSorterPuzzle {
  const bins: Bin[] = SHAPES.map((shape) => ({
    type: "shape",
    value: shape,
    label: shape.toUpperCase(),
  }));
  const color = colorHex(colorName);
  return basePuzzle(
    "odd",
    bins,
    SHAPES.indexOf(odd),
    { cells: cells.slice(), color },
    { shape: odd, color },
  );
}

/* ------------------------------ deterministic RNG ------------------------------ */

/** mulberry32 - the same small PRNG the legacy game used across clients. */
export function createSeededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Legacy ri(rnd, n): integer in [0, n). */
export function randomInt(random: () => number, size: number): number {
  if (size <= 0) return 0;
  return Math.min(size - 1, Math.floor(random() * size));
}

export function shuffleWith<T>(items: readonly T[], random: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(random, i + 1);
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

/** Four shuffled shape bins, the legacy `shapeBins(rnd)` helper. */
export function shapeBins(random: () => number): ShapeBin[] {
  return shuffleWith(SHAPES, random).map((shape) => ({
    type: "shape",
    value: shape,
    label: shape.toUpperCase(),
  }));
}

/** Four shuffled name bins for the word puzzles. */
export function wordBins(random: () => number): ShapeBin[] {
  return shuffleWith(SHAPES, random).map((shape) => ({
    type: "word",
    value: shape,
    label: shape.toUpperCase(),
  }));
}

/* ------------------------------ puzzle matching ------------------------------ */

/** The smallest period (1-3) that explains a legacy pattern sequence. */
export function patternPeriod(seq: readonly ShapeKind[]): number {
  for (const period of [1, 2, 3]) {
    let fits = true;
    for (let index = period; index < seq.length; index += 1) {
      if (seq[index] !== seq[index % period]) {
        fits = false;
        break;
      }
    }
    if (fits) return period;
  }
  return 2;
}

/** Shape that comes next in a pattern sequence. */
export function patternNext(seq: readonly ShapeKind[]): ShapeKind | null {
  if (seq.length === 0) return null;
  const period = patternPeriod(seq);
  return seq[seq.length % period] ?? null;
}

/** The shape that appears exactly once in a set of cells. */
export function oddShape(cells: readonly ShapeKind[]): ShapeKind | null {
  for (const shape of cells) {
    if (cells.filter((cell) => cell === shape).length === 1) return shape;
  }
  return null;
}

export type MatchablePuzzle = Pick<ShapeSorterPuzzle, "kind" | "bins" | "item">;

/** True when the bin answers the puzzle item. */
export function isBinMatch(puzzle: MatchablePuzzle, index: number): boolean {
  const bin = puzzle.bins[index];
  if (!bin) return false;
  switch (puzzle.kind) {
    case "shape":
    case "word":
      return bin.value === puzzle.item.shape;
    case "color":
      return bin.value === puzzle.item.color;
    case "count":
      return bin.value === puzzle.item.n;
    case "pattern": {
      const next = patternNext(puzzle.item.seq ?? []);
      return next !== null && bin.value === next;
    }
    case "odd": {
      const odd = oddShape(puzzle.item.cells ?? []);
      return odd !== null && bin.value === odd;
    }
  }
}

/** Every bin index that answers the puzzle; a valid puzzle has exactly one. */
export function matchingBins(puzzle: MatchablePuzzle): number[] {
  const result: number[] = [];
  for (let index = 0; index < puzzle.bins.length; index += 1) {
    if (isBinMatch(puzzle, index)) result.push(index);
  }
  return result;
}

/** Structural + semantic problems with one puzzle (empty when valid). */
export function validatePuzzle(puzzle: ShapeSorterPuzzle): string[] {
  const problems: string[] = [];
  const hex = /^#[0-9a-f]{6}$/i;

  if (puzzle.bins.length !== 4) problems.push(`Expected 4 bins, got ${puzzle.bins.length}.`);
  if (!Number.isInteger(puzzle.answer) || puzzle.answer < 0 || puzzle.answer > 3) {
    problems.push(`Answer ${puzzle.answer} is out of range.`);
  }

  const seen = new Set<string>();
  for (const [index, bin] of puzzle.bins.entries()) {
    if (!bin.label) problems.push(`Bin ${index + 1} has no label.`);
    if (!["shape", "color", "word", "count"].includes(bin.type)) {
      problems.push(`Bin ${index + 1} has unknown type "${bin.type}".`);
    }
    const key = `${bin.type}:${String(bin.value)}`;
    if (seen.has(key)) problems.push(`Bin ${index + 1} duplicates "${key}".`);
    seen.add(key);
  }

  const { item, ghost } = puzzle;
  if (item.shape !== undefined && !SHAPES.includes(item.shape)) {
    problems.push(`Unknown item shape "${String(item.shape)}".`);
  }
  if (item.color !== undefined && !hex.test(item.color)) {
    problems.push(`Item color "${String(item.color)}" is not a hex color.`);
  }
  if (!SHAPES.includes(ghost.shape)) problems.push(`Unknown ghost shape "${String(ghost.shape)}".`);
  if (!hex.test(ghost.color)) problems.push(`Ghost color "${ghost.color}" is not a hex color.`);

  if (puzzle.kind === "count") {
    if (item.n === undefined || !Number.isInteger(item.n) || item.n < 1 || item.n > 4) {
      problems.push(`Count item needs n between 1 and 4, got ${String(item.n)}.`);
    }
  }
  if (puzzle.kind === "pattern") {
    if (!item.seq || item.seq.length !== 5) problems.push("Pattern item needs a 5-shape sequence.");
    else {
      if (item.seq.some((shape) => !SHAPES.includes(shape))) problems.push("Pattern has an unknown shape.");
      if (patternNext(item.seq) === null) problems.push("Pattern has no next shape.");
    }
  }
  if (puzzle.kind === "odd") {
    if (!item.cells || item.cells.length !== 4) problems.push("Odd-one item needs 4 cells.");
    else {
      if (item.cells.some((shape) => !SHAPES.includes(shape))) problems.push("Odd-one has an unknown shape.");
      if (oddShape(item.cells) === null) problems.push("Odd-one has no unique shape.");
    }
  }

  const matches = matchingBins(puzzle);
  if (matches.length !== 1) problems.push(`Expected exactly one matching bin, found ${matches.length}.`);
  else if (matches[0] !== puzzle.answer) {
    problems.push(`Answer ${puzzle.answer} points at the wrong bin (${matches[0]}).`);
  }

  return problems;
}

/* ------------------------------ match rules ------------------------------ */

/** 0 is the local player, 1 is the rival/bot. */
export type Seat = 0 | 1;

export interface MatchState {
  scores: [number, number];
  hearts: [number, number];
  tries: [number, number];
  hits: [number, number];
  turn: Seat;
  phase: "playing" | "over";
  winner: Seat | null;
  reason: "" | "target" | "hearts";
}

export function createMatch(turn: Seat = 0): MatchState {
  return {
    scores: [0, 0],
    hearts: [HEARTS, HEARTS],
    tries: [0, 0],
    hits: [0, 0],
    turn,
    phase: "playing",
    winner: null,
    reason: "",
  };
}

export interface PickOutcome {
  accepted: boolean;
  ok: boolean;
  bin: number;
  seat: Seat;
  shielded: boolean;
  matchOver: boolean;
  winner: Seat | null;
  reason: "" | "target" | "hearts";
}

const REJECTED_PICK: Omit<PickOutcome, "bin" | "seat"> = {
  accepted: false,
  ok: false,
  shielded: false,
  matchOver: false,
  winner: null,
  reason: "",
};

/**
 * Applies one pick to the match: correct scores a point, wrong costs a heart
 * (unless shielded). Mutates `match` like the legacy state machine and reports
 * what happened.
 */
export function resolvePick(
  match: MatchState,
  seat: Seat,
  bin: number,
  answer: number,
  shielded = false,
): PickOutcome {
  if (match.phase !== "playing" || match.turn !== seat || !Number.isInteger(bin) || bin < 0 || bin > 3) {
    return { ...REJECTED_PICK, bin, seat, matchOver: match.phase === "over", winner: match.winner, reason: match.reason };
  }

  const ok = bin === answer;
  const shieldUsed = !ok && shielded;
  match.tries[seat] += 1;
  if (ok) {
    match.scores[seat] += 1;
    match.hits[seat] += 1;
  } else if (!shieldUsed) {
    match.hearts[seat] = Math.max(0, match.hearts[seat] - 1);
  }

  if (ok && match.scores[seat] >= TARGET) {
    match.phase = "over";
    match.winner = seat;
    match.reason = "target";
  } else if (!ok && match.hearts[seat] <= 0) {
    match.phase = "over";
    match.winner = (1 - seat) as Seat;
    match.reason = "hearts";
  } else {
    match.turn = (1 - seat) as Seat;
  }

  return {
    accepted: true,
    ok,
    bin,
    seat,
    shielded: shieldUsed,
    matchOver: match.phase === "over",
    winner: match.winner,
    reason: match.reason,
  };
}

/** Bot pick: the right bin at `accuracy`, otherwise a random wrong one. */
export function botChoice(answer: number, accuracy: number, random: () => number): number {
  if (random() < accuracy) return answer;
  const wrong: number[] = [];
  for (let bin = 0; bin < 4; bin += 1) if (bin !== answer) wrong.push(bin);
  return wrong[randomInt(random, wrong.length)] ?? answer;
}
