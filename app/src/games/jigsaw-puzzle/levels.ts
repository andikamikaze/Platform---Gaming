/*
 * Campaign data for jigsaw-puzzle. Levels 1-100 are the handcrafted picture
 * and piece configurations from Gaming/jigsaw-puzzle.js; 101+ is the endless
 * generator (legacy tier table, reseeded deterministically per level).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign, LevelEnvelope, LevelProblem } from "../../engine/levels/types";
import { ARTS } from "./art";
import { createSeededRandom, type JigsawSpec } from "./logic";

export interface JigsawLevel extends PuzzleLevelData, JigsawSpec {}

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/jigsaw-puzzle.js (one entry per campaign level). */
const LEGACY_LEVELS: readonly JigsawSpec[] = [
  { cols: 3, rows: 2, rotation: false, artIdx: 0, edgeSeed: 527590 },
  { cols: 3, rows: 2, rotation: false, artIdx: 1, edgeSeed: 42835 },
  { cols: 3, rows: 2, rotation: false, artIdx: 2, edgeSeed: 558080 },
  { cols: 3, rows: 3, rotation: false, artIdx: 3, edgeSeed: 106029 },
  { cols: 3, rows: 3, rotation: false, artIdx: 4, edgeSeed: 621274 },
  { cols: 3, rows: 3, rotation: false, artIdx: 0, edgeSeed: 136519 },
  { cols: 3, rows: 3, rotation: true, artIdx: 1, edgeSeed: 651764 },
  { cols: 3, rows: 3, rotation: true, artIdx: 2, edgeSeed: 199713 },
  { cols: 3, rows: 3, rotation: true, artIdx: 3, edgeSeed: 714958 },
  { cols: 3, rows: 3, rotation: true, artIdx: 4, edgeSeed: 230203 },
  { cols: 4, rows: 3, rotation: false, artIdx: 0, edgeSeed: 745448 },
  { cols: 4, rows: 3, rotation: false, artIdx: 1, edgeSeed: 293397 },
  { cols: 4, rows: 3, rotation: true, artIdx: 2, edgeSeed: 808642 },
  { cols: 4, rows: 3, rotation: true, artIdx: 3, edgeSeed: 323887 },
  { cols: 4, rows: 3, rotation: true, artIdx: 4, edgeSeed: 839132 },
  { cols: 4, rows: 3, rotation: true, artIdx: 0, edgeSeed: 387081 },
  { cols: 4, rows: 3, rotation: true, artIdx: 1, edgeSeed: 902326 },
  { cols: 4, rows: 3, rotation: true, artIdx: 2, edgeSeed: 417571 },
  { cols: 4, rows: 3, rotation: true, artIdx: 3, edgeSeed: 932816 },
  { cols: 4, rows: 3, rotation: true, artIdx: 4, edgeSeed: 480765 },
  { cols: 4, rows: 4, rotation: false, artIdx: 0, edgeSeed: 996010 },
  { cols: 4, rows: 4, rotation: false, artIdx: 1, edgeSeed: 511255 },
  { cols: 4, rows: 4, rotation: true, artIdx: 2, edgeSeed: 26500 },
  { cols: 4, rows: 4, rotation: true, artIdx: 3, edgeSeed: 574449 },
  { cols: 4, rows: 4, rotation: true, artIdx: 4, edgeSeed: 89694 },
  { cols: 4, rows: 4, rotation: true, artIdx: 0, edgeSeed: 604939 },
  { cols: 4, rows: 4, rotation: true, artIdx: 1, edgeSeed: 120184 },
  { cols: 4, rows: 4, rotation: true, artIdx: 2, edgeSeed: 668133 },
  { cols: 4, rows: 4, rotation: true, artIdx: 3, edgeSeed: 183378 },
  { cols: 4, rows: 4, rotation: true, artIdx: 4, edgeSeed: 698623 },
  { cols: 5, rows: 4, rotation: true, artIdx: 0, edgeSeed: 213868 },
  { cols: 5, rows: 4, rotation: true, artIdx: 1, edgeSeed: 761817 },
  { cols: 5, rows: 4, rotation: true, artIdx: 2, edgeSeed: 277062 },
  { cols: 5, rows: 4, rotation: true, artIdx: 3, edgeSeed: 792307 },
  { cols: 5, rows: 4, rotation: true, artIdx: 4, edgeSeed: 307552 },
  { cols: 5, rows: 4, rotation: true, artIdx: 0, edgeSeed: 855501 },
  { cols: 5, rows: 4, rotation: true, artIdx: 1, edgeSeed: 370746 },
  { cols: 5, rows: 4, rotation: true, artIdx: 2, edgeSeed: 885991 },
  { cols: 5, rows: 4, rotation: true, artIdx: 3, edgeSeed: 433940 },
  { cols: 5, rows: 4, rotation: true, artIdx: 4, edgeSeed: 949185 },
  { cols: 5, rows: 4, rotation: true, artIdx: 0, edgeSeed: 464430 },
  { cols: 5, rows: 4, rotation: true, artIdx: 1, edgeSeed: 979675 },
  { cols: 5, rows: 4, rotation: true, artIdx: 2, edgeSeed: 527624 },
  { cols: 5, rows: 4, rotation: true, artIdx: 3, edgeSeed: 42869 },
  { cols: 5, rows: 4, rotation: true, artIdx: 4, edgeSeed: 558114 },
  { cols: 6, rows: 4, rotation: true, artIdx: 0, edgeSeed: 73359 },
  { cols: 6, rows: 4, rotation: true, artIdx: 1, edgeSeed: 621308 },
  { cols: 6, rows: 4, rotation: true, artIdx: 2, edgeSeed: 136553 },
  { cols: 6, rows: 4, rotation: true, artIdx: 3, edgeSeed: 651798 },
  { cols: 6, rows: 4, rotation: true, artIdx: 4, edgeSeed: 167043 },
  { cols: 6, rows: 4, rotation: true, artIdx: 0, edgeSeed: 714992 },
  { cols: 6, rows: 4, rotation: true, artIdx: 1, edgeSeed: 230237 },
  { cols: 6, rows: 4, rotation: true, artIdx: 2, edgeSeed: 745482 },
  { cols: 6, rows: 4, rotation: true, artIdx: 3, edgeSeed: 260727 },
  { cols: 6, rows: 4, rotation: true, artIdx: 4, edgeSeed: 808676 },
  { cols: 6, rows: 5, rotation: true, artIdx: 0, edgeSeed: 323921 },
  { cols: 6, rows: 5, rotation: true, artIdx: 1, edgeSeed: 839166 },
  { cols: 6, rows: 5, rotation: true, artIdx: 2, edgeSeed: 354411 },
  { cols: 6, rows: 5, rotation: true, artIdx: 3, edgeSeed: 902360 },
  { cols: 6, rows: 5, rotation: true, artIdx: 4, edgeSeed: 417605 },
  { cols: 6, rows: 5, rotation: true, artIdx: 0, edgeSeed: 932850 },
  { cols: 6, rows: 5, rotation: true, artIdx: 1, edgeSeed: 448095 },
  { cols: 6, rows: 5, rotation: true, artIdx: 2, edgeSeed: 996044 },
  { cols: 6, rows: 5, rotation: true, artIdx: 3, edgeSeed: 511289 },
  { cols: 6, rows: 5, rotation: true, artIdx: 4, edgeSeed: 26534 },
  { cols: 7, rows: 5, rotation: true, artIdx: 0, edgeSeed: 541779 },
  { cols: 7, rows: 5, rotation: true, artIdx: 1, edgeSeed: 89728 },
  { cols: 7, rows: 5, rotation: true, artIdx: 2, edgeSeed: 604973 },
  { cols: 7, rows: 5, rotation: true, artIdx: 3, edgeSeed: 120218 },
  { cols: 7, rows: 5, rotation: true, artIdx: 4, edgeSeed: 635463 },
  { cols: 7, rows: 5, rotation: true, artIdx: 0, edgeSeed: 183412 },
  { cols: 7, rows: 5, rotation: true, artIdx: 1, edgeSeed: 698657 },
  { cols: 7, rows: 5, rotation: true, artIdx: 2, edgeSeed: 213902 },
  { cols: 7, rows: 5, rotation: true, artIdx: 3, edgeSeed: 761851 },
  { cols: 7, rows: 5, rotation: true, artIdx: 4, edgeSeed: 277096 },
  { cols: 7, rows: 6, rotation: true, artIdx: 0, edgeSeed: 792341 },
  { cols: 7, rows: 6, rotation: true, artIdx: 1, edgeSeed: 307586 },
  { cols: 7, rows: 6, rotation: true, artIdx: 2, edgeSeed: 855535 },
  { cols: 7, rows: 6, rotation: true, artIdx: 3, edgeSeed: 370780 },
  { cols: 7, rows: 6, rotation: true, artIdx: 4, edgeSeed: 886025 },
  { cols: 8, rows: 6, rotation: true, artIdx: 0, edgeSeed: 401270 },
  { cols: 8, rows: 6, rotation: true, artIdx: 1, edgeSeed: 949219 },
  { cols: 8, rows: 6, rotation: true, artIdx: 2, edgeSeed: 464464 },
  { cols: 8, rows: 6, rotation: true, artIdx: 3, edgeSeed: 979709 },
  { cols: 8, rows: 6, rotation: true, artIdx: 4, edgeSeed: 494954 },
  { cols: 8, rows: 6, rotation: true, artIdx: 0, edgeSeed: 42903 },
  { cols: 8, rows: 6, rotation: true, artIdx: 1, edgeSeed: 558148 },
  { cols: 8, rows: 6, rotation: true, artIdx: 2, edgeSeed: 73393 },
  { cols: 8, rows: 6, rotation: true, artIdx: 3, edgeSeed: 588638 },
  { cols: 8, rows: 6, rotation: true, artIdx: 4, edgeSeed: 136587 },
  { cols: 9, rows: 6, rotation: true, artIdx: 0, edgeSeed: 651832 },
  { cols: 9, rows: 6, rotation: true, artIdx: 1, edgeSeed: 167077 },
  { cols: 9, rows: 6, rotation: true, artIdx: 2, edgeSeed: 682322 },
  { cols: 9, rows: 6, rotation: true, artIdx: 3, edgeSeed: 230271 },
  { cols: 9, rows: 6, rotation: true, artIdx: 4, edgeSeed: 745516 },
  { cols: 9, rows: 6, rotation: true, artIdx: 0, edgeSeed: 260761 },
  { cols: 9, rows: 6, rotation: true, artIdx: 1, edgeSeed: 776006 },
  { cols: 9, rows: 6, rotation: true, artIdx: 2, edgeSeed: 323955 },
  { cols: 9, rows: 6, rotation: true, artIdx: 3, edgeSeed: 839200 },
  { cols: 9, rows: 6, rotation: true, artIdx: 4, edgeSeed: 354445 },
];

