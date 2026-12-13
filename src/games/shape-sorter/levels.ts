/*
 * Campaign data for shape-sorter. Levels 1-100 are the handcrafted puzzles
 * ported from Gaming/shape-sorter.js; 101+ is the legacy endless generator
 * replayed deterministically from a fixed seed.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  COLORS,
  KIND_META,
  LEVEL_STEP,
  NUM_WORD,
  SHAPES,
  type Bin,
  type PuzzleKind,
  type ShapeKind,
  type ShapeSorterPuzzle,
  createSeededRandom,
  makeColorPuzzle,
  makeCountPuzzle,
  makeOddPuzzle,
  makePatternPuzzle,
  makeShapePuzzle,
  makeWordPuzzle,
  randomInt,
  shapeBins,
  shuffleWith,
  wordBins,
} from "./logic";

export type ShapeSorterLevel = PuzzleLevelData & ShapeSorterPuzzle;

export const CAMPAIGN_LEVELS = 100;

/* 100 handcrafted predefined campaign levels (static, in-file).
   L1-10 shapes, L11-20 colors, L21-30 words, L31-40 counting,
   L41-50 patterns, L51-60 odd-one-out, L61-100 mixed progression.
   101+ uses the endless generator. */
const STATIC_PUZZLES: readonly ShapeSorterPuzzle[] = [
  // 1-10: Shape matching (easy, clear colors)
  makeShapePuzzle("circle", "RED"),
  makeShapePuzzle("square", "BLUE"),
  makeShapePuzzle("triangle", "GREEN"),
  makeShapePuzzle("star", "YELLOW"),
  makeShapePuzzle("circle", "PURPLE"),
  makeShapePuzzle("square", "ORANGE"),
  makeShapePuzzle("triangle", "BLUE"),
  makeShapePuzzle("star", "RED"),
  makeShapePuzzle("circle", "GREEN"),
  makeShapePuzzle("triangle", "ORANGE"),
  // 11-20: Color matching
  makeColorPuzzle(11, "circle", "RED"),
  makeColorPuzzle(12, "square", "BLUE"),
  makeColorPuzzle(13, "triangle", "GREEN"),
  makeColorPuzzle(14, "star", "YELLOW"),
  makeColorPuzzle(15, "circle", "PURPLE"),
  makeColorPuzzle(16, "square", "ORANGE"),
  makeColorPuzzle(17, "triangle", "RED"),
  makeColorPuzzle(18, "star", "BLUE"),
  makeColorPuzzle(19, "circle", "GREEN"),
  makeColorPuzzle(20, "square", "YELLOW"),
  // 21-30: Word matching (shape names)
  makeWordPuzzle("circle", "RED"),
  makeWordPuzzle("square", "BLUE"),
  makeWordPuzzle("triangle", "GREEN"),
  makeWordPuzzle("star", "PURPLE"),
  makeWordPuzzle("circle", "ORANGE"),
  makeWordPuzzle("triangle", "YELLOW"),
  makeWordPuzzle("square", "RED"),
  makeWordPuzzle("star", "BLUE"),
  makeWordPuzzle("circle", "GREEN"),
  makeWordPuzzle("triangle", "PURPLE"),
  // 31-40: Counting
  makeCountPuzzle(1, "circle", "RED"),
  makeCountPuzzle(2, "square", "BLUE"),
  makeCountPuzzle(3, "triangle", "GREEN"),
  makeCountPuzzle(4, "star", "YELLOW"),
  makeCountPuzzle(2, "circle", "PURPLE"),
  makeCountPuzzle(3, "star", "ORANGE"),
  makeCountPuzzle(1, "triangle", "BLUE"),
  makeCountPuzzle(4, "square", "RED"),
  makeCountPuzzle(2, "star", "GREEN"),
  makeCountPuzzle(3, "circle", "YELLOW"),
  // 41-50: Patterns (ABAB / ABC)
  makePatternPuzzle(["circle", "square", "circle", "square", "circle"], "square"),
  makePatternPuzzle(["triangle", "star", "triangle", "star", "triangle"], "star"),
  makePatternPuzzle(["square", "circle", "square", "circle", "square"], "circle"),
  makePatternPuzzle(["star", "triangle", "star", "triangle", "star"], "triangle"),
  makePatternPuzzle(["circle", "triangle", "square", "circle", "triangle"], "square"),
  makePatternPuzzle(["star", "circle", "star", "circle", "star"], "circle"),
  makePatternPuzzle(["square", "triangle", "star", "square", "triangle"], "star"),
  makePatternPuzzle(["circle", "star", "circle", "star", "circle"], "star"),
  makePatternPuzzle(["triangle", "circle", "square", "triangle", "circle"], "square"),
  makePatternPuzzle(["square", "star", "triangle", "square", "star"], "triangle"),
  // 51-60: Odd one out
  makeOddPuzzle(["circle", "circle", "circle", "square"], "square", "RED"),
  makeOddPuzzle(["triangle", "triangle", "star", "triangle"], "star", "BLUE"),
  makeOddPuzzle(["square", "circle", "square", "square"], "circle", "GREEN"),
  makeOddPuzzle(["star", "star", "triangle", "star"], "triangle", "YELLOW"),
  makeOddPuzzle(["circle", "square", "circle", "circle"], "square", "PURPLE"),
  makeOddPuzzle(["triangle", "triangle", "triangle", "circle"], "circle", "ORANGE"),
  makeOddPuzzle(["star", "square", "star", "star"], "square", "RED"),
  makeOddPuzzle(["circle", "circle", "star", "circle"], "star", "BLUE"),
  makeOddPuzzle(["square", "triangle", "square", "square"], "triangle", "GREEN"),
  makeOddPuzzle(["star", "star", "star", "circle"], "circle", "YELLOW"),
  // 61-70: Mixed - easy revisit
  makeShapePuzzle("star", "PURPLE"),
  makeColorPuzzle(62, "triangle", "ORANGE"),
  makeWordPuzzle("square", "GREEN"),
  makeCountPuzzle(4, "circle", "BLUE"),
  makePatternPuzzle(["circle", "square", "circle", "square", "circle"], "square"),
  makeOddPuzzle(["triangle", "circle", "triangle", "triangle"], "circle", "PURPLE"),
  makeShapePuzzle("circle", "YELLOW"),
  makeColorPuzzle(68, "star", "RED"),
  makeWordPuzzle("triangle", "ORANGE"),
  makeCountPuzzle(1, "star", "GREEN"),
  // 71-80: Mixed - medium
  makePatternPuzzle(["star", "square", "star", "square", "star"], "square"),
  makeOddPuzzle(["circle", "circle", "triangle", "circle"], "triangle", "BLUE"),
  makeWordPuzzle("star", "RED"),
  makeCountPuzzle(3, "square", "PURPLE"),
  makeColorPuzzle(75, "circle", "YELLOW"),
  makePatternPuzzle(["triangle", "circle", "star", "triangle", "circle"], "star"),
  makeShapePuzzle("square", "GREEN"),
  makeOddPuzzle(["square", "star", "square", "square"], "star", "ORANGE"),
  makeCountPuzzle(2, "triangle", "RED"),
  makeWordPuzzle("circle", "BLUE"),
  // 81-90: Mixed - harder
  makePatternPuzzle(["square", "triangle", "circle", "square", "triangle"], "circle"),
  makeOddPuzzle(["star", "triangle", "star", "star"], "triangle", "PURPLE"),
  makeCountPuzzle(4, "triangle", "ORANGE"),
  makeWordPuzzle("square", "YELLOW"),
  makeColorPuzzle(85, "star", "PURPLE"),
  makeShapePuzzle("triangle", "RED"),
  makePatternPuzzle(["circle", "star", "triangle", "circle", "star"], "triangle"),
  makeOddPuzzle(["circle", "square", "circle", "circle"], "square", "GREEN"),
  makeCountPuzzle(3, "star", "BLUE"),
  makeWordPuzzle("circle", "PURPLE"),
  // 91-100: Mixed - milestone finish
  makePatternPuzzle(["star", "circle", "square", "star", "circle"], "square"),
  makeOddPuzzle(["triangle", "triangle", "square", "triangle"], "square", "RED"),
  makeCountPuzzle(4, "circle", "GREEN"),
  makeWordPuzzle("star", "ORANGE"),
  makeColorPuzzle(95, "square", "BLUE"),
  makeShapePuzzle("star", "YELLOW"),
  makePatternPuzzle(["triangle", "square", "star", "triangle", "square"], "star"),
  makeOddPuzzle(["circle", "star", "circle", "circle"], "star", "PURPLE"),
  makeCountPuzzle(2, "square", "ORANGE"),
  makeWordPuzzle("triangle", "RED"),
];

