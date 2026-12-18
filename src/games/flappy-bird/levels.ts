/*
 * Campaign data for flappy-bird. Levels 1-100 are an explicit handcrafted
 * table (tutorial -> speed -> narrow gaps -> expert -> final), 101+ is a
 * deterministic endless generator seeded from the level number.
 *
 * Each row is a complete difficulty recipe: pipes to clear, gap, scroll speed,
 * pipe spacing and the maximum gap-centre shift. Nothing is rolled at runtime.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  BIRD_R,
  BIRD_X,
  HITBOX,
  PIPE_W,
  SKY_H,
  STEP,
  type FlapLevelData,
  clamp,
  createMatch,
  createSeededRandom,
  flap,
  step,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

export const MIN_GAP = 128;
export const MAX_GAP = 200;
export const MIN_SPEED = 110;
export const MAX_SPEED = 260;
export const MIN_SPACING = 190;
export const MAX_SPACING = 300;

interface RawLevel {
  name: string;
  target: number;
  gap: number;
  speed: number;
  spacing: number;
  shift: number;
}

/*
 * 100 handcrafted levels. Every tenth row is a deliberate breather before the
 * next block; the final row is the hardest run in the campaign.
 */
const RAW_LEVELS: readonly RawLevel[] = [
  { name: "First Flap", target: 3, gap: 176, speed: 126, spacing: 250, shift: 40 },
  { name: "Second Wind", target: 3, gap: 176, speed: 127, spacing: 250, shift: 41 },
  { name: "Updraft", target: 3, gap: 175, speed: 128, spacing: 249, shift: 42 },
  { name: "Cloud Hop", target: 3, gap: 175, speed: 129, spacing: 249, shift: 43 },
  { name: "Short Fuse", target: 3, gap: 175, speed: 130, spacing: 248, shift: 43 },
  { name: "Steady Beak", target: 3, gap: 174, speed: 131, spacing: 248, shift: 44 },
  { name: "Twin Pipes", target: 4, gap: 174, speed: 132, spacing: 247, shift: 45 },
  { name: "Featherweight", target: 4, gap: 173, speed: 133, spacing: 247, shift: 46 },
  { name: "Breather", target: 3, gap: 179, speed: 126, spacing: 246, shift: 39 },
  { name: "Takeoff", target: 4, gap: 173, speed: 136, spacing: 246, shift: 48 },
  { name: "Rhythm I", target: 4, gap: 172, speed: 137, spacing: 245, shift: 49 },
  { name: "Rhythm II", target: 4, gap: 172, speed: 138, spacing: 245, shift: 49 },
  { name: "Offbeat", target: 5, gap: 172, speed: 139, spacing: 244, shift: 50 },
  { name: "Syncopation", target: 5, gap: 171, speed: 140, spacing: 244, shift: 51 },
  { name: "Tight Turn", target: 5, gap: 171, speed: 141, spacing: 244, shift: 52 },
  { name: "Glide", target: 5, gap: 171, speed: 142, spacing: 243, shift: 53 },
  { name: "Metronome", target: 5, gap: 170, speed: 143, spacing: 243, shift: 54 },
  { name: "Double Time", target: 5, gap: 170, speed: 144, spacing: 242, shift: 55 },
  { name: "Rest", target: 5, gap: 176, speed: 137, spacing: 242, shift: 47 },
  { name: "Crescendo", target: 6, gap: 169, speed: 146, spacing: 241, shift: 56 },
  { name: "Speed I", target: 6, gap: 169, speed: 147, spacing: 241, shift: 57 },
  { name: "Speed II", target: 6, gap: 168, speed: 148, spacing: 240, shift: 58 },
  { name: "Tailwind", target: 6, gap: 168, speed: 149, spacing: 240, shift: 59 },
  { name: "Headwind", target: 6, gap: 168, speed: 150, spacing: 239, shift: 60 },
  { name: "Rush", target: 7, gap: 167, speed: 151, spacing: 239, shift: 61 },
  { name: "Sprint", target: 7, gap: 167, speed: 153, spacing: 239, shift: 62 },
  { name: "Overdrive", target: 7, gap: 167, speed: 154, spacing: 238, shift: 62 },
  { name: "Blur", target: 7, gap: 166, speed: 155, spacing: 238, shift: 63 },
  { name: "Breather II", target: 6, gap: 172, speed: 148, spacing: 237, shift: 56 },
  { name: "Velocity", target: 7, gap: 166, speed: 157, spacing: 237, shift: 65 },
  { name: "Narrow I", target: 8, gap: 165, speed: 158, spacing: 236, shift: 66 },
  { name: "Narrow II", target: 8, gap: 165, speed: 159, spacing: 236, shift: 67 },
  { name: "Squeeze", target: 8, gap: 164, speed: 160, spacing: 235, shift: 68 },
  { name: "Needle", target: 8, gap: 164, speed: 161, spacing: 235, shift: 68 },
  { name: "Threading", target: 8, gap: 164, speed: 162, spacing: 234, shift: 69 },
  { name: "Margin", target: 9, gap: 163, speed: 163, spacing: 234, shift: 70 },
  { name: "Close Call", target: 9, gap: 163, speed: 164, spacing: 233, shift: 71 },
  { name: "Sliver", target: 9, gap: 163, speed: 165, spacing: 233, shift: 72 },
  { name: "Breather III", target: 8, gap: 168, speed: 158, spacing: 233, shift: 65 },
  { name: "Compression", target: 9, gap: 162, speed: 167, spacing: 232, shift: 74 },
  { name: "Mix I", target: 9, gap: 162, speed: 168, spacing: 232, shift: 74 },
  { name: "Mix II", target: 10, gap: 161, speed: 169, spacing: 231, shift: 75 },
  { name: "Crosswind", target: 10, gap: 161, speed: 171, spacing: 231, shift: 76 },
  { name: "Cross Step", target: 10, gap: 161, speed: 172, spacing: 230, shift: 77 },
  { name: "Zigzag", target: 10, gap: 160, speed: 173, spacing: 230, shift: 78 },
  { name: "Serpent", target: 10, gap: 160, speed: 174, spacing: 229, shift: 79 },
  { name: "Weave", target: 10, gap: 159, speed: 175, spacing: 229, shift: 80 },
  { name: "Lattice", target: 11, gap: 159, speed: 176, spacing: 228, shift: 80 },
  { name: "Breather IV", target: 10, gap: 165, speed: 169, spacing: 228, shift: 73 },
  { name: "Halfway", target: 11, gap: 158, speed: 178, spacing: 227, shift: 82 },
  { name: "Pressure I", target: 11, gap: 158, speed: 179, spacing: 227, shift: 83 },
  { name: "Pressure II", target: 11, gap: 158, speed: 180, spacing: 227, shift: 84 },
  { name: "Gauntlet", target: 11, gap: 157, speed: 181, spacing: 226, shift: 85 },
  { name: "Hammer", target: 12, gap: 157, speed: 182, spacing: 226, shift: 86 },
  { name: "Anvil", target: 12, gap: 157, speed: 183, spacing: 225, shift: 86 },
  { name: "Forge", target: 12, gap: 156, speed: 184, spacing: 225, shift: 87 },
  { name: "Tempering", target: 12, gap: 156, speed: 185, spacing: 224, shift: 88 },
  { name: "Quench", target: 12, gap: 155, speed: 186, spacing: 224, shift: 89 },
  { name: "Breather V", target: 11, gap: 161, speed: 179, spacing: 223, shift: 82 },
  { name: "Hardened", target: 13, gap: 155, speed: 189, spacing: 223, shift: 91 },
  { name: "Tight I", target: 13, gap: 154, speed: 190, spacing: 222, shift: 92 },
  { name: "Tight II", target: 13, gap: 154, speed: 191, spacing: 222, shift: 92 },
  { name: "Pinch", target: 13, gap: 154, speed: 192, spacing: 221, shift: 93 },
  { name: "Vise", target: 13, gap: 153, speed: 193, spacing: 221, shift: 94 },
  { name: "Clamp", target: 13, gap: 153, speed: 194, spacing: 221, shift: 95 },
  { name: "Grip", target: 14, gap: 153, speed: 195, spacing: 220, shift: 96 },
  { name: "Lockjaw", target: 14, gap: 152, speed: 196, spacing: 220, shift: 97 },
  { name: "Choke", target: 14, gap: 152, speed: 197, spacing: 219, shift: 98 },
  { name: "Breather VI", target: 13, gap: 158, speed: 190, spacing: 219, shift: 90 },
  { name: "Squeeze Play", target: 14, gap: 151, speed: 199, spacing: 218, shift: 99 },
  { name: "Expert I", target: 15, gap: 151, speed: 200, spacing: 218, shift: 100 },
  { name: "Expert II", target: 15, gap: 150, speed: 201, spacing: 217, shift: 101 },
  { name: "Edge", target: 15, gap: 150, speed: 202, spacing: 217, shift: 102 },
  { name: "Razor", target: 15, gap: 150, speed: 203, spacing: 216, shift: 103 },
  { name: "Blade", target: 15, gap: 149, speed: 204, spacing: 216, shift: 104 },
  { name: "Scalpel", target: 15, gap: 149, speed: 206, spacing: 216, shift: 105 },
  { name: "Precision", target: 16, gap: 149, speed: 207, spacing: 215, shift: 105 },
  { name: "Micro", target: 16, gap: 148, speed: 208, spacing: 215, shift: 106 },
  { name: "Breather VII", target: 15, gap: 154, speed: 201, spacing: 214, shift: 99 },
  { name: "Apex", target: 16, gap: 148, speed: 210, spacing: 214, shift: 108 },
  { name: "Master I", target: 15, gap: 152, speed: 202, spacing: 215, shift: 102 },
  { name: "Master II", target: 15, gap: 152, speed: 203, spacing: 215, shift: 103 },
  { name: "Vortex", target: 16, gap: 151, speed: 204, spacing: 214, shift: 104 },
  { name: "Cyclone", target: 16, gap: 151, speed: 205, spacing: 214, shift: 104 },
  { name: "Tempest", target: 16, gap: 151, speed: 206, spacing: 213, shift: 105 },
  { name: "Storm", target: 16, gap: 150, speed: 207, spacing: 213, shift: 106 },
  { name: "Eye", target: 16, gap: 150, speed: 208, spacing: 212, shift: 106 },
  { name: "Calm", target: 16, gap: 150, speed: 209, spacing: 212, shift: 107 },
  { name: "Breather VIII", target: 15, gap: 155, speed: 202, spacing: 212, shift: 100 },
  { name: "Hurricane", target: 17, gap: 149, speed: 210, spacing: 212, shift: 108 },
  { name: "Final I", target: 17, gap: 149, speed: 211, spacing: 211, shift: 109 },
  { name: "Final II", target: 17, gap: 148, speed: 212, spacing: 211, shift: 109 },
  { name: "Last Light", target: 17, gap: 148, speed: 213, spacing: 211, shift: 110 },
  { name: "Long Night", target: 17, gap: 148, speed: 213, spacing: 210, shift: 110 },
  { name: "Redline", target: 18, gap: 147, speed: 214, spacing: 210, shift: 111 },
  { name: "Overheat", target: 18, gap: 147, speed: 215, spacing: 210, shift: 111 },
  { name: "Meltdown", target: 18, gap: 146, speed: 215, spacing: 209, shift: 112 },
  { name: "Singularity", target: 18, gap: 146, speed: 216, spacing: 209, shift: 112 },
  { name: "Breather IX", target: 17, gap: 151, speed: 209, spacing: 209, shift: 105 },
  { name: "Flap Quest", target: 18, gap: 144, speed: 218, spacing: 208, shift: 114 },
];

