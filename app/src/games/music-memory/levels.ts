/*
 * Campaign data for music-memory. Levels 1-100 are the handcrafted tunes from
 * Gaming/music-memory.js (kept verbatim, in order); 101+ is the legacy seeded
 * endless generator in logic.ts.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  type MusicMemoryLevel,
  generateLevel,
  normalizeLevelDef,
} from "./logic";

/* One handcrafted level: pads, tempo, light window, clear target and name. */
function lvl(
  index: number,
  sequence: readonly number[],
  bpm: number,
  windowMs: number,
  targetScore: number,
  name: string,
): MusicMemoryLevel {
  return normalizeLevelDef({ sequence: [...sequence], bpm, windowMs, targetScore, name }, index);
}

const LEGACY_LEVELS: readonly MusicMemoryLevel[] = [
  lvl(1, [0, 1, 2], 72, 620, 3, "First Steps"),
  lvl(2, [2, 1, 0], 72, 620, 3, "Step Down"),
  lvl(3, [0, 2, 1], 76, 600, 3, "Little Hop"),
  lvl(4, [1, 3, 2], 76, 600, 3, "High Step"),
  lvl(5, [0, 0, 1, 2], 80, 580, 4, "Double Tap"),
  lvl(6, [3, 2, 1, 0], 80, 580, 4, "Fall Down"),
  lvl(7, [0, 1, 2, 3], 84, 560, 4, "Climb Up"),
  lvl(8, [2, 0, 2, 1], 84, 560, 4, "Ping Pong"),
  lvl(9, [1, 2, 3, 2], 88, 540, 4, "Hill Top"),
  lvl(10, [0, 3, 1, 2], 88, 540, 4, "Zig Zag"),
  lvl(11, [0, 1, 0, 2, 1], 90, 530, 5, "Echo"),
  lvl(12, [3, 2, 3, 1, 2], 90, 530, 5, "Echo High"),
  lvl(13, [0, 2, 1, 3, 2], 92, 520, 5, "Wave"),
  lvl(14, [1, 0, 1, 2, 3], 92, 520, 5, "Lift Off"),
  lvl(15, [2, 3, 2, 1, 0], 94, 510, 5, "Soft Land"),
  lvl(16, [0, 1, 2, 1, 0], 94, 510, 5, "Arch"),
  lvl(17, [3, 1, 3, 1, 2], 96, 500, 5, "Alternating"),
  lvl(18, [0, 2, 0, 3, 1], 96, 500, 5, "Skip Beat"),
  lvl(19, [1, 2, 1, 3, 0], 98, 490, 5, "Wander"),
  lvl(20, [2, 0, 3, 1, 2], 98, 490, 5, "Crossroads"),
  lvl(21, [0, 1, 2, 3, 2, 1], 100, 480, 6, "Mountain"),
  lvl(22, [3, 2, 1, 0, 1, 2], 100, 480, 6, "Valley"),
  lvl(23, [0, 0, 2, 2, 1, 3], 102, 470, 6, "Double Step"),
  lvl(24, [1, 3, 1, 3, 0, 2], 102, 470, 6, "Fence"),
  lvl(25, [0, 2, 1, 3, 2, 0], 104, 460, 6, "Loop"),
  lvl(26, [2, 1, 3, 0, 2, 1], 104, 460, 6, "Twist"),
  lvl(27, [0, 1, 3, 2, 0, 3], 106, 450, 6, "Spark"),
  lvl(28, [3, 0, 2, 1, 3, 0], 106, 450, 6, "Mirror"),
  lvl(29, [1, 2, 0, 3, 1, 2], 108, 440, 6, "Cascade"),
  lvl(30, [2, 3, 1, 0, 2, 3], 108, 440, 6, "Ripple"),
  lvl(31, [0, 1, 2, 0, 1, 2], 110, 430, 6, "Repeat Climb"),
  lvl(32, [3, 2, 1, 3, 2, 1], 110, 430, 6, "Repeat Fall"),
  lvl(33, [0, 2, 3, 1, 0, 2], 112, 425, 6, "Arpeggio"),
  lvl(34, [1, 3, 2, 0, 1, 3], 112, 425, 6, "Broken Chord"),
  lvl(35, [0, 3, 0, 3, 1, 2], 114, 420, 6, "Siren"),
  lvl(36, [2, 1, 2, 1, 3, 0], 114, 420, 6, "Wobble"),
  lvl(37, [0, 1, 0, 2, 0, 3], 116, 415, 6, "Fan Out"),
  lvl(38, [3, 2, 3, 1, 3, 0], 116, 415, 6, "Fan In"),
  lvl(39, [1, 0, 2, 1, 3, 2], 118, 410, 6, "Stairs Up"),
  lvl(40, [2, 3, 1, 2, 0, 1], 118, 410, 6, "Stairs Down"),
  lvl(41, [0, 1, 2, 3, 2, 1, 0], 120, 400, 7, "Full Arch"),
  lvl(42, [3, 2, 1, 0, 1, 2, 3], 120, 400, 7, "Full Valley"),
  lvl(43, [0, 2, 1, 3, 0, 2, 1], 122, 395, 7, "Weave"),
  lvl(44, [1, 3, 2, 0, 1, 3, 2], 122, 395, 7, "Weave Back"),
  lvl(45, [0, 0, 1, 2, 3, 3, 2], 124, 390, 7, "Gather"),
  lvl(46, [2, 3, 3, 1, 0, 0, 1], 124, 390, 7, "Scatter"),
  lvl(47, [0, 3, 1, 2, 0, 3, 1], 126, 385, 7, "Jumper"),
  lvl(48, [1, 2, 0, 3, 1, 2, 0], 126, 385, 7, "Carousel"),
  lvl(49, [2, 0, 2, 3, 1, 0, 1], 128, 380, 7, "Syncopate"),
  lvl(50, [3, 1, 0, 2, 3, 1, 2], 128, 380, 7, "Midpoint"),
  lvl(51, [0, 1, 2, 3, 0, 1, 2, 3], 130, 370, 8, "Double Scale"),
  lvl(52, [3, 2, 1, 0, 3, 2, 1, 0], 130, 370, 8, "Double Fall"),
  lvl(53, [0, 2, 1, 3, 2, 0, 3, 1], 132, 365, 8, "Figure Eight"),
  lvl(54, [1, 0, 3, 2, 1, 0, 3, 2], 132, 365, 8, "Serpentine"),
  lvl(55, [0, 3, 0, 2, 1, 3, 1, 2], 134, 360, 8, "Lightning"),
  lvl(56, [2, 1, 3, 1, 0, 2, 0, 3], 134, 360, 8, "Thunder"),
  lvl(57, [0, 1, 1, 2, 2, 3, 3, 0], 136, 355, 8, "Stepping Stones"),
  lvl(58, [3, 3, 2, 2, 1, 1, 0, 3], 136, 355, 8, "Stone Fall"),
  lvl(59, [1, 2, 3, 1, 2, 3, 0, 2], 138, 350, 8, "Rolling"),
  lvl(60, [2, 0, 1, 2, 0, 1, 3, 1], 138, 350, 8, "Tumbling"),
  lvl(61, [0, 2, 3, 1, 0, 3, 2, 1], 140, 345, 8, "Jazz Hop"),
  lvl(62, [1, 3, 0, 2, 1, 0, 3, 2], 140, 345, 8, "Swing"),
  lvl(63, [0, 1, 3, 0, 2, 3, 1, 2], 142, 340, 8, "Off Beat"),
  lvl(64, [2, 3, 0, 2, 1, 0, 3, 1], 142, 340, 8, "Back Beat"),
  lvl(65, [0, 3, 2, 1, 0, 3, 2, 0], 144, 335, 8, "Palindrome-ish"),
  lvl(66, [1, 0, 1, 2, 3, 2, 3, 0], 144, 335, 8, "Zigzag Climb"),
  lvl(67, [3, 1, 2, 0, 3, 1, 2, 0], 146, 330, 8, "Crossfire"),
  lvl(68, [0, 2, 0, 1, 3, 1, 3, 2], 146, 330, 8, "Twin Peaks"),
  lvl(69, [2, 1, 0, 3, 2, 1, 0, 3], 148, 325, 8, "Descending Echo"),
  lvl(70, [3, 0, 1, 2, 3, 0, 1, 2], 148, 325, 8, "Ascending Echo"),
  lvl(71, [0, 1, 2, 3, 2, 1, 0, 1, 2], 150, 320, 9, "Long Arch"),
  lvl(72, [3, 2, 1, 0, 1, 2, 3, 2, 1], 150, 320, 9, "Long Valley"),
  lvl(73, [0, 2, 1, 3, 0, 2, 1, 3, 2], 152, 315, 9, "Long Weave"),
  lvl(74, [1, 3, 0, 2, 1, 3, 0, 2, 1], 152, 315, 9, "Braided"),
  lvl(75, [0, 1, 0, 2, 3, 2, 1, 3, 0], 154, 310, 9, "Pyramid"),
  lvl(76, [3, 2, 3, 1, 0, 1, 2, 0, 3], 154, 310, 9, "Inverted Pyramid"),
  lvl(77, [0, 3, 1, 2, 0, 3, 1, 2, 3], 156, 305, 9, "Spiral Up"),
  lvl(78, [3, 0, 2, 1, 3, 0, 2, 1, 0], 156, 305, 9, "Spiral Down"),
  lvl(79, [1, 2, 0, 3, 1, 2, 0, 3, 1], 158, 300, 9, "Engine"),
  lvl(80, [2, 1, 3, 0, 2, 1, 3, 0, 2], 158, 300, 9, "Clockwork"),
  lvl(81, [0, 1, 2, 3, 0, 1, 2, 3, 0, 1], 160, 295, 10, "Triple Climb"),
  lvl(82, [3, 2, 1, 0, 3, 2, 1, 0, 3, 2], 160, 295, 10, "Triple Fall"),
  lvl(83, [0, 2, 3, 1, 0, 2, 3, 1, 2, 0], 162, 290, 10, "Gallop"),
  lvl(84, [1, 3, 2, 0, 1, 3, 2, 0, 3, 1], 162, 290, 10, "Canter"),
  lvl(85, [0, 3, 0, 3, 1, 2, 1, 2, 0, 3], 164, 285, 10, "Alarm"),
  lvl(86, [2, 0, 2, 1, 3, 1, 3, 0, 2, 1], 164, 285, 10, "Counterpoint"),
  lvl(87, [0, 1, 3, 2, 0, 1, 3, 2, 1, 0], 166, 280, 10, "Mirrored Run"),
  lvl(88, [3, 2, 0, 1, 3, 2, 0, 1, 2, 3], 166, 280, 10, "Mirrored Rise"),
  lvl(89, [1, 0, 2, 3, 1, 0, 2, 3, 0, 1], 168, 275, 10, "Relentless"),
  lvl(90, [2, 3, 1, 0, 2, 3, 1, 0, 3, 2], 168, 275, 10, "Unbroken"),
  lvl(91, [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2], 170, 270, 11, "Grand Arch"),
  lvl(92, [3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1], 170, 270, 11, "Grand Valley"),
  lvl(93, [0, 2, 1, 3, 0, 2, 1, 3, 0, 2, 1], 172, 265, 11, "Master Weave"),
  lvl(94, [1, 3, 0, 2, 1, 3, 0, 2, 1, 3, 0], 172, 265, 11, "Master Braid"),
  lvl(95, [0, 1, 0, 3, 2, 3, 1, 2, 0, 1, 3], 174, 260, 11, "Virtuoso"),
  lvl(96, [2, 3, 1, 0, 2, 3, 1, 0, 3, 2, 0], 174, 260, 11, "Showstopper"),
  lvl(97, [0, 2, 3, 1, 0, 3, 2, 1, 2, 0, 3], 176, 255, 11, "Finale Prep"),
  lvl(98, [1, 0, 3, 2, 1, 0, 2, 3, 1, 2, 0], 176, 255, 11, "Encore"),
  lvl(99, [0, 1, 2, 0, 3, 2, 1, 3, 0, 2, 3, 1], 178, 250, 12, "Maestro"),
  lvl(100, [0, 1, 2, 3, 1, 0, 3, 2, 0, 2, 1, 3], 180, 245, 12, "Perfect Pitch"),
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const musicMemoryCampaign: LevelCampaign<MusicMemoryLevel> = {
  gameId: "music-memory",
  levels: staticLevels("music-memory", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `music-memory-${index}`,
      index,
      difficulty: 10,
      data: generateLevel(index),
    };
  },
};

export function levelConfig(index: number): MusicMemoryLevel {
  return getLevel(musicMemoryCampaign, index).data;
}

export { CAMPAIGN_LEVELS };
export type { MusicMemoryLevel };
