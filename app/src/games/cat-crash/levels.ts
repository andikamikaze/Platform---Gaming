/*
 * Campaign data for cat-crash. Levels 1-100 are the handcrafted LEVELS table
 * ported verbatim from Gaming/cat-crash.js; 101+ reuses the legacy deterministic
 * endless generator (seeded by level number, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type BlockSpec,
  type CatCrashLevel,
  type DogKind,
  type DogPlacement,
  type Material,
  DOG_KINDS,
  GROUND,
  levelFair,
  rng32,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface RawLevel {
  name: string;
  ammo: readonly number[];
  blocks: BlockSpec[];
  dogs: DogPlacement[];
}

/* Level authoring helpers, ported from the legacy file. */
const B = (mat: Material, x: number, y: number, w: number, h: number): BlockSpec => ({
  x,
  y,
  w,
  h,
  mat,
});
const D = (kind: DogKind, x: number, y: number): DogPlacement => ({ x, y, kind });
/* Column from the ground. */
const P = (mat: Material, x: number, h: number, w = 16): BlockSpec => B(mat, x, GROUND - h, w, h);
/* Column above a base line. */
const C = (mat: Material, x: number, baseY: number, h: number, w = 16): BlockSpec =>
  B(mat, x, baseY - h, w, h);
/* Horizontal beam. */
const R = (mat: Material, x: number, y: number, w: number, t = 16): BlockSpec => B(mat, x, y, w, t);
/* Kennel: two posts plus a roof. */
const K9 = (mat: Material, x: number, h = 80, w = 110): BlockSpec[] => [
  P(mat, x, h),
  P(mat, x + w - 16, h),
  R(mat, x - 8, GROUND - h - 16, w + 16),
];
/* Dog standing on a base line. */
const DG = (kind: DogKind, x: number, baseY = GROUND): DogPlacement =>
  D(kind, x, baseY - DOG_KINDS[kind].r);

/* Loadout ammo per tier: [tabby, zip, chunk, boom]. */
const AMMO_T1: readonly number[] = [1, 1, 1, 1];
const AMMO_T2: readonly number[] = [2, 1, 1, 1];
const AMMO_T3: readonly number[] = [2, 1, 1, 2];
const AMMO_T4: readonly number[] = [2, 2, 1, 2];
const AMMO_T5: readonly number[] = [3, 2, 1, 2];
const AMMO_T6: readonly number[] = [3, 2, 2, 3];
const AMMO_T7: readonly number[] = [4, 3, 2, 4];

