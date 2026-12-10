/*
 * Campaign data for odd-one-out. Levels 1-100 are the handcrafted rounds
 * ported from Gaming/odd-one-out.js; 101+ is the legacy deterministic
 * endless generator (seeded round from the level number).
 *
 * The legacy table repeated one identical base picture per cell, so each
 * entry stores the shared base plus the single field the odd cell overrides.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  ATTRS,
  type OddAttr,
  type OddItem,
  type OddShape,
  makeRound,
  mulberry32,
} from "./logic";

export interface OddOneOutLevel extends PuzzleLevelData {
  attr: OddAttr;
  items: OddItem[];
  oddIndex: number;
  timerMs: number;
}

interface LegacyLevel {
  id: number;
  timer: number;
  attr: OddAttr;
  oddIdx: number;
  cells: number;
  shape: OddShape;
  color: string;
  odd: Partial<OddItem>;
}

/* Ported from Gaming/odd-one-out.js (all 100 handcrafted levels, in order). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, timer: 20000, attr: "color", oddIdx: 0, cells: 4, shape: "fish", color: "#f97316", odd: { color: "#38bdf8" } },
  { id: 2, timer: 20000, attr: "color", oddIdx: 2, cells: 4, shape: "flower", color: "#22c55e", odd: { color: "#ec4899" } },
  { id: 3, timer: 20000, attr: "color", oddIdx: 3, cells: 4, shape: "bug", color: "#38bdf8", odd: { color: "#facc15" } },
  { id: 4, timer: 20000, attr: "size", oddIdx: 1, cells: 4, shape: "star", color: "#a78bfa", odd: { size: 0.62 } },
  { id: 5, timer: 20000, attr: "size", oddIdx: 2, cells: 4, shape: "rocket", color: "#f97316", odd: { size: 0.6 } },
  { id: 6, timer: 19000, attr: "color", oddIdx: 1, cells: 4, shape: "star", color: "#ec4899", odd: { color: "#22c55e" } },
  { id: 7, timer: 19000, attr: "size", oddIdx: 3, cells: 4, shape: "fish", color: "#22c55e", odd: { size: 0.64 } },
  { id: 8, timer: 19000, attr: "color", oddIdx: 0, cells: 4, shape: "rocket", color: "#a78bfa", odd: { color: "#facc15" } },
  { id: 9, timer: 19000, attr: "size", oddIdx: 2, cells: 4, shape: "flower", color: "#38bdf8", odd: { size: 0.62 } },
  { id: 10, timer: 19000, attr: "color", oddIdx: 3, cells: 4, shape: "bug", color: "#facc15", odd: { color: "#f97316" } },
  { id: 11, timer: 18000, attr: "flip", oddIdx: 2, cells: 4, shape: "fish", color: "#f97316", odd: { flip: true } },
  { id: 12, timer: 18000, attr: "shape", oddIdx: 1, cells: 4, shape: "flower", color: "#22c55e", odd: { shape: "star" } },
  { id: 13, timer: 18000, attr: "detail", oddIdx: 0, cells: 4, shape: "bug", color: "#38bdf8", odd: { detail: 1 } },
  { id: 14, timer: 18000, attr: "flip", oddIdx: 3, cells: 4, shape: "rocket", color: "#ec4899", odd: { flip: true } },
  { id: 15, timer: 18000, attr: "shape", oddIdx: 2, cells: 4, shape: "star", color: "#facc15", odd: { shape: "fish" } },
  { id: 16, timer: 17000, attr: "detail", oddIdx: 1, cells: 4, shape: "flower", color: "#a78bfa", odd: { detail: 1 } },
  { id: 17, timer: 17000, attr: "flip", oddIdx: 0, cells: 4, shape: "bug", color: "#22c55e", odd: { flip: true } },
  { id: 18, timer: 17000, attr: "shape", oddIdx: 3, cells: 4, shape: "rocket", color: "#38bdf8", odd: { shape: "bug" } },
  { id: 19, timer: 17000, attr: "detail", oddIdx: 2, cells: 4, shape: "fish", color: "#ec4899", odd: { detail: 1 } },
  { id: 20, timer: 17000, attr: "flip", oddIdx: 1, cells: 4, shape: "star", color: "#f97316", odd: { flip: true } },
  { id: 21, timer: 16000, attr: "tilt", oddIdx: 1, cells: 4, shape: "rocket", color: "#22c55e", odd: { rot: 28 } },
  { id: 22, timer: 16000, attr: "tilt", oddIdx: 3, cells: 4, shape: "fish", color: "#a78bfa", odd: { rot: -30 } },
  { id: 23, timer: 16000, attr: "color", oddIdx: 0, cells: 4, shape: "flower", color: "#f97316", odd: { color: "#38bdf8" } },
  { id: 24, timer: 16000, attr: "shape", oddIdx: 2, cells: 4, shape: "bug", color: "#facc15", odd: { shape: "flower" } },
  { id: 25, timer: 16000, attr: "tilt", oddIdx: 2, cells: 4, shape: "star", color: "#38bdf8", odd: { rot: 32 } },
  { id: 26, timer: 15000, attr: "detail", oddIdx: 0, cells: 4, shape: "rocket", color: "#ec4899", odd: { detail: 1 } },
  { id: 27, timer: 15000, attr: "size", oddIdx: 3, cells: 4, shape: "bug", color: "#22c55e", odd: { size: 0.6 } },
  { id: 28, timer: 15000, attr: "tilt", oddIdx: 1, cells: 4, shape: "flower", color: "#f97316", odd: { rot: -26 } },
  { id: 29, timer: 15000, attr: "shape", oddIdx: 2, cells: 4, shape: "fish", color: "#a78bfa", odd: { shape: "rocket" } },
  { id: 30, timer: 15000, attr: "color", oddIdx: 3, cells: 4, shape: "star", color: "#22c55e", odd: { color: "#ec4899" } },
  { id: 31, timer: 15000, attr: "color", oddIdx: 4, cells: 6, shape: "fish", color: "#f97316", odd: { color: "#38bdf8" } },
  { id: 32, timer: 15000, attr: "size", oddIdx: 1, cells: 6, shape: "flower", color: "#22c55e", odd: { size: 0.62 } },
  { id: 33, timer: 15000, attr: "flip", oddIdx: 5, cells: 6, shape: "bug", color: "#38bdf8", odd: { flip: true } },
  { id: 34, timer: 15000, attr: "shape", oddIdx: 0, cells: 6, shape: "star", color: "#ec4899", odd: { shape: "rocket" } },
  { id: 35, timer: 15000, attr: "detail", oddIdx: 3, cells: 6, shape: "rocket", color: "#a78bfa", odd: { detail: 1 } },
  { id: 36, timer: 14000, attr: "tilt", oddIdx: 2, cells: 6, shape: "fish", color: "#facc15", odd: { rot: 30 } },
  { id: 37, timer: 14000, attr: "color", oddIdx: 5, cells: 6, shape: "bug", color: "#22c55e", odd: { color: "#a78bfa" } },
  { id: 38, timer: 14000, attr: "size", oddIdx: 0, cells: 6, shape: "rocket", color: "#38bdf8", odd: { size: 0.64 } },
  { id: 39, timer: 14000, attr: "flip", oddIdx: 4, cells: 6, shape: "flower", color: "#f97316", odd: { flip: true } },
  { id: 40, timer: 14000, attr: "shape", oddIdx: 2, cells: 6, shape: "fish", color: "#ec4899", odd: { shape: "star" } },
  { id: 41, timer: 14000, attr: "detail", oddIdx: 1, cells: 6, shape: "star", color: "#22c55e", odd: { detail: 1 } },
  { id: 42, timer: 14000, attr: "tilt", oddIdx: 5, cells: 6, shape: "bug", color: "#a78bfa", odd: { rot: -28 } },
  { id: 43, timer: 14000, attr: "color", oddIdx: 3, cells: 6, shape: "rocket", color: "#f97316", odd: { color: "#22c55e" } },
  { id: 44, timer: 14000, attr: "size", oddIdx: 4, cells: 6, shape: "star", color: "#38bdf8", odd: { size: 0.66 } },
  { id: 45, timer: 13000, attr: "flip", oddIdx: 0, cells: 6, shape: "fish", color: "#ec4899", odd: { flip: true } },
  { id: 46, timer: 13000, attr: "shape", oddIdx: 5, cells: 6, shape: "flower", color: "#facc15", odd: { shape: "bug" } },
  { id: 47, timer: 13000, attr: "detail", oddIdx: 2, cells: 6, shape: "bug", color: "#f97316", odd: { detail: 1 } },
  { id: 48, timer: 13000, attr: "tilt", oddIdx: 1, cells: 6, shape: "rocket", color: "#22c55e", odd: { rot: 26 } },
  { id: 49, timer: 13000, attr: "color", oddIdx: 4, cells: 6, shape: "flower", color: "#a78bfa", odd: { color: "#facc15" } },
  { id: 50, timer: 13000, attr: "size", oddIdx: 3, cells: 6, shape: "fish", color: "#38bdf8", odd: { size: 0.65 } },
  { id: 51, timer: 13000, attr: "flip", oddIdx: 2, cells: 6, shape: "star", color: "#f97316", odd: { flip: true } },
  { id: 52, timer: 13000, attr: "shape", oddIdx: 0, cells: 6, shape: "bug", color: "#22c55e", odd: { shape: "rocket" } },
  { id: 53, timer: 12000, attr: "detail", oddIdx: 5, cells: 6, shape: "rocket", color: "#38bdf8", odd: { detail: 1 } },
  { id: 54, timer: 12000, attr: "tilt", oddIdx: 4, cells: 6, shape: "flower", color: "#ec4899", odd: { rot: -24 } },
  { id: 55, timer: 12000, attr: "color", oddIdx: 1, cells: 6, shape: "star", color: "#facc15", odd: { color: "#38bdf8" } },
  { id: 56, timer: 12000, attr: "size", oddIdx: 3, cells: 6, shape: "bug", color: "#a78bfa", odd: { size: 0.68 } },
  { id: 57, timer: 12000, attr: "flip", oddIdx: 0, cells: 6, shape: "rocket", color: "#22c55e", odd: { flip: true } },
  { id: 58, timer: 12000, attr: "shape", oddIdx: 5, cells: 6, shape: "fish", color: "#f97316", odd: { shape: "flower" } },
  { id: 59, timer: 12000, attr: "detail", oddIdx: 2, cells: 6, shape: "flower", color: "#38bdf8", odd: { detail: 1 } },
  { id: 60, timer: 12000, attr: "tilt", oddIdx: 3, cells: 6, shape: "star", color: "#ec4899", odd: { rot: 24 } },
  { id: 61, timer: 12000, attr: "color", oddIdx: 4, cells: 6, shape: "bug", color: "#f97316", odd: { color: "#a78bfa" } },
  { id: 62, timer: 12000, attr: "size", oddIdx: 1, cells: 6, shape: "rocket", color: "#22c55e", odd: { size: 0.7 } },
  { id: 63, timer: 11000, attr: "flip", oddIdx: 5, cells: 6, shape: "fish", color: "#38bdf8", odd: { flip: true } },
  { id: 64, timer: 11000, attr: "shape", oddIdx: 2, cells: 6, shape: "star", color: "#a78bfa", odd: { shape: "bug" } },
  { id: 65, timer: 11000, attr: "detail", oddIdx: 0, cells: 6, shape: "fish", color: "#facc15", odd: { detail: 1 } },
  { id: 66, timer: 11000, attr: "tilt", oddIdx: 3, cells: 6, shape: "bug", color: "#ec4899", odd: { rot: -22 } },
  { id: 67, timer: 11000, attr: "color", oddIdx: 5, cells: 6, shape: "flower", color: "#22c55e", odd: { color: "#f97316" } },
  { id: 68, timer: 11000, attr: "size", oddIdx: 2, cells: 6, shape: "star", color: "#38bdf8", odd: { size: 0.7 } },
  { id: 69, timer: 11000, attr: "flip", oddIdx: 4, cells: 6, shape: "rocket", color: "#a78bfa", odd: { flip: true } },
  { id: 70, timer: 11000, attr: "shape", oddIdx: 1, cells: 6, shape: "bug", color: "#facc15", odd: { shape: "fish" } },
  { id: 71, timer: 11000, attr: "detail", oddIdx: 3, cells: 6, shape: "star", color: "#f97316", odd: { detail: 1 } },
  { id: 72, timer: 11000, attr: "tilt", oddIdx: 0, cells: 6, shape: "fish", color: "#22c55e", odd: { rot: 22 } },
  { id: 73, timer: 10000, attr: "color", oddIdx: 2, cells: 6, shape: "rocket", color: "#ec4899", odd: { color: "#38bdf8" } },
  { id: 74, timer: 10000, attr: "size", oddIdx: 5, cells: 6, shape: "flower", color: "#a78bfa", odd: { size: 0.72 } },
  { id: 75, timer: 10000, attr: "flip", oddIdx: 1, cells: 6, shape: "bug", color: "#facc15", odd: { flip: true } },
  { id: 76, timer: 10000, attr: "shape", oddIdx: 4, cells: 6, shape: "rocket", color: "#22c55e", odd: { shape: "star" } },
  { id: 77, timer: 10000, attr: "detail", oddIdx: 0, cells: 6, shape: "bug", color: "#38bdf8", odd: { detail: 1 } },
  { id: 78, timer: 10000, attr: "tilt", oddIdx: 5, cells: 6, shape: "flower", color: "#f97316", odd: { rot: -22 } },
  { id: 79, timer: 10000, attr: "color", oddIdx: 3, cells: 6, shape: "fish", color: "#a78bfa", odd: { color: "#facc15" } },
  { id: 80, timer: 10000, attr: "size", oddIdx: 1, cells: 6, shape: "star", color: "#ec4899", odd: { size: 0.72 } },
  { id: 81, timer: 10000, attr: "flip", oddIdx: 3, cells: 6, shape: "flower", color: "#22c55e", odd: { flip: true } },
  { id: 82, timer: 10000, attr: "shape", oddIdx: 0, cells: 6, shape: "fish", color: "#38bdf8", odd: { shape: "bug" } },
  { id: 83, timer: 10000, attr: "detail", oddIdx: 4, cells: 6, shape: "rocket", color: "#f97316", odd: { detail: 1 } },
  { id: 84, timer: 10000, attr: "tilt", oddIdx: 2, cells: 6, shape: "star", color: "#a78bfa", odd: { rot: 20 } },
  { id: 85, timer: 9000, attr: "color", oddIdx: 1, cells: 6, shape: "bug", color: "#ec4899", odd: { color: "#22c55e" } },
  { id: 86, timer: 9000, attr: "size", oddIdx: 5, cells: 6, shape: "rocket", color: "#facc15", odd: { size: 0.74 } },
  { id: 87, timer: 9000, attr: "flip", oddIdx: 0, cells: 6, shape: "star", color: "#38bdf8", odd: { flip: true } },
  { id: 88, timer: 9000, attr: "shape", oddIdx: 3, cells: 6, shape: "flower", color: "#f97316", odd: { shape: "rocket" } },
  { id: 89, timer: 9000, attr: "detail", oddIdx: 2, cells: 6, shape: "fish", color: "#22c55e", odd: { detail: 1 } },
  { id: 90, timer: 9000, attr: "tilt", oddIdx: 4, cells: 6, shape: "bug", color: "#a78bfa", odd: { rot: -20 } },
  { id: 91, timer: 9000, attr: "color", oddIdx: 5, cells: 6, shape: "rocket", color: "#38bdf8", odd: { color: "#f97316" } },
  { id: 92, timer: 9000, attr: "size", oddIdx: 1, cells: 6, shape: "bug", color: "#ec4899", odd: { size: 0.74 } },
  { id: 93, timer: 9000, attr: "flip", oddIdx: 3, cells: 6, shape: "fish", color: "#facc15", odd: { flip: true } },
  { id: 94, timer: 9000, attr: "shape", oddIdx: 0, cells: 6, shape: "star", color: "#22c55e", odd: { shape: "flower" } },
  { id: 95, timer: 8000, attr: "detail", oddIdx: 4, cells: 6, shape: "flower", color: "#a78bfa", odd: { detail: 1 } },
  { id: 96, timer: 8000, attr: "tilt", oddIdx: 2, cells: 6, shape: "rocket", color: "#f97316", odd: { rot: 20 } },
  { id: 97, timer: 8000, attr: "color", oddIdx: 1, cells: 6, shape: "star", color: "#38bdf8", odd: { color: "#ec4899" } },
  { id: 98, timer: 8000, attr: "size", oddIdx: 4, cells: 6, shape: "fish", color: "#22c55e", odd: { size: 0.75 } },
  { id: 99, timer: 8000, attr: "flip", oddIdx: 5, cells: 6, shape: "bug", color: "#a78bfa", odd: { flip: true } },
  { id: 100, timer: 8000, attr: "shape", oddIdx: 2, cells: 6, shape: "rocket", color: "#facc15", odd: { shape: "fish" } },
];

export const CAMPAIGN_LEVELS = 100;

function toLevel(entry: LegacyLevel): OddOneOutLevel {
  const base: OddItem = {
    shape: entry.shape,
    color: entry.color,
    size: 1,
    flip: false,
    rot: 0,
    detail: 0,
  };
  const items: OddItem[] = Array.from({ length: entry.cells }, () => ({ ...base }));
  const odd = items[entry.oddIdx];
  if (odd) Object.assign(odd, entry.odd);
  return {
    attr: entry.attr,
    items,
    oddIndex: entry.oddIdx,
    timerMs: entry.timer,
    objective: { type: "clear" },
    limits: { timeSeconds: entry.timer / 1000 },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/**
 * Legacy endless generator (101+): the same seeded round builder the original
 * game used, with the timer tightening every 25 levels down to 7 seconds.
 */
export function generateLevel(levelNumber: number): OddOneOutLevel {
  const n = Math.max(101, Math.floor(levelNumber));
  const seed = ((n * 2654435761) ^ 0xa53c9e1b) >>> 0;
  const rnd = mulberry32(seed);
  const attr = ATTRS[Math.floor(rnd() * ATTRS.length) % ATTRS.length] ?? "color";
  const timer = Math.max(7000, 11000 - Math.floor((n - 101) / 25) * 500);
  const round = makeRound(seed ^ 0x51ed, attr, 6);
  return {
    attr: round.attr,
    items: round.items,
    oddIndex: round.oddIdx,
    timerMs: timer,
    objective: { type: "clear" },
    limits: { timeSeconds: timer / 1000 },
  };
}

export const oddOneOutCampaign: LevelCampaign<OddOneOutLevel> = {
  gameId: "odd-one-out",
  levels: staticLevels("odd-one-out", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `odd-one-out-${index}`,
      index,
      difficulty: difficultyFor(index),
      data: generateLevel(index),
    };
  },
};

export function levelConfig(index: number): OddOneOutLevel {
  return getLevel(oddOneOutCampaign, index).data;
}

/** Legacy label: campaign is n/100, endless shows the absolute level. */
export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}