function toLevel(spec: JigsawSpec): JigsawLevel {
  return { ...spec, objective: { type: "solve" } };
}

function difficultyFor(index: number): number {
  const spec = LEGACY_LEVELS[index - 1];
  if (!spec) return 1;
  const pieces = spec.cols * spec.rows;
  return Math.max(1, Math.min(10, Math.round(pieces / 6) + (spec.rotation ? 2 : 0)));
}

/* Legacy endless tiers: the board grows every 8 levels past 100. */
const ENDLESS_POOL: readonly { cols: number; rows: number }[] = [
  { cols: 6, rows: 5 },
  { cols: 7, rows: 5 },
  { cols: 7, rows: 6 },
  { cols: 8, rows: 6 },
  { cols: 9, rows: 6 },
];

export function generateEndlessLevel(index: number): LevelEnvelope<JigsawLevel> {
  const tier = Math.max(0, index - CAMPAIGN_LEVELS - 1);
  const pool = ENDLESS_POOL[Math.min(ENDLESS_POOL.length - 1, Math.floor(tier / 8))] ?? ENDLESS_POOL[0];
  const random = createSeededRandom((index * 2654435761) >>> 0);
  const artIdx = Math.floor(random() * ARTS.length);
  const edgeSeed = Math.floor(random() * 1_000_000);
  return {
    id: `jigsaw-puzzle-${index}`,
    index,
    difficulty: 10,
    data: {
      cols: pool?.cols ?? 9,
      rows: pool?.rows ?? 6,
      rotation: true,
      artIdx,
      edgeSeed,
      objective: { type: "solve" },
    },
  };
}