const LEGACY_LEVELS: readonly RawLevel[] = [
    // 1-10 · Warm-up Yard
    {
        name: "First Paw", ammo: AMMO_T1,
        blocks: [...K9("wood", 760, 64, 100)],
        dogs: [DG("small", 810)]
    },
    {
        name: "Twin Tents", ammo: AMMO_T1,
        blocks: [...K9("wood", 720, 64, 96), ...K9("wood", 1100, 64, 96)],
        dogs: [DG("small", 768), DG("small", 1148)]
    },
    {
        name: "Roof Cat", ammo: AMMO_T1,
        blocks: [...K9("wood", 780, 80, 110)],
        dogs: [DG("small", 835), DG("small", 835, 374)]
    },
    {
        name: "Glass House", ammo: AMMO_T1,
        blocks: [...K9("glass", 820, 64, 110)],
        dogs: [DG("bulldog", 875)]
    },
    {
        name: "High Perch", ammo: AMMO_T1,
        blocks: [P("wood", 900, 150), R("wood", 860, 304, 130)],
        dogs: [DG("small", 925, 304), DG("small", 1020)]
    },
    {
        name: "Double Decker", ammo: AMMO_T1,
        blocks: [...K9("wood", 780, 64, 110), C("wood", 780, 390, 64), C("wood", 874, 390, 64), R("wood", 772, 310, 126)],
        dogs: [DG("small", 835), DG("small", 835, 390)]
    },
    {
        name: "Wide Yard", ammo: AMMO_T1,
        blocks: [...K9("wood", 760, 80, 180)],
        dogs: [DG("small", 810), DG("small", 890)]
    },
    {
        name: "Twin Towers", ammo: AMMO_T1,
        blocks: [...K9("wood", 720, 112, 90), ...K9("wood", 1120, 112, 90)],
        dogs: [DG("small", 765, 342), DG("bulldog", 1165, 342)]
    },
    {
        name: "Stone Gate", ammo: AMMO_T1,
        blocks: [P("stone", 820, 80), R("wood", 812, 374, 156)],
        dogs: [DG("small", 930)]
    },
    {
        name: "Mini Fort", ammo: AMMO_T1,
        blocks: [...K9("wood", 740, 80, 110), ...K9("glass", 1120, 64, 100)],
        dogs: [DG("small", 795), DG("bulldog", 1170)]
    },
    // 11-20 · Glass Gardens & bulldog intro
    {
        name: "Glass Tower", ammo: AMMO_T1,
        blocks: [...K9("glass", 760, 96, 100), C("glass", 760, 358, 64), C("glass", 844, 358, 64), R("glass", 752, 278, 116)],
        dogs: [DG("bulldog", 810), DG("small", 810, 358)]
    },
    {
        name: "Cat Walk", ammo: AMMO_T1,
        blocks: [P("wood", 800, 112), R("wood", 760, 342, 140), P("wood", 1040, 64), R("wood", 1000, 390, 140)],
        dogs: [DG("small", 860, 342), DG("bulldog", 1100, 390)]
    },
    {
        name: "Far Corner", ammo: AMMO_T1,
        blocks: [...K9("wood", 1380, 80, 110)],
        dogs: [DG("bulldog", 1435), DG("small", 1435, 374)]
    },
    {
        name: "Split Yard", ammo: AMMO_T1,
        blocks: [...K9("glass", 700, 80, 100), ...K9("wood", 1300, 80, 100)],
        dogs: [DG("small", 750), DG("bulldog", 1350)]
    },
    {
        name: "Bulldog Bunker", ammo: AMMO_T1,
        blocks: [P("glass", 820, 64), P("stone", 920, 64), R("stone", 812, 390, 126)],
        dogs: [DG("bulldog", 870)]
    },
    {
        name: "Stair Steps", ammo: AMMO_T1,
        blocks: [P("wood", 780, 64), R("wood", 770, 390, 120), C("wood", 840, 390, 64), R("wood", 830, 310, 120), C("wood", 900, 310, 64), R("wood", 890, 230, 120)],
        dogs: [DG("small", 810, 390), DG("bulldog", 950, 230)]
    },
    {
        name: "Hanging Roof", ammo: AMMO_T1,
        blocks: [P("wood", 840, 128), R("wood", 800, 326, 180)],
        dogs: [DG("bulldog", 920), DG("small", 920, 326)]
    },
    {
        name: "Twin Glass", ammo: AMMO_T1,
        blocks: [...K9("glass", 720, 80, 90), ...K9("glass", 1120, 80, 90)],
        dogs: [DG("bulldog", 765), DG("bulldog", 1165)]
    },
    {
        name: "The Chimney", ammo: AMMO_T1,
        blocks: [P("wood", 900, 160), P("wood", 948, 160), R("wood", 892, 294, 72)],
        dogs: [DG("small", 920, 294), DG("small", 1040)]
    },
    {
        name: "Gate Crasher", ammo: AMMO_T1,
        blocks: [P("stone", 780, 96, 24), ...K9("wood", 880, 64, 100)],
        dogs: [DG("bulldog", 850), DG("small", 930)]
    },
    // 21-30 · Brick Row
    {
        name: "Stone Posts", ammo: AMMO_T2,
        blocks: [...K9("stone", 780, 80, 110)],
        dogs: [DG("small", 835), DG("bulldog", 835, 374)]
    },
    {
        name: "Behind the Wall", ammo: AMMO_T2,
        blocks: [P("stone", 760, 96, 28), ...K9("wood", 880, 64, 100)],
        dogs: [DG("bulldog", 820), DG("small", 930)]
    },
    {
        name: "Two Bunkers", ammo: AMMO_T2,
        blocks: [...K9("stone", 720, 64, 100), ...K9("stone", 1140, 64, 100)],
        dogs: [DG("bulldog", 770), DG("bulldog", 1190)]
    },
    {
        name: "Cross Beam", ammo: AMMO_T2,
        blocks: [P("wood", 800, 112), P("wood", 1000, 112), R("stone", 790, 342, 230)],
        dogs: [DG("small", 860, 342), DG("small", 940, 342), DG("bulldog", 900)]
    },
    {
        name: "Dog Pile", ammo: AMMO_T2,
        blocks: [P("wood", 820, 80), P("wood", 940, 80), R("wood", 812, 374, 146), C("wood", 840, 374, 64), R("wood", 812, 294, 146)],
        dogs: [DG("bulldog", 876), DG("small", 876, 374), DG("small", 876, 294)]
    },
    {
        name: "The Porch", ammo: AMMO_T2,
        blocks: [P("wood", 800, 64), P("wood", 1040, 64), R("wood", 792, 390, 256)],
        dogs: [DG("small", 850), DG("bulldog", 1000)]
    },
    {
        name: "Split Levels", ammo: AMMO_T2,
        blocks: [...K9("wood", 700, 80, 100), P("stone", 1150, 128), R("wood", 1110, 326, 180)],
        dogs: [DG("small", 750), DG("bulldog", 1200, 326)]
    },
    {
        name: "Stone Cage", ammo: AMMO_T2,
        blocks: [P("stone", 800, 96), P("stone", 920, 96), R("glass", 792, 358, 146)],
        dogs: [DG("bulldog", 860)]
    },
    {
        name: "Tower & Tunnel", ammo: AMMO_T2,
        blocks: [...K9("stone", 760, 112, 100), P("wood", 1000, 64), R("wood", 992, 390, 140)],
        dogs: [DG("bulldog", 810), DG("small", 1060)]
    },
    {
        name: "Bulldog Duo", ammo: AMMO_T2,
        blocks: [...K9("wood", 760, 80, 110), ...K9("stone", 1120, 80, 110)],
        dogs: [DG("bulldog", 815), DG("bulldog", 1175, 374)]
    },
    // 31-40 · Twin Yards
    {
        name: "Twin Yards", ammo: AMMO_T2,
        blocks: [...K9("wood", 700, 80, 110), ...K9("wood", 1150, 80, 110)],
        dogs: [DG("small", 755), DG("bulldog", 1205), DG("small", 1205, 374)]
    },
    {
        name: "Over and Under", ammo: AMMO_T2,
        blocks: [P("wood", 780, 128), R("wood", 770, 326, 160), ...K9("stone", 1050, 64, 100)],
        dogs: [DG("small", 850, 326), DG("small", 850), DG("bulldog", 1100)]
    },
    {
        name: "The Long Yard", ammo: AMMO_T2,
        blocks: [...K9("glass", 680, 64, 90), ...K9("glass", 1000, 80, 100), ...K9("wood", 1320, 96, 110)],
        dogs: [DG("bulldog", 725), DG("small", 1050), DG("small", 1375), DG("bulldog", 1375, 358)]
    },
    {
        name: "Double Gate", ammo: AMMO_T2,
        blocks: [P("stone", 760, 96), P("stone", 1040, 96), R("wood", 752, 358, 304)],
        dogs: [DG("small", 820), DG("small", 960), DG("bulldog", 900)]
    },
    {
        name: "Bridge Outpost", ammo: AMMO_T2,
        blocks: [P("wood", 800, 112), P("wood", 1100, 112), R("wood", 790, 342, 320)],
        dogs: [DG("small", 880, 342), DG("bulldog", 1020, 342), DG("small", 950)]
    },
    {
        name: "High and Low", ammo: AMMO_T2,
        blocks: [...K9("stone", 720, 128, 100), ...K9("wood", 1150, 48, 100)],
        dogs: [DG("bulldog", 770), DG("small", 770, 326), DG("small", 1200)]
    },
    {
        name: "Stone Twins", ammo: AMMO_T2,
        blocks: [...K9("stone", 700, 96, 100), ...K9("stone", 1150, 96, 100)],
        dogs: [DG("bulldog", 750), DG("bulldog", 1200), DG("small", 1200, 358)]
    },
    {
        name: "The Alley", ammo: AMMO_T2,
        blocks: [P("stone", 820, 80), P("stone", 980, 80), R("wood", 812, 374, 186), ...K9("wood", 1100, 64, 100)],
        dogs: [DG("small", 900), DG("bulldog", 1150), DG("small", 1150, 390)]
    },
    {
        name: "Stacked Bunker", ammo: AMMO_T2,
        blocks: [...K9("stone", 760, 64, 110), C("stone", 760, 390, 64), C("stone", 854, 390, 64), R("wood", 752, 310, 126), P("glass", 1100, 96)],
        dogs: [DG("bulldog", 815), DG("small", 815, 390), DG("small", 1150)]
    },
    {
        name: "Three Posts", ammo: AMMO_T2,
        blocks: [P("wood", 760, 64), R("wood", 752, 390, 120), P("wood", 900, 96), R("wood", 892, 358, 160), P("wood", 1040, 128), R("wood", 1032, 326, 120)],
        dogs: [DG("small", 810), DG("bulldog", 950), DG("small", 1080)]
    },
    // 41-50 · Bulldog Barracks
    {
        name: "Bulldog Barracks", ammo: AMMO_T3,
        blocks: [...K9("wood", 720, 80, 120), ...K9("stone", 1120, 80, 120)],
        dogs: [DG("bulldog", 780), DG("small", 780, 374), DG("bulldog", 1180), DG("small", 1180, 374)]
    },
    {
        name: "Triple Kennel", ammo: AMMO_T3,
        blocks: [...K9("glass", 680, 64, 90), ...K9("wood", 950, 80, 100), ...K9("stone", 1250, 96, 110)],
        dogs: [DG("bulldog", 725), DG("bulldog", 1000), DG("small", 1000, 374), DG("small", 1305)]
    },
    {
        name: "The Big Yard", ammo: AMMO_T3,
        blocks: [...K9("wood", 720, 96, 140), ...K9("stone", 1200, 64, 120)],
        dogs: [DG("small", 770), DG("bulldog", 820), DG("bulldog", 1260), DG("small", 1260, 390)]
    },
    {
        name: "Roof Runners", ammo: AMMO_T3,
        blocks: [P("wood", 760, 112), P("wood", 980, 112), R("wood", 750, 342, 246)],
        dogs: [DG("small", 820, 342), DG("bulldog", 900, 342), DG("small", 940, 342), DG("bulldog", 860)]
    },
    {
        name: "The Big Kennel", ammo: [3, 1, 1, 3],
        blocks: [P("stone", 950, 80, 20), P("stone", 1150, 80, 20), P("stone", 1350, 80, 20), P("stone", 1580, 80, 20),
            R("wood", 942, 374, 236), R("wood", 1342, 374, 266),
            C("wood", 1000, 374, 64), C("wood", 1120, 374, 64), R("wood", 992, 294, 152),
            C("glass", 1400, 374, 64), C("glass", 1520, 374, 64), R("wood", 1392, 294, 150)],
        dogs: [DG("boss", 1260), DG("small", 1200), DG("small", 1050), DG("bulldog", 1470), DG("small", 1068, 294), DG("bulldog", 1466, 294)]
    },
    {
        name: "Stone Balcony", ammo: AMMO_T3,
        blocks: [...K9("stone", 760, 64, 110), C("stone", 820, 390, 80), R("wood", 760, 310, 180), ...K9("wood", 1200, 80, 100)],
        dogs: [DG("bulldog", 815), DG("small", 850, 310), DG("bulldog", 1250), DG("small", 1250, 374)]
    },
    {
        name: "Stone Fort", ammo: AMMO_T3,
        blocks: [P("stone", 740, 96), P("stone", 940, 96), R("stone", 732, 358, 224), ...K9("wood", 1150, 64, 100)],
        dogs: [DG("bulldog", 820), DG("small", 840, 358), DG("bulldog", 1200), DG("small", 1200, 390)]
    },
    {
        name: "Balcony", ammo: AMMO_T3,
        blocks: [P("wood", 800, 128), R("wood", 790, 326, 180), P("wood", 1100, 64), R("wood", 1092, 390, 140)],
        dogs: [DG("small", 850, 326), DG("bulldog", 850), DG("bulldog", 1150, 390), DG("small", 1150)]
    },
    {
        name: "The Gauntlet", ammo: AMMO_T3,
        blocks: [...K9("glass", 680, 64, 90), ...K9("wood", 950, 80, 100), ...K9("stone", 1240, 96, 110)],
        dogs: [DG("bulldog", 725), DG("small", 725, 390), DG("bulldog", 1000), DG("bulldog", 1295)]
    },
    {
        name: "Boss Yard", ammo: AMMO_T3,
        blocks: [...K9("stone", 800, 80, 130), ...K9("wood", 1200, 64, 110)],
        dogs: [DG("boss", 865), DG("small", 865, 374), DG("bulldog", 1255), DG("small", 1255, 390)]
    },
    // 51-60 · Stone Forts
    {
        name: "Fortress Gate", ammo: AMMO_T4,
        blocks: [P("stone", 760, 112, 24), P("stone", 980, 112, 24), R("stone", 752, 342, 252)],
        dogs: [DG("bulldog", 820), DG("small", 920), DG("small", 870, 342)]
    },
    {
        name: "Triple Tower", ammo: AMMO_T4,
        blocks: [...K9("wood", 700, 96, 90), ...K9("stone", 950, 96, 100), ...K9("glass", 1200, 96, 100)],
        dogs: [DG("bulldog", 745), DG("bulldog", 1000), DG("small", 1000, 358), DG("bulldog", 1250)]
    },
    {
        name: "The Keep", ammo: AMMO_T4,
        blocks: [P("stone", 780, 96), P("stone", 900, 96), R("stone", 772, 358, 146), C("stone", 820, 358, 64), R("wood", 772, 278, 146)],
        dogs: [DG("bulldog", 865), DG("small", 865, 358), DG("small", 865, 278)]
    },
    {
        name: "Split Fort", ammo: AMMO_T4,
        blocks: [...K9("stone", 700, 80, 110), ...K9("stone", 1150, 80, 110)],
        dogs: [DG("bulldog", 755), DG("small", 755, 374), DG("bulldog", 1205), DG("small", 1205, 374)]
    },
    {
        name: "Bulldog Row", ammo: AMMO_T4,
        blocks: [...K9("wood", 680, 64, 90), ...K9("wood", 880, 64, 90), ...K9("stone", 1080, 64, 90), ...K9("wood", 1280, 64, 90)],
        dogs: [DG("bulldog", 725), DG("bulldog", 925), DG("bulldog", 1125), DG("bulldog", 1325)]
    },
    {
        name: "Glass Fort", ammo: AMMO_T4,
        blocks: [...K9("glass", 720, 96, 100), ...K9("glass", 1000, 96, 100), ...K9("glass", 1280, 96, 100)],
        dogs: [DG("bulldog", 770), DG("bulldog", 1050), DG("small", 1050, 358), DG("bulldog", 1330)]
    },
    {
        name: "The Rampart", ammo: AMMO_T4,
        blocks: [P("stone", 760, 64), P("stone", 860, 64), P("stone", 960, 64), R("wood", 752, 390, 224), ...K9("wood", 1150, 80, 100)],
        dogs: [DG("small", 800), DG("bulldog", 900), DG("small", 900, 390), DG("bulldog", 1200)]
    },
    {
        name: "Twin Courtyard", ammo: AMMO_T4,
        blocks: [...K9("wood", 700, 80, 100), ...K9("stone", 900, 80, 100), ...K9("wood", 1200, 80, 100)],
        dogs: [DG("bulldog", 750), DG("bulldog", 950), DG("bulldog", 1250), DG("small", 1250, 374)]
    },
    {
        name: "Siege Yard", ammo: AMMO_T4,
        blocks: [P("stone", 740, 96), R("stone", 732, 358, 160), ...K9("wood", 960, 80, 100), ...K9("stone", 1240, 96, 110)],
        dogs: [DG("small", 800), DG("bulldog", 1010), DG("small", 1010, 374), DG("bulldog", 1295)]
    },
    {
        name: "Boss Bunker", ammo: AMMO_T4,
        blocks: [P("stone", 780, 96), P("stone", 940, 96), R("stone", 772, 358, 186), ...K9("wood", 1180, 80, 110)],
        dogs: [DG("boss", 860), DG("small", 860, 358), DG("bulldog", 1235), DG("small", 1235, 374)]
    },
    // 61-70 · Sky Kennels
    {
        name: "Sky Kennel", ammo: AMMO_T4,
        blocks: [...K9("wood", 720, 160, 100), ...K9("glass", 1000, 96, 100)],
        dogs: [DG("bulldog", 770), DG("small", 770, 294), DG("bulldog", 1050), DG("small", 1050, 358)]
    },
    {
        name: "Tower Stack", ammo: AMMO_T4,
        blocks: [...K9("wood", 760, 64, 110), C("wood", 760, 390, 64), C("wood", 854, 390, 64), R("wood", 752, 310, 126), ...K9("stone", 1100, 64, 110)],
        dogs: [DG("bulldog", 815), DG("small", 815, 390), DG("bulldog", 1155), DG("small", 1155, 390)]
    },
    {
        name: "High Wire", ammo: AMMO_T4,
        blocks: [P("wood", 800, 160), P("wood", 1100, 160), R("wood", 790, 294, 320)],
        dogs: [DG("small", 860, 294), DG("bulldog", 960, 294), DG("small", 1040, 294), DG("bulldog", 900)]
    },
    {
        name: "Cloud Fort", ammo: AMMO_T4,
        blocks: [...K9("stone", 700, 128, 110), ...K9("wood", 1000, 96, 100)],
        dogs: [DG("bulldog", 755), DG("small", 755, 326), DG("bulldog", 1050), DG("small", 1050, 358)]
    },
    {
        name: "Twin Spires", ammo: AMMO_T4,
        blocks: [...K9("wood", 700, 112, 90), ...K9("wood", 1200, 112, 90)],
        dogs: [DG("bulldog", 745), DG("small", 745, 342), DG("bulldog", 1245), DG("small", 1245, 342)]
    },
    {
        name: "The Aviary", ammo: AMMO_T4,
        blocks: [...K9("glass", 720, 128, 100), ...K9("glass", 980, 128, 100), ...K9("glass", 1240, 128, 100)],
        dogs: [DG("small", 770, 326), DG("bulldog", 1030, 326), DG("small", 1290, 326), DG("bulldog", 900)]
    },
    {
        name: "Skylight", ammo: AMMO_T4,
        blocks: [P("wood", 820, 128), R("glass", 810, 326, 180), ...K9("stone", 1120, 80, 110)],
        dogs: [DG("bulldog", 880), DG("small", 880, 326), DG("bulldog", 1175), DG("small", 1175, 374)]
    },
    {
        name: "Long Fall", ammo: AMMO_T4,
        blocks: [...K9("stone", 760, 160, 110), ...K9("wood", 1120, 80, 100)],
        dogs: [DG("bulldog", 815), DG("small", 815, 294), DG("bulldog", 1170), DG("small", 1170, 374)]
    },
    {
        name: "Tower Maze", ammo: AMMO_T4,
        blocks: [...K9("wood", 680, 96, 90), ...K9("stone", 860, 128, 100), ...K9("wood", 1080, 64, 90), ...K9("stone", 1280, 96, 100)],
        dogs: [DG("bulldog", 725), DG("bulldog", 910), DG("small", 910, 326), DG("bulldog", 1125), DG("bulldog", 1330)]
    },
    {
        name: "Boss Tower", ammo: AMMO_T4,
        blocks: [...K9("stone", 760, 128, 120), ...K9("wood", 1150, 96, 110)],
        dogs: [DG("boss", 820), DG("small", 820, 326), DG("bulldog", 1205), DG("small", 1205, 358)]
    },
    // 71-80 · Gauntlet
    {
        name: "Gauntlet I", ammo: AMMO_T5,
        blocks: [...K9("wood", 680, 64, 90), ...K9("stone", 880, 80, 100), ...K9("wood", 1100, 96, 100), ...K9("stone", 1320, 64, 90)],
        dogs: [DG("bulldog", 725), DG("bulldog", 930), DG("small", 930, 374), DG("bulldog", 1150), DG("bulldog", 1365)]
    },
    {
        name: "Gauntlet II", ammo: AMMO_T5,
        blocks: [...K9("glass", 680, 96, 90), ...K9("wood", 900, 96, 100), ...K9("stone", 1140, 96, 100), ...K9("glass", 1380, 96, 90)],
        dogs: [DG("bulldog", 725), DG("bulldog", 950), DG("bulldog", 1190), DG("small", 1190, 358), DG("bulldog", 1425)]
    },
    {
        name: "Three Yards", ammo: AMMO_T5,
        blocks: [...K9("wood", 700, 80, 110), ...K9("stone", 980, 80, 110), ...K9("wood", 1260, 80, 110)],
        dogs: [DG("bulldog", 755), DG("small", 755, 374), DG("bulldog", 1035), DG("small", 1035, 374), DG("bulldog", 1315)]
    },
    {
        name: "Stone Gauntlet", ammo: AMMO_T5,
        blocks: [P("stone", 720, 96), R("stone", 712, 358, 180), ...K9("stone", 940, 80, 100), ...K9("stone", 1180, 96, 110), ...K9("stone", 1420, 64, 90)],
        dogs: [DG("bulldog", 800), DG("bulldog", 990), DG("bulldog", 1235), DG("small", 1235, 358), DG("bulldog", 1465)]
    },
    {
        name: "Crossfire", ammo: AMMO_T5,
        blocks: [P("wood", 760, 128), R("wood", 750, 326, 160), P("stone", 1080, 128), R("wood", 1070, 326, 160), ...K9("wood", 900, 64, 100)],
        dogs: [DG("small", 820, 326), DG("bulldog", 950), DG("small", 1130, 326), DG("bulldog", 950, 390), DG("small", 1040)]
    },
    {
        name: "The Long March", ammo: AMMO_T5,
        blocks: [...K9("wood", 660, 64, 90), ...K9("stone", 860, 80, 100), ...K9("wood", 1080, 96, 100), ...K9("stone", 1300, 80, 100), ...K9("wood", 1500, 64, 90)],
        dogs: [DG("bulldog", 705), DG("bulldog", 910), DG("bulldog", 1130), DG("small", 1130, 358), DG("bulldog", 1350)]
    },
    {
        name: "Kennel Row", ammo: AMMO_T5,
        blocks: [...K9("wood", 700, 64, 90), ...K9("wood", 850, 64, 90), ...K9("stone", 1000, 64, 90), ...K9("wood", 1150, 64, 90), ...K9("stone", 1300, 64, 90)],
        dogs: [DG("bulldog", 745), DG("small", 895), DG("bulldog", 1045), DG("small", 1195), DG("bulldog", 1345)]
    },
    {
        name: "Boss Row", ammo: [3, 2, 1, 3],
        blocks: [...K9("stone", 720, 80, 110), ...K9("wood", 960, 80, 100), ...K9("stone", 1200, 80, 110), ...K9("wood", 1440, 80, 100)],
        dogs: [DG("boss", 775), DG("bulldog", 1010), DG("boss", 1255), DG("bulldog", 1490), DG("small", 1490, 374)]
    },
    {
        name: "Fortress Row", ammo: AMMO_T5,
        blocks: [...K9("stone", 700, 96, 100), ...K9("stone", 900, 96, 100), ...K9("stone", 1100, 96, 100), ...K9("stone", 1300, 96, 100)],
        dogs: [DG("bulldog", 750), DG("bulldog", 950), DG("bulldog", 1150), DG("small", 1150, 358), DG("bulldog", 1350)]
    },
    {
        name: "Warden's Yard", ammo: AMMO_T5,
        blocks: [P("stone", 760, 112), P("stone", 980, 112), R("stone", 752, 342, 252), ...K9("wood", 1180, 96, 110), ...K9("stone", 1440, 64, 90)],
        dogs: [DG("bulldog", 820), DG("small", 920), DG("small", 870, 342), DG("bulldog", 1235), DG("boss", 1485)]
    },
    // 81-90 · Boss Yards
    {
        name: "Boss Gate", ammo: AMMO_T6,
        blocks: [P("stone", 800, 96), P("stone", 960, 96), R("stone", 792, 358, 186), ...K9("wood", 1200, 80, 110)],
        dogs: [DG("boss", 880), DG("small", 880, 358), DG("bulldog", 1255), DG("small", 1255, 374)]
    },
    {
        name: "Twin Bosses", ammo: AMMO_T6,
        blocks: [...K9("stone", 720, 80, 110), ...K9("stone", 1100, 80, 110), ...K9("wood", 1420, 64, 100)],
        dogs: [DG("boss", 775), DG("boss", 1155), DG("bulldog", 1470), DG("small", 1470, 390)]
    },
    {
        name: "Boss Spire", ammo: AMMO_T6,
        blocks: [...K9("stone", 760, 128, 120), ...K9("wood", 1120, 96, 100), ...K9("stone", 1400, 64, 90)],
        dogs: [DG("boss", 820), DG("small", 820, 326), DG("bulldog", 1170), DG("small", 1170, 358), DG("bulldog", 1445)]
    },
    {
        name: "Boss Fort", ammo: AMMO_T6,
        blocks: [P("stone", 740, 96), P("stone", 940, 96), R("stone", 732, 358, 224), ...K9("wood", 1150, 80, 110), ...K9("stone", 1450, 64, 90)],
        dogs: [DG("boss", 840), DG("small", 840, 358), DG("bulldog", 1205), DG("small", 1205, 374), DG("boss", 1495)]
    },
    {
        name: "Bulldog Boss", ammo: AMMO_T6,
        blocks: [...K9("wood", 700, 80, 100), ...K9("stone", 950, 80, 110), ...K9("wood", 1220, 80, 100), ...K9("wood", 1450, 64, 90)],
        dogs: [DG("bulldog", 750), DG("boss", 1005), DG("bulldog", 1270), DG("small", 1270, 374), DG("bulldog", 1495)]
    },
    {
        name: "The Citadel", ammo: AMMO_T6,
        blocks: [P("stone", 760, 112), P("stone", 980, 112), R("stone", 752, 342, 252), C("stone", 840, 342, 64), R("wood", 752, 262, 252), ...K9("wood", 1250, 96, 110)],
        dogs: [DG("bulldog", 870), DG("small", 870, 342), DG("small", 870, 262), DG("boss", 1305), DG("small", 1305, 358)]
    },
    {
        name: "Boss Alley", ammo: AMMO_T6,
        blocks: [P("stone", 740, 80), P("stone", 900, 80), R("wood", 732, 374, 186), ...K9("stone", 1120, 80, 110), ...K9("wood", 1400, 64, 100)],
        dogs: [DG("boss", 820), DG("bulldog", 1175), DG("boss", 1450), DG("small", 1450, 390), DG("small", 900, 374)]
    },
    {
        name: "Double Boss", ammo: AMMO_T6,
        blocks: [...K9("stone", 720, 96, 110), ...K9("wood", 1000, 80, 100), ...K9("stone", 1280, 96, 110)],
        dogs: [DG("boss", 775), DG("bulldog", 1050), DG("boss", 1335), DG("small", 1335, 358), DG("bulldog", 1500)]
    },
    {
        name: "Last Bunker", ammo: AMMO_T6,
        blocks: [P("stone", 760, 128), P("stone", 1000, 128), R("stone", 752, 326, 264), ...K9("wood", 1250, 80, 110)],
        dogs: [DG("boss", 880), DG("small", 880, 326), DG("bulldog", 1305), DG("small", 1305, 374), DG("boss", 1500)]
    },
    {
        name: "Warden's Keep", ammo: AMMO_T6,
        blocks: [...K9("stone", 700, 96, 100), ...K9("stone", 900, 96, 100), ...K9("stone", 1100, 96, 100), ...K9("wood", 1300, 96, 100)],
        dogs: [DG("boss", 750), DG("bulldog", 950), DG("boss", 1150), DG("bulldog", 1350), DG("small", 1350, 358)]
    },
    // 91-100 · Final Kennel
    {
        name: "The Wall", ammo: AMMO_T7,
        blocks: [P("stone", 760, 112, 28), P("stone", 880, 112, 28), P("stone", 1000, 112, 28), R("wood", 752, 342, 276), ...K9("wood", 1250, 80, 110), ...K9("stone", 1500, 64, 90)],
        dogs: [DG("bulldog", 820), DG("small", 940), DG("small", 880, 342), DG("bulldog", 1305), DG("boss", 1545)]
    },
    {
        name: "Broken Fort", ammo: AMMO_T7,
        blocks: [...K9("stone", 700, 96, 100), P("glass", 850, 96), ...K9("wood", 1000, 80, 100), ...K9("stone", 1250, 96, 110)],
        dogs: [DG("boss", 755), DG("bulldog", 900), DG("bulldog", 1050), DG("small", 1050, 374), DG("boss", 1305)]
    },
    {
        name: "Boss Compound", ammo: AMMO_T7,
        blocks: [...K9("stone", 680, 80, 100), ...K9("wood", 900, 80, 100), ...K9("stone", 1120, 80, 100), ...K9("wood", 1340, 80, 100)],
        dogs: [DG("boss", 735), DG("bulldog", 955), DG("boss", 1175), DG("bulldog", 1395), DG("small", 1395, 374)]
    },
    {
        name: "Steel Kennel", ammo: AMMO_T7,
        blocks: [P("stone", 760, 96), P("stone", 920, 96), R("stone", 752, 358, 186), ...K9("stone", 1150, 96, 110), ...K9("wood", 1420, 64, 100)],
        dogs: [DG("boss", 840), DG("small", 840, 358), DG("boss", 1205), DG("small", 1205, 358), DG("bulldog", 1470)]
    },
    {
        name: "The Deep Yard", ammo: AMMO_T7,
        blocks: [...K9("stone", 700, 112, 110), ...K9("stone", 950, 112, 110), ...K9("stone", 1200, 112, 110), ...K9("wood", 1450, 64, 90)],
        dogs: [DG("boss", 755), DG("boss", 1005), DG("boss", 1255), DG("small", 1255, 342), DG("bulldog", 1495)]
    },
    {
        name: "Triple Boss", ammo: AMMO_T7,
        blocks: [...K9("stone", 720, 96, 110), ...K9("wood", 980, 96, 100), ...K9("stone", 1240, 96, 110)],
        dogs: [DG("boss", 775), DG("boss", 1030), DG("boss", 1295), DG("small", 1295, 358), DG("bulldog", 1500)]
    },
    {
        name: "Endgame", ammo: AMMO_T7,
        blocks: [P("stone", 760, 128), P("stone", 960, 128), R("stone", 752, 326, 224), ...K9("wood", 1180, 96, 110), ...K9("stone", 1440, 96, 110)],
        dogs: [DG("boss", 860), DG("boss", 860, 326), DG("boss", 1235), DG("boss", 1495), DG("small", 1495, 358)]
    },
    {
        name: "Grand Kennel", ammo: AMMO_T7,
        blocks: [...K9("stone", 700, 80, 100), ...K9("wood", 880, 80, 100), ...K9("stone", 1060, 80, 100), ...K9("wood", 1240, 80, 100), ...K9("stone", 1420, 80, 100)],
        dogs: [DG("boss", 750), DG("bulldog", 930), DG("boss", 1110), DG("bulldog", 1290), DG("boss", 1470)]
    },
    {
        name: "Apocalypse", ammo: AMMO_T7,
        blocks: [...K9("stone", 680, 96, 100), ...K9("stone", 860, 96, 100), ...K9("stone", 1040, 96, 100), ...K9("stone", 1220, 96, 100), ...K9("stone", 1400, 96, 100)],
        dogs: [DG("boss", 730), DG("boss", 910), DG("boss", 1090), DG("boss", 1270), DG("boss", 1450)]
    },
    {
        name: "Final Crash", ammo: AMMO_T7,
        blocks: [...K9("stone", 720, 112, 120), ...K9("stone", 980, 112, 120), ...K9("stone", 1240, 112, 120), ...K9("wood", 1500, 80, 100)],
        dogs: [DG("boss", 780), DG("boss", 900), DG("boss", 1040), DG("boss", 1160), DG("boss", 1300), DG("bulldog", 1550)]
    }
];