function levelSeed(index: number): number {
  return ((index * 2654435761) ^ 0x9e3779b9) >>> 0;
}

function toLevel(raw: RawLevel, position: number): FlapLevelData {
  const index = position + 1;
  return {
    id: index,
    name: raw.name,
    target: raw.target,
    gap: raw.gap,
    speed: raw.speed,
    spacing: raw.spacing,
    shift: raw.shift,
    seed: levelSeed(index),
  };
}

/** Structural and fairness problems with one level (empty = valid). */
export function levelProblems(level: FlapLevelData): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.id) || level.id < 1) problems.push("Level id must be a positive integer.");
  if (typeof level.name !== "string" || !level.name.trim()) problems.push("Level name is empty.");
  for (const [key, value] of [
    ["target", level.target],
    ["gap", level.gap],
    ["speed", level.speed],
    ["spacing", level.spacing],
    ["shift", level.shift],
    ["seed", level.seed],
  ] as const) {
    if (!Number.isFinite(value)) problems.push(`Level ${key} must be a finite number.`);
  }
  if (!Number.isInteger(level.target) || level.target < 3 || level.target > 30) {
    problems.push("Target must be an integer between 3 and 30 pipes.");
  }
  if (level.gap < MIN_GAP || level.gap > MAX_GAP) {
    problems.push(`Gap must stay between ${MIN_GAP} and ${MAX_GAP} px.`);
  }
  if (level.speed < MIN_SPEED || level.speed > MAX_SPEED) {
    problems.push(`Speed must stay between ${MIN_SPEED} and ${MAX_SPEED} px/s.`);
  }
  if (level.spacing < MIN_SPACING || level.spacing > MAX_SPACING) {
    problems.push(`Spacing must stay between ${MIN_SPACING} and ${MAX_SPACING} px.`);
  }
  if (level.shift < 20 || level.shift > level.gap) {
    problems.push("Gap shift must be at least 20 px and never wider than the gap.");
  }
  if (level.spacing / level.speed < 0.7) {
    problems.push("Pipes arrive faster than the 0.7 s reaction floor.");
  }
  if (level.gap > SKY_H - 120) problems.push("Gap does not fit the playfield.");
  if (level.shift > level.gap * 0.92) {
    problems.push("Gap shift leaves no overlap between consecutive openings.");
  }
  return problems;
}

