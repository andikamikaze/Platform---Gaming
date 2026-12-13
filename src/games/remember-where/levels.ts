/*
 * Campaign for remember-where: the 100 handcrafted boards extracted from the
 * legacy Gaming/remember-where.js, then the endless generator from logic.ts.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  ENDLESS_SEED,
  generateEndlessLevel,
  normalizeLevel,
  type RememberRound,
  type RememberWhereLevelData,
  type ShapeId,
} from "./logic";

interface LegacyLevel {
  grid: number;
  objects: { shape: ShapeId; cell: number }[];
  tray: ShapeId[];
}

/* Extracted verbatim from the legacy LEVELS array (100 entries). */
const LEGACY_LEVELS: LegacyLevel[] = [
  { grid: 3, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 4 }], tray: ["square", "circle"] },
  { grid: 3, objects: [{ shape: "triangle", cell: 2 }, { shape: "diamond", cell: 6 }], tray: ["diamond", "triangle"] },
  { grid: 3, objects: [{ shape: "circle", cell: 8 }, { shape: "hexagon", cell: 1 }, { shape: "square", cell: 3 }], tray: ["hexagon", "circle", "square"] },
  { grid: 3, objects: [{ shape: "ring", cell: 4 }, { shape: "triangle", cell: 0 }, { shape: "diamond", cell: 7 }], tray: ["triangle", "ring", "diamond"] },
  { grid: 4, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 5 }, { shape: "triangle", cell: 15 }], tray: ["triangle", "circle", "square"] },
  { grid: 4, objects: [{ shape: "diamond", cell: 3 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 12 }], tray: ["ring", "hexagon", "diamond"] },
  { grid: 4, objects: [{ shape: "circle", cell: 1 }, { shape: "square", cell: 7 }, { shape: "triangle", cell: 8 }, { shape: "diamond", cell: 14 }], tray: ["diamond", "triangle", "square", "circle"] },
  { grid: 4, objects: [{ shape: "hexagon", cell: 2 }, { shape: "ring", cell: 4 }, { shape: "circle", cell: 11 }, { shape: "square", cell: 13 }], tray: ["circle", "ring", "hexagon", "square"] },
  { grid: 4, objects: [{ shape: "triangle", cell: 0 }, { shape: "diamond", cell: 5 }, { shape: "hexagon", cell: 10 }, { shape: "ring", cell: 15 }], tray: ["hexagon", "ring", "triangle", "diamond"] },
  { grid: 4, objects: [{ shape: "circle", cell: 3 }, { shape: "square", cell: 6 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 12 }], tray: ["square", "diamond", "circle", "triangle"] },
  { grid: 4, objects: [{ shape: "ring", cell: 1 }, { shape: "hexagon", cell: 7 }, { shape: "circle", cell: 8 }], tray: ["circle", "hexagon", "ring"] },
  { grid: 4, objects: [{ shape: "square", cell: 2 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 13 }, { shape: "ring", cell: 4 }], tray: ["ring", "diamond", "square", "triangle"] },
  { grid: 4, objects: [{ shape: "circle", cell: 15 }, { shape: "hexagon", cell: 0 }, { shape: "square", cell: 10 }, { shape: "triangle", cell: 5 }], tray: ["triangle", "hexagon", "circle", "square"] },
  { grid: 4, objects: [{ shape: "diamond", cell: 6 }, { shape: "ring", cell: 1 }, { shape: "circle", cell: 11 }, { shape: "hexagon", cell: 12 }], tray: ["circle", "diamond", "ring", "hexagon"] },
  { grid: 4, objects: [{ shape: "square", cell: 3 }, { shape: "triangle", cell: 4 }, { shape: "diamond", cell: 14 }, { shape: "ring", cell: 9 }], tray: ["triangle", "ring", "square", "diamond"] },
  { grid: 4, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 2 }, { shape: "triangle", cell: 7 }, { shape: "diamond", cell: 8 }, { shape: "hexagon", cell: 13 }], tray: ["hexagon", "triangle", "circle", "diamond", "square"] },
  { grid: 4, objects: [{ shape: "ring", cell: 5 }, { shape: "circle", cell: 1 }, { shape: "square", cell: 10 }, { shape: "triangle", cell: 12 }, { shape: "diamond", cell: 15 }], tray: ["diamond", "square", "ring", "circle", "triangle"] },
  { grid: 4, objects: [{ shape: "hexagon", cell: 3 }, { shape: "ring", cell: 6 }, { shape: "circle", cell: 9 }, { shape: "square", cell: 11 }, { shape: "triangle", cell: 14 }], tray: ["circle", "triangle", "hexagon", "square", "ring"] },
  { grid: 4, objects: [{ shape: "diamond", cell: 0 }, { shape: "hexagon", cell: 4 }, { shape: "ring", cell: 7 }, { shape: "circle", cell: 10 }, { shape: "square", cell: 15 }], tray: ["ring", "square", "diamond", "circle", "hexagon"] },
  { grid: 4, objects: [{ shape: "triangle", cell: 2 }, { shape: "diamond", cell: 5 }, { shape: "hexagon", cell: 8 }, { shape: "ring", cell: 11 }, { shape: "circle", cell: 13 }], tray: ["circle", "hexagon", "triangle", "ring", "diamond"] },
  { grid: 4, objects: [{ shape: "square", cell: 1 }, { shape: "triangle", cell: 6 }, { shape: "diamond", cell: 9 }, { shape: "hexagon", cell: 12 }, { shape: "ring", cell: 14 }], tray: ["hexagon", "ring", "square", "diamond", "triangle"] },
  { grid: 4, objects: [{ shape: "circle", cell: 4 }, { shape: "square", cell: 3 }, { shape: "triangle", cell: 11 }, { shape: "diamond", cell: 13 }, { shape: "hexagon", cell: 6 }], tray: ["triangle", "circle", "hexagon", "square", "diamond"] },
  { grid: 4, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 7 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 10 }, { shape: "diamond", cell: 15 }], tray: ["square", "ring", "diamond", "triangle", "circle"] },
  { grid: 4, objects: [{ shape: "hexagon", cell: 1 }, { shape: "ring", cell: 2 }, { shape: "circle", cell: 5 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 14 }], tray: ["triangle", "circle", "ring", "hexagon", "square"] },
  { grid: 4, objects: [{ shape: "diamond", cell: 3 }, { shape: "hexagon", cell: 4 }, { shape: "ring", cell: 9 }, { shape: "circle", cell: 6 }, { shape: "square", cell: 13 }], tray: ["circle", "square", "hexagon", "diamond", "ring"] },
  { grid: 4, objects: [{ shape: "triangle", cell: 0 }, { shape: "diamond", cell: 3 }, { shape: "hexagon", cell: 12 }, { shape: "ring", cell: 15 }, { shape: "circle", cell: 5 }, { shape: "square", cell: 10 }], tray: ["square", "ring", "circle", "hexagon", "triangle", "diamond"] },
  { grid: 4, objects: [{ shape: "circle", cell: 1 }, { shape: "square", cell: 4 }, { shape: "triangle", cell: 6 }, { shape: "diamond", cell: 9 }, { shape: "hexagon", cell: 11 }, { shape: "ring", cell: 14 }], tray: ["hexagon", "circle", "ring", "triangle", "square", "diamond"] },
  { grid: 4, objects: [{ shape: "ring", cell: 2 }, { shape: "circle", cell: 7 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 13 }, { shape: "diamond", cell: 11 }, { shape: "hexagon", cell: 4 }], tray: ["triangle", "hexagon", "ring", "square", "diamond", "circle"] },
  { grid: 4, objects: [{ shape: "diamond", cell: 0 }, { shape: "hexagon", cell: 5 }, { shape: "ring", cell: 10 }, { shape: "circle", cell: 15 }, { shape: "square", cell: 3 }, { shape: "triangle", cell: 12 }], tray: ["circle", "triangle", "diamond", "ring", "hexagon", "square"] },
  { grid: 4, objects: [{ shape: "square", cell: 6 }, { shape: "triangle", cell: 1 }, { shape: "diamond", cell: 8 }, { shape: "hexagon", cell: 15 }, { shape: "ring", cell: 3 }, { shape: "circle", cell: 10 }], tray: ["ring", "diamond", "square", "circle", "hexagon", "triangle"] },
  { grid: 5, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 6 }, { shape: "triangle", cell: 12 }, { shape: "diamond", cell: 18 }], tray: ["diamond", "square", "circle", "triangle"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 4 }, { shape: "ring", cell: 8 }, { shape: "circle", cell: 16 }, { shape: "square", cell: 20 }], tray: ["circle", "ring", "hexagon", "square"] },
  { grid: 5, objects: [{ shape: "triangle", cell: 2 }, { shape: "diamond", cell: 10 }, { shape: "hexagon", cell: 14 }, { shape: "ring", cell: 22 }], tray: ["hexagon", "triangle", "ring", "diamond"] },
  { grid: 5, objects: [{ shape: "circle", cell: 1 }, { shape: "square", cell: 7 }, { shape: "triangle", cell: 13 }, { shape: "diamond", cell: 19 }, { shape: "hexagon", cell: 23 }], tray: ["triangle", "hexagon", "circle", "diamond", "square"] },
  { grid: 5, objects: [{ shape: "ring", cell: 3 }, { shape: "circle", cell: 9 }, { shape: "square", cell: 11 }, { shape: "triangle", cell: 17 }, { shape: "diamond", cell: 21 }], tray: ["diamond", "circle", "ring", "square", "triangle"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 0 }, { shape: "ring", cell: 5 }, { shape: "circle", cell: 12 }, { shape: "square", cell: 18 }, { shape: "triangle", cell: 24 }], tray: ["square", "triangle", "hexagon", "circle", "ring"] },
  { grid: 5, objects: [{ shape: "diamond", cell: 4 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 13 }, { shape: "circle", cell: 20 }, { shape: "square", cell: 22 }], tray: ["ring", "square", "diamond", "hexagon", "circle"] },
  { grid: 5, objects: [{ shape: "triangle", cell: 1 }, { shape: "diamond", cell: 8 }, { shape: "hexagon", cell: 15 }, { shape: "ring", cell: 16 }, { shape: "circle", cell: 24 }], tray: ["circle", "hexagon", "triangle", "ring", "diamond"] },
  { grid: 5, objects: [{ shape: "square", cell: 2 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 10 }, { shape: "hexagon", cell: 17 }, { shape: "ring", cell: 23 }], tray: ["hexagon", "ring", "square", "diamond", "triangle"] },
  { grid: 5, objects: [{ shape: "circle", cell: 3 }, { shape: "square", cell: 7 }, { shape: "triangle", cell: 11 }, { shape: "diamond", cell: 19 }, { shape: "hexagon", cell: 21 }], tray: ["triangle", "diamond", "circle", "hexagon", "square"] },
  { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 8 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 16 }, { shape: "diamond", cell: 24 }], tray: ["diamond", "triangle", "ring", "circle", "square"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 4 }, { shape: "ring", cell: 6 }, { shape: "circle", cell: 18 }, { shape: "square", cell: 20 }, { shape: "triangle", cell: 22 }], tray: ["circle", "hexagon", "triangle", "ring", "square"] },
  { grid: 5, objects: [{ shape: "diamond", cell: 1 }, { shape: "hexagon", cell: 9 }, { shape: "ring", cell: 13 }, { shape: "circle", cell: 17 }, { shape: "square", cell: 21 }, { shape: "triangle", cell: 5 }], tray: ["triangle", "circle", "ring", "diamond", "hexagon", "square"] },
  { grid: 5, objects: [{ shape: "circle", cell: 2 }, { shape: "square", cell: 10 }, { shape: "triangle", cell: 14 }, { shape: "diamond", cell: 18 }, { shape: "hexagon", cell: 22 }, { shape: "ring", cell: 6 }], tray: ["hexagon", "ring", "diamond", "square", "circle", "triangle"] },
  { grid: 5, objects: [{ shape: "ring", cell: 3 }, { shape: "circle", cell: 7 }, { shape: "square", cell: 11 }, { shape: "triangle", cell: 15 }, { shape: "diamond", cell: 23 }, { shape: "hexagon", cell: 19 }], tray: ["diamond", "hexagon", "triangle", "ring", "circle", "square"] },
  { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 4 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 20 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 8 }], tray: ["hexagon", "diamond", "ring", "square", "triangle", "circle"] },
  { grid: 5, objects: [{ shape: "circle", cell: 1 }, { shape: "square", cell: 5 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 13 }, { shape: "hexagon", cell: 17 }, { shape: "ring", cell: 21 }], tray: ["ring", "triangle", "circle", "hexagon", "square", "diamond"] },
  { grid: 5, objects: [{ shape: "diamond", cell: 2 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 10 }, { shape: "circle", cell: 14 }, { shape: "square", cell: 18 }, { shape: "triangle", cell: 22 }], tray: ["circle", "diamond", "triangle", "ring", "hexagon", "square"] },
  { grid: 5, objects: [{ shape: "square", cell: 3 }, { shape: "triangle", cell: 7 }, { shape: "diamond", cell: 11 }, { shape: "hexagon", cell: 15 }, { shape: "ring", cell: 19 }, { shape: "circle", cell: 23 }], tray: ["hexagon", "circle", "square", "ring", "triangle", "diamond"] },
  { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 6 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 18 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 16 }], tray: ["diamond", "hexagon", "triangle", "circle", "ring", "square"] },
  { grid: 5, objects: [{ shape: "circle", cell: 4 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 12 }, { shape: "diamond", cell: 16 }, { shape: "hexagon", cell: 20 }, { shape: "ring", cell: 10 }], tray: ["ring", "square", "hexagon", "diamond", "circle", "triangle"] },
  { grid: 5, objects: [{ shape: "triangle", cell: 0 }, { shape: "diamond", cell: 2 }, { shape: "hexagon", cell: 14 }, { shape: "ring", cell: 22 }, { shape: "circle", cell: 11 }, { shape: "square", cell: 13 }], tray: ["circle", "ring", "square", "triangle", "hexagon", "diamond"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 1 }, { shape: "ring", cell: 3 }, { shape: "circle", cell: 15 }, { shape: "square", cell: 21 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 17 }], tray: ["triangle", "hexagon", "diamond", "circle", "ring", "square"] },
  { grid: 5, objects: [{ shape: "square", cell: 5 }, { shape: "triangle", cell: 7 }, { shape: "diamond", cell: 19 }, { shape: "hexagon", cell: 23 }, { shape: "ring", cell: 11 }, { shape: "circle", cell: 13 }], tray: ["ring", "diamond", "hexagon", "square", "circle", "triangle"] },
  { grid: 5, objects: [{ shape: "circle", cell: 6 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 16 }, { shape: "diamond", cell: 18 }, { shape: "hexagon", cell: 2 }, { shape: "ring", cell: 22 }], tray: ["hexagon", "circle", "ring", "triangle", "square", "diamond"] },
  { grid: 5, objects: [{ shape: "diamond", cell: 0 }, { shape: "hexagon", cell: 4 }, { shape: "ring", cell: 20 }, { shape: "circle", cell: 24 }, { shape: "square", cell: 7 }, { shape: "triangle", cell: 17 }], tray: ["square", "ring", "diamond", "triangle", "hexagon", "circle"] },
  { grid: 5, objects: [{ shape: "ring", cell: 1 }, { shape: "circle", cell: 9 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 15 }, { shape: "diamond", cell: 23 }, { shape: "hexagon", cell: 19 }], tray: ["triangle", "hexagon", "ring", "circle", "diamond", "square"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 3 }, { shape: "ring", cell: 5 }, { shape: "circle", cell: 11 }, { shape: "square", cell: 13 }, { shape: "triangle", cell: 21 }, { shape: "diamond", cell: 17 }], tray: ["circle", "diamond", "square", "hexagon", "ring", "triangle"] },
  { grid: 5, objects: [{ shape: "triangle", cell: 2 }, { shape: "diamond", cell: 6 }, { shape: "hexagon", cell: 10 }, { shape: "ring", cell: 14 }, { shape: "circle", cell: 18 }, { shape: "square", cell: 22 }], tray: ["ring", "square", "triangle", "circle", "hexagon", "diamond"] },
  { grid: 5, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 16 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 4 }, { shape: "ring", cell: 20 }], tray: ["diamond", "ring", "hexagon", "circle", "triangle", "square"] },
  { grid: 5, objects: [{ shape: "square", cell: 1 }, { shape: "triangle", cell: 7 }, { shape: "diamond", cell: 13 }, { shape: "hexagon", cell: 19 }, { shape: "ring", cell: 3 }, { shape: "circle", cell: 21 }], tray: ["circle", "hexagon", "ring", "square", "diamond", "triangle"] },
  { grid: 5, objects: [{ shape: "diamond", cell: 4 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 18 }, { shape: "circle", cell: 22 }, { shape: "square", cell: 2 }, { shape: "triangle", cell: 14 }], tray: ["triangle", "circle", "diamond", "hexagon", "square", "ring"] },
  { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 2 }, { shape: "square", cell: 10 }, { shape: "triangle", cell: 14 }, { shape: "diamond", cell: 22 }, { shape: "hexagon", cell: 24 }], tray: ["hexagon", "triangle", "ring", "square", "circle", "diamond"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 5 }, { shape: "ring", cell: 9 }, { shape: "circle", cell: 15 }, { shape: "square", cell: 19 }, { shape: "triangle", cell: 1 }, { shape: "diamond", cell: 23 }], tray: ["diamond", "circle", "hexagon", "ring", "square", "triangle"] },
  { grid: 5, objects: [{ shape: "triangle", cell: 3 }, { shape: "diamond", cell: 7 }, { shape: "hexagon", cell: 11 }, { shape: "ring", cell: 13 }, { shape: "circle", cell: 17 }, { shape: "square", cell: 21 }], tray: ["square", "ring", "triangle", "hexagon", "diamond", "circle"] },
  { grid: 5, objects: [{ shape: "circle", cell: 4 }, { shape: "square", cell: 6 }, { shape: "triangle", cell: 8 }, { shape: "diamond", cell: 16 }, { shape: "hexagon", cell: 18 }, { shape: "ring", cell: 20 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
  { grid: 5, objects: [{ shape: "square", cell: 0 }, { shape: "triangle", cell: 12 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 2 }, { shape: "ring", cell: 10 }, { shape: "circle", cell: 14 }], tray: ["circle", "diamond", "ring", "hexagon", "triangle", "square"] },
  { grid: 5, objects: [{ shape: "diamond", cell: 1 }, { shape: "hexagon", cell: 23 }, { shape: "ring", cell: 5 }, { shape: "circle", cell: 19 }, { shape: "square", cell: 7 }, { shape: "triangle", cell: 17 }], tray: ["triangle", "square", "circle", "ring", "hexagon", "diamond"] },
  { grid: 5, objects: [{ shape: "ring", cell: 2 }, { shape: "circle", cell: 22 }, { shape: "square", cell: 6 }, { shape: "triangle", cell: 18 }, { shape: "diamond", cell: 10 }, { shape: "hexagon", cell: 14 }], tray: ["hexagon", "diamond", "triangle", "square", "circle", "ring"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 0 }, { shape: "ring", cell: 24 }, { shape: "circle", cell: 3 }, { shape: "square", cell: 21 }, { shape: "triangle", cell: 11 }, { shape: "diamond", cell: 13 }], tray: ["diamond", "triangle", "square", "circle", "ring", "hexagon"] },
  { grid: 5, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 1 }, { shape: "triangle", cell: 5 }, { shape: "diamond", cell: 6 }, { shape: "hexagon", cell: 12 }, { shape: "ring", cell: 18 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
  { grid: 5, objects: [{ shape: "ring", cell: 3 }, { shape: "circle", cell: 4 }, { shape: "square", cell: 8 }, { shape: "triangle", cell: 9 }, { shape: "diamond", cell: 16 }, { shape: "hexagon", cell: 22 }], tray: ["hexagon", "diamond", "triangle", "square", "circle", "ring"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 20 }, { shape: "ring", cell: 21 }, { shape: "circle", cell: 15 }, { shape: "square", cell: 16 }, { shape: "triangle", cell: 7 }, { shape: "diamond", cell: 13 }], tray: ["triangle", "circle", "ring", "hexagon", "square", "diamond"] },
  { grid: 5, objects: [{ shape: "diamond", cell: 23 }, { shape: "hexagon", cell: 24 }, { shape: "ring", cell: 18 }, { shape: "circle", cell: 19 }, { shape: "square", cell: 11 }, { shape: "triangle", cell: 17 }], tray: ["square", "ring", "diamond", "hexagon", "circle", "triangle"] },
  { grid: 5, objects: [{ shape: "triangle", cell: 2 }, { shape: "diamond", cell: 10 }, { shape: "hexagon", cell: 12 }, { shape: "ring", cell: 14 }, { shape: "circle", cell: 22 }, { shape: "square", cell: 6 }], tray: ["circle", "square", "ring", "hexagon", "diamond", "triangle"] },
  { grid: 5, objects: [{ shape: "square", cell: 1 }, { shape: "triangle", cell: 3 }, { shape: "diamond", cell: 11 }, { shape: "hexagon", cell: 13 }, { shape: "ring", cell: 21 }, { shape: "circle", cell: 23 }], tray: ["ring", "circle", "hexagon", "diamond", "triangle", "square"] },
  { grid: 5, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 4 }, { shape: "triangle", cell: 6 }, { shape: "diamond", cell: 8 }, { shape: "hexagon", cell: 16 }, { shape: "ring", cell: 18 }], tray: ["hexagon", "ring", "triangle", "diamond", "circle", "square"] },
  { grid: 5, objects: [{ shape: "ring", cell: 20 }, { shape: "circle", cell: 24 }, { shape: "square", cell: 15 }, { shape: "triangle", cell: 19 }, { shape: "diamond", cell: 5 }, { shape: "hexagon", cell: 9 }], tray: ["diamond", "hexagon", "square", "triangle", "ring", "circle"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 1 }, { shape: "ring", cell: 7 }, { shape: "circle", cell: 13 }, { shape: "square", cell: 17 }, { shape: "triangle", cell: 23 }, { shape: "diamond", cell: 11 }], tray: ["triangle", "diamond", "square", "circle", "ring", "hexagon"] },
  { grid: 5, objects: [{ shape: "diamond", cell: 3 }, { shape: "hexagon", cell: 5 }, { shape: "ring", cell: 11 }, { shape: "circle", cell: 13 }, { shape: "square", cell: 19 }, { shape: "triangle", cell: 21 }], tray: ["circle", "triangle", "ring", "hexagon", "square", "diamond"] },
  { grid: 5, objects: [{ shape: "triangle", cell: 0 }, { shape: "diamond", cell: 2 }, { shape: "hexagon", cell: 10 }, { shape: "ring", cell: 12 }, { shape: "circle", cell: 20 }, { shape: "square", cell: 22 }], tray: ["square", "circle", "ring", "hexagon", "diamond", "triangle"] },
  { grid: 5, objects: [{ shape: "square", cell: 4 }, { shape: "triangle", cell: 14 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 16 }, { shape: "circle", cell: 8 }], tray: ["circle", "ring", "hexagon", "diamond", "triangle", "square"] },
  { grid: 5, objects: [{ shape: "circle", cell: 2 }, { shape: "square", cell: 10 }, { shape: "triangle", cell: 12 }, { shape: "diamond", cell: 14 }, { shape: "hexagon", cell: 22 }, { shape: "ring", cell: 18 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
  { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 8 }, { shape: "square", cell: 12 }, { shape: "triangle", cell: 16 }, { shape: "diamond", cell: 24 }, { shape: "hexagon", cell: 4 }], tray: ["hexagon", "diamond", "triangle", "square", "circle", "ring"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 1 }, { shape: "ring", cell: 5 }, { shape: "circle", cell: 9 }, { shape: "square", cell: 15 }, { shape: "triangle", cell: 19 }, { shape: "diamond", cell: 23 }], tray: ["diamond", "triangle", "square", "circle", "ring", "hexagon"] },
  { grid: 5, objects: [{ shape: "diamond", cell: 3 }, { shape: "hexagon", cell: 7 }, { shape: "ring", cell: 11 }, { shape: "circle", cell: 17 }, { shape: "square", cell: 21 }, { shape: "triangle", cell: 13 }], tray: ["triangle", "square", "circle", "ring", "hexagon", "diamond"] },
  { grid: 5, objects: [{ shape: "triangle", cell: 6 }, { shape: "diamond", cell: 8 }, { shape: "hexagon", cell: 16 }, { shape: "ring", cell: 18 }, { shape: "circle", cell: 2 }, { shape: "square", cell: 22 }], tray: ["square", "circle", "ring", "hexagon", "diamond", "triangle"] },
  { grid: 5, objects: [{ shape: "square", cell: 0 }, { shape: "triangle", cell: 4 }, { shape: "diamond", cell: 20 }, { shape: "hexagon", cell: 24 }, { shape: "ring", cell: 12 }, { shape: "circle", cell: 7 }], tray: ["circle", "ring", "hexagon", "diamond", "triangle", "square"] },
  { grid: 5, objects: [{ shape: "circle", cell: 1 }, { shape: "square", cell: 3 }, { shape: "triangle", cell: 21 }, { shape: "diamond", cell: 23 }, { shape: "hexagon", cell: 11 }, { shape: "ring", cell: 13 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
  { grid: 5, objects: [{ shape: "ring", cell: 5 }, { shape: "circle", cell: 9 }, { shape: "square", cell: 15 }, { shape: "triangle", cell: 19 }, { shape: "diamond", cell: 2 }, { shape: "hexagon", cell: 22 }], tray: ["hexagon", "diamond", "triangle", "square", "circle", "ring"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 0 }, { shape: "ring", cell: 6 }, { shape: "circle", cell: 12 }, { shape: "square", cell: 18 }, { shape: "triangle", cell: 24 }, { shape: "diamond", cell: 4 }], tray: ["diamond", "triangle", "square", "circle", "ring", "hexagon"] },
  { grid: 5, objects: [{ shape: "diamond", cell: 4 }, { shape: "hexagon", cell: 8 }, { shape: "ring", cell: 12 }, { shape: "circle", cell: 16 }, { shape: "square", cell: 20 }, { shape: "triangle", cell: 0 }], tray: ["triangle", "square", "circle", "ring", "hexagon", "diamond"] },
  { grid: 5, objects: [{ shape: "triangle", cell: 1 }, { shape: "diamond", cell: 7 }, { shape: "hexagon", cell: 13 }, { shape: "ring", cell: 17 }, { shape: "circle", cell: 23 }, { shape: "square", cell: 9 }], tray: ["square", "circle", "ring", "hexagon", "diamond", "triangle"] },
  { grid: 5, objects: [{ shape: "square", cell: 3 }, { shape: "triangle", cell: 5 }, { shape: "diamond", cell: 11 }, { shape: "hexagon", cell: 13 }, { shape: "ring", cell: 19 }, { shape: "circle", cell: 21 }], tray: ["circle", "ring", "hexagon", "diamond", "triangle", "square"] },
  { grid: 5, objects: [{ shape: "circle", cell: 2 }, { shape: "square", cell: 14 }, { shape: "triangle", cell: 22 }, { shape: "diamond", cell: 10 }, { shape: "hexagon", cell: 6 }, { shape: "ring", cell: 18 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
  { grid: 5, objects: [{ shape: "ring", cell: 0 }, { shape: "circle", cell: 4 }, { shape: "square", cell: 20 }, { shape: "triangle", cell: 24 }, { shape: "diamond", cell: 2 }, { shape: "hexagon", cell: 22 }], tray: ["hexagon", "diamond", "triangle", "square", "circle", "ring"] },
  { grid: 5, objects: [{ shape: "hexagon", cell: 1 }, { shape: "ring", cell: 9 }, { shape: "circle", cell: 11 }, { shape: "square", cell: 13 }, { shape: "triangle", cell: 15 }, { shape: "diamond", cell: 23 }], tray: ["diamond", "triangle", "square", "circle", "ring", "hexagon"] },
  { grid: 5, objects: [{ shape: "diamond", cell: 0 }, { shape: "hexagon", cell: 8 }, { shape: "ring", cell: 16 }, { shape: "circle", cell: 24 }, { shape: "square", cell: 4 }, { shape: "triangle", cell: 12 }], tray: ["triangle", "square", "circle", "ring", "hexagon", "diamond"] },
  { grid: 5, objects: [{ shape: "triangle", cell: 3 }, { shape: "diamond", cell: 7 }, { shape: "hexagon", cell: 11 }, { shape: "ring", cell: 13 }, { shape: "circle", cell: 17 }, { shape: "square", cell: 21 }], tray: ["square", "circle", "ring", "hexagon", "diamond", "triangle"] },
  { grid: 5, objects: [{ shape: "circle", cell: 0 }, { shape: "square", cell: 4 }, { shape: "triangle", cell: 6 }, { shape: "diamond", cell: 18 }, { shape: "hexagon", cell: 20 }, { shape: "ring", cell: 24 }], tray: ["ring", "hexagon", "diamond", "triangle", "square", "circle"] },
];

function toLevel(entry: LegacyLevel): RememberWhereLevelData {
  return {
    grid: entry.grid,
    objects: entry.objects.map((object) => ({ shape: object.shape, cell: object.cell })),
    tray: [...entry.tray],
    objective: { type: "solve" },
  };
}

function difficultyFor(index: number): number {
  const level = LEGACY_LEVELS[index - 1];
  const shapes = level?.objects.length ?? 2;
  const gridBump = (level?.grid ?? 3) >= 5 ? 1 : 0;
  return Math.min(10, Math.max(1, Math.round((index / 100) * 8 + (shapes - 2) * 0.5 + gridBump)));
}

export const CAMPAIGN_LEVELS = 100;

export const rememberWhereCampaign: LevelCampaign<RememberWhereLevelData> = {
  gameId: "remember-where",
  levels: staticLevels("remember-where", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    const round = generateEndlessLevel(index, ENDLESS_SEED);
    return {
      id: `remember-where-${index}`,
      index,
      difficulty: 10,
      data: {
        grid: round.grid,
        objects: round.objects.map((object) => ({ shape: object.shape, cell: object.cell })),
        tray: [...round.tray],
        objective: { type: "solve" },
      },
    };
  },
};

export function levelConfig(index: number): RememberRound {
  return normalizeLevel(getLevel(rememberWhereCampaign, index).data, index);
}