const DOG_MIX: readonly DogKind[] = ["small", "bulldog", "small", "bulldog", "boss", "small"];

function dogKindAt(index: number): DogKind {
  return DOG_MIX[index] ?? "small";
}

/** Legacy endless generator for 101+, seeded by the level number. */
export function generateEndlessLevel(n: number): CatCrashLevel {
  const k = Math.max(1, n - CAMPAIGN_LEVELS);
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const rnd = rng32((n * 2654435761 + attempt * 97) >>> 0);
    const blocks: BlockSpec[] = [];
    const dogs: DogPlacement[] = [];
    const structures = 1 + Math.min(3, Math.floor(k / 20) + Math.floor(rnd() * 2));
    const dogCount = Math.min(7, 2 + Math.floor(k / 10) + Math.floor(rnd() * 2));
    const gap = 860 / structures;
    for (let s = 0; s < structures; s += 1) {
      const x = Math.round(620 + gap * s + 20 + rnd() * Math.max(16, gap - 150));
      const h = 64 + Math.floor(rnd() * 4) * 16 + Math.min(48, Math.floor(k / 4) * 4);
      const w = 92 + Math.floor(rnd() * 3) * 18;
      const mat: Material =
        k < 16 ? (rnd() < 0.5 ? "wood" : "glass") : rnd() < 0.55 ? "wood" : "stone";
      blocks.push(...K9(mat, x, h, w));
      const kindCap = Math.min(DOG_MIX.length, 2 + Math.floor(k / 10));
      dogs.push(DG(dogKindAt(Math.floor(rnd() * kindCap)), x + w / 2));
      if (dogs.length < dogCount && rnd() < 0.4) {
        dogs.push(DG(dogKindAt(Math.floor(rnd() * kindCap)), x + w / 2, GROUND - h - 16));
      }
    }
    while (dogs.length < dogCount) {
      const x = Math.round(680 + rnd() * 880);
      dogs.push(DG(rnd() < Math.max(0.25, 0.8 - k * 0.01) ? "small" : "bulldog", x));
    }
    const hp = dogs.reduce((total, dog) => total + DOG_KINDS[dog.kind].hp, 0);
    const shots = Math.max(5, Math.ceil(hp / 3) + 1 + Math.floor(k / 25));
    const ammo = [
      Math.ceil(shots * 0.4),
      Math.ceil(shots * 0.25),
      Math.max(1, Math.floor(shots * 0.1)),
      Math.max(1, Math.ceil(shots * 0.25)),
    ];
    const level: CatCrashLevel = { name: `Yard ${k}`, blocks, dogs, ammo, endless: true };
    if (levelFair(level)) return level;
  }
  /* Safe fallback when the seed never passes validation (legacy behaviour). */
  return {
    name: `Yard ${k}`,
    endless: true,
    ammo: [2, 2, 1, 2],
    blocks: [...K9("wood", 760, 80, 140), ...K9("stone", 1120, 64, 120)],
    dogs: [DG("small", 830), DG("bulldog", 1180), DG("small", 1300)],
  };
}

function toLevel(raw: RawLevel): CatCrashLevel {
  return {
    name: raw.name,
    ammo: [...raw.ammo],
    blocks: raw.blocks.map((block) => ({ ...block })),
    dogs: raw.dogs.map((dog) => ({ ...dog })),
  };
}

export const catCrashCampaign: LevelCampaign<CatCrashLevel> = {
  gameId: "cat-crash",
  levels: staticLevels("cat-crash", LEGACY_LEVELS.map(toLevel), {
    difficulty: (index) => Math.min(10, 1 + Math.floor((index - 1) / 10)),
  }),
  generate(index) {
    return {
      id: `cat-crash-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): CatCrashLevel {
  return getLevel(catCrashCampaign, index).data;
}