export function isLevelValid(level: FlapLevelData): boolean {
  return levelProblems(level).length === 0;
}

/**
 * Headless solvability probe: a simple bang-bang pilot aims at the next gap
 * centre. A level that even this pilot clears is comfortably fair; a level it
 * fails is retuned until it passes.
 */
export function autopilotClear(level: FlapLevelData): boolean {
  const st = createMatch({ levelIndex: level.id, level, mode: "campaign", seed: level.seed });
  flap(st);
  const maxSteps = Math.ceil((level.target * 8 + 30) / STEP);
  const radius = BIRD_R * HITBOX;

  for (let index = 0; index < maxSteps; index += 1) {
    if (st.phase === "clear") return true;
    if (st.phase === "over") return false;
    const next = st.pipes.find((pipe) => pipe.x + PIPE_W > BIRD_X - BIRD_R) ?? null;
    const aim = next ? next.gapY : SKY_H / 2;
    const targetY = aim - 6;
    const nearCeiling = st.bird.y < radius + 10;
    const nearFloor = st.bird.y > SKY_H - radius - 12;
    if (!nearCeiling && (nearFloor || (st.bird.y > targetY && st.bird.vy > -140))) flap(st);
    step(st, STEP);
  }
  return false;
}

/** Deterministic endless level for 101+ (seeded by level number). */
export function generateLevel(index: number): FlapLevelData {
  const n = Math.max(101, Math.floor(index));
  const t = n - 101;
  const seed = levelSeed(n);
  const random = createSeededRandom(seed);
  const wobble = Math.floor(random() * 5);
  return {
    id: n,
    name: `Endless ${t + 1}`,
    target: 6 + Math.min(12, Math.floor(t / 10)),
    gap: Math.max(146, 166 - Math.floor(t / 16)),
    speed: Math.min(195, 168 + Math.floor(t / 12)),
    spacing: Math.max(212, 236 - Math.floor(t / 14)),
    shift: Math.min(110, 68 + Math.floor(t / 12) + wobble),
    seed,
  };
}

export const flappyBirdCampaign: LevelCampaign<FlapLevelData> = {
  gameId: "flappy-bird",
  levels: staticLevels("flappy-bird", RAW_LEVELS.map(toLevel), {
    difficulty: (index) => Math.min(10, Math.ceil(index / 10)),
  }),
  generate(index) {
    return {
      id: `flappy-bird-${index}`,
      index,
      difficulty: 10,
      data: generateLevel(index),
    };
  },
};

export function levelConfig(index: number): FlapLevelData {
  return getLevel(flappyBirdCampaign, index).data;
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}

/** Safe clamp used by the session when a level picker sends an odd value. */
export function clampLevel(index: number): number {
  return clamp(Math.floor(Number(index) || 1), 1, 9999);
}