function toLevel(puzzle: ShapeSorterPuzzle): ShapeSorterLevel {
  return { ...puzzle, objective: { type: "solve" } };
}

const STATIC_LEVELS: ShapeSorterLevel[] = STATIC_PUZZLES.map(toLevel);

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/* ------------------------------ endless 101+ ------------------------------ */

const POOL_L1: readonly PuzzleKind[] = ["shape", "color"];
const POOL_L2: readonly PuzzleKind[] = ["shape", "color", "word", "count"];
const POOL_L3: readonly PuzzleKind[] = ["shape", "color", "word", "count", "pattern", "odd"];

/** Fixed campaign seed: endless levels are identical on every device. */
export const ENDLESS_SEED = 0x5eed5eed;

function randomShape(random: () => number): ShapeKind {
  return SHAPES[randomInt(random, SHAPES.length)] ?? "circle";
}

function randomColor(random: () => number): string {
  return COLORS[randomInt(random, COLORS.length)]?.hex ?? "#334155";
}

/** Port of the legacy per-kind generator branches. */
function buildPuzzle(kind: PuzzleKind, random: () => number): ShapeSorterPuzzle {
  const meta = KIND_META[kind];

  if (kind === "shape") {
    const bins = shapeBins(random);
    const answer = randomInt(random, 4);
    const shape = bins[answer]?.value ?? "circle";
    const color = randomColor(random);
    return {
      kind,
      label: meta.label,
      prompt: meta.prompt,
      hint: meta.hint,
      bins,
      answer,
      item: { shape, color },
      ghost: { shape, color },
    };
  }

  if (kind === "color") {
    const bins: Bin[] = shuffleWith(COLORS, random)
      .slice(0, 4)
      .map((entry) => ({ type: "color", value: entry.hex, label: entry.name }));
    const answer = randomInt(random, 4);
    const color = String(bins[answer]?.value ?? "#334155");
    const shape = randomShape(random);
    return {
      kind,
      label: meta.label,
      prompt: meta.prompt,
      hint: meta.hint,
      bins,
      answer,
      item: { shape, color },
      ghost: { shape, color },
    };
  }

  if (kind === "word") {
    const bins = wordBins(random);
    const answer = randomInt(random, 4);
    const shape = bins[answer]?.value ?? "circle";
    const color = "#334155";
    return {
      kind,
      label: meta.label,
      prompt: meta.prompt,
      hint: meta.hint,
      bins,
      answer,
      item: { shape, color },
      ghost: { shape, color },
    };
  }

  if (kind === "count") {
    const bins: Bin[] = [1, 2, 3, 4].map((n) => ({
      type: "count",
      value: n,
      label: String(n),
      sub: NUM_WORD[n - 1],
    }));
    const n = 1 + randomInt(random, 4);
    const answer = n - 1;
    const color = randomColor(random);
    const shape = randomShape(random);
    return {
      kind,
      label: meta.label,
      prompt: meta.prompt,
      hint: meta.hint,
      bins,
      answer,
      item: { n, shape, color },
      ghost: { shape, color },
    };
  }

  if (kind === "pattern") {
    const picks = shuffleWith(SHAPES, random);
    const period = random() < 0.5 ? 2 : 3;
    const unit = picks.slice(0, period);
    const seq: ShapeKind[] = [];
    for (let step = 0; step < 5; step += 1) seq.push(unit[step % period] ?? "circle");
    const next = unit[5 % period] ?? "circle";
    const bins = shapeBins(random);
    const answer = Math.max(0, bins.findIndex((bin) => bin.value === next));
    return {
      kind,
      label: meta.label,
      prompt: meta.prompt,
      hint: meta.hint,
      bins,
      answer,
      item: { seq },
      ghost: { shape: next, color: "#334155" },
    };
  }

  /* odd one out */
  const picks = shuffleWith(SHAPES, random);
  const common = picks[0] ?? "circle";
  const odd = picks[1] ?? "square";
  const cells: ShapeKind[] = [common, common, common, odd];
  const oddPosition = randomInt(random, 4);
  const swap = cells[3] ?? odd;
  cells[3] = cells[oddPosition] ?? common;
  cells[oddPosition] = swap;
  const bins = shapeBins(random);
  const answer = Math.max(0, bins.findIndex((bin) => bin.value === odd));
  const color = randomColor(random);
  return {
    kind,
    label: meta.label,
    prompt: meta.prompt,
    hint: meta.hint,
    bins,
    answer,
    item: { cells, color },
    ghost: { shape: odd, color },
  };
}