export const jigsawPuzzleCampaign: LevelCampaign<JigsawLevel> = {
  gameId: "jigsaw-puzzle",
  levels: staticLevels("jigsaw-puzzle", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate: generateEndlessLevel,
};

export function levelConfig(index: number): JigsawLevel {
  return getLevel(jigsawPuzzleCampaign, index).data;
}

/** Game-specific structural checks on top of the shared puzzle validator. */
export function validateJigsawLevel(level: LevelEnvelope<JigsawLevel>): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const data = level.data;
  const push = (code: string, message: string): void => {
    problems.push({ severity: "error", code, message });
  };

  if (data.objective?.type !== "solve") push("jigsaw/objective", 'Jigsaw levels must use objective "solve".');
  if (!Number.isInteger(data.cols) || data.cols < 1 || data.cols > 12) {
    push("jigsaw/cols", "Columns must be an integer between 1 and 12.");
  }
  if (!Number.isInteger(data.rows) || data.rows < 1 || data.rows > 12) {
    push("jigsaw/rows", "Rows must be an integer between 1 and 12.");
  }
  if (Number.isInteger(data.cols) && Number.isInteger(data.rows)) {
    const pieces = data.cols * data.rows;
    if (pieces < 2) push("jigsaw/size", "A jigsaw needs at least two pieces.");
    if (pieces > 120) push("jigsaw/size-max", "A jigsaw is capped at 120 pieces.");
  }
  if (typeof data.rotation !== "boolean") push("jigsaw/rotation", "Rotation must be a boolean.");
  if (!Number.isInteger(data.artIdx) || data.artIdx < 0 || data.artIdx >= ARTS.length) {
    push("jigsaw/art", `Picture index must be between 0 and ${ARTS.length - 1}.`);
  }
  if (!Number.isInteger(data.edgeSeed) || data.edgeSeed < 0 || data.edgeSeed > 999_999) {
    push("jigsaw/edge-seed", "Edge seed must be an integer between 0 and 999999.");
  }
  return problems;
}