/** Port of the legacy `buildNext`: tier pool plus a no-three-in-a-row guard. */
function buildNext(list: readonly ShapeSorterLevel[], random: () => number): ShapeSorterLevel {
  const index = list.length;
  const tier = Math.floor(index / LEVEL_STEP) + 1;
  const pool = tier >= 3 ? POOL_L3 : tier === 2 ? POOL_L2 : POOL_L1;
  let kind = pool[randomInt(random, pool.length)] ?? "shape";

  const previous = list[index - 1];
  const before = list[index - 2];
  if (previous && before && previous.kind === kind && before.kind === kind) {
    const offset = 1 + randomInt(random, Math.max(1, pool.length - 1));
    kind = pool[(pool.indexOf(kind) + offset) % pool.length] ?? kind;
  }

  return { ...buildPuzzle(kind, random), endless: true, objective: { type: "solve" } };
}

/**
 * Levels 101+ reuse the legacy endless generator. The legacy stream was seeded
 * per match; the campaign replays it from one fixed seed so the same index
 * always yields the same puzzle.
 */
export function generateEndlessLevel(index: number, seed: number = ENDLESS_SEED): ShapeSorterLevel {
  const target = Math.max(101, Math.floor(index));
  const random = createSeededRandom(seed);
  const list: ShapeSorterLevel[] = STATIC_LEVELS.slice();
  while (list.length < target) list.push(buildNext(list, random));
  const level = list[target - 1];
  if (!level) throw new Error(`Missing generated level ${target}.`);
  return level;
}

export const shapeSorterCampaign: LevelCampaign<ShapeSorterLevel> = {
  gameId: "shape-sorter",
  levels: staticLevels("shape-sorter", STATIC_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `shape-sorter-${index}`,
      index,
      difficulty: difficultyFor(index),
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): ShapeSorterLevel {
  return getLevel(shapeSorterCampaign, index).data;
}
