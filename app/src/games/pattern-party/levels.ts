/*
 * Campaign data for pattern-party. Levels 1-100 are the handcrafted patterns
 * ported from Gaming/pattern-party.js; 101+ is the legacy endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  LABELS,
  type PatternKind,
  type PatternTile,
  cloneTile,
  generateEndlessLevel,
  tile,
} from "./logic";

export interface PatternPartyLevel extends PuzzleLevelData {
  /** Five tiles: indexes 0-3 are shown, index 4 is the answer. */
  seq: PatternTile[];
  /** Three answer choices. */
  options: PatternTile[];
  answerIdx: number;
  /** Seconds on the clock; 0 means untimed. */
  timer: number;
  kind: PatternKind;
  label: string;
}

/* Builds one level from explicit handcrafted data (legacy lvl()). */
function lvl(
  _id: number,
  seq: readonly PatternTile[],
  options: readonly PatternTile[],
  answerIdx: number,
  timer: number,
  kind: PatternKind,
): PatternPartyLevel {
  return {
    seq: seq.map(cloneTile),
    options: options.map(cloneTile),
    answerIdx,
    timer,
    kind,
    label: LABELS[kind],
    objective: { type: "solve" },
    ...(timer > 0 ? { limits: { timeSeconds: timer } } : {}),
  };
}

/*
 * 100 handcrafted predefined levels, ported verbatim from the legacy LEVELS
 * table (including its intro -> rhythm -> mixed -> mastery curve and timers).
 */
const LEGACY_LEVELS: readonly PatternPartyLevel[] = [
// 1-10: Alternating shapes (AB), single color, no timer
    lvl(1,  [tile("circle","blue"),tile("square","blue"),tile("circle","blue"),tile("square","blue"),tile("circle","blue")], [tile("circle","blue"),tile("triangle","blue"),tile("square","blue")], 0, 0, "ab"),
    lvl(2,  [tile("square","red"),tile("triangle","red"),tile("square","red"),tile("triangle","red"),tile("square","red")], [tile("diamond","red"),tile("square","red"),tile("triangle","red")], 1, 0, "ab"),
    lvl(3,  [tile("star","yellow"),tile("circle","yellow"),tile("star","yellow"),tile("circle","yellow"),tile("star","yellow")], [tile("star","yellow"),tile("circle","yellow"),tile("diamond","yellow")], 0, 0, "ab"),
    lvl(4,  [tile("diamond","green"),tile("star","green"),tile("diamond","green"),tile("star","green"),tile("diamond","green")], [tile("star","green"),tile("triangle","green"),tile("diamond","green")], 2, 0, "ab"),
    lvl(5,  [tile("triangle","purple"),tile("diamond","purple"),tile("triangle","purple"),tile("diamond","purple"),tile("triangle","purple")], [tile("triangle","purple"),tile("circle","purple"),tile("diamond","purple")], 0, 0, "ab"),
    // 6-10: Alternating colors (abColor), same shape, no timer
    lvl(6,  [tile("circle","red"),tile("circle","blue"),tile("circle","red"),tile("circle","blue"),tile("circle","red")], [tile("circle","yellow"),tile("circle","red"),tile("circle","blue")], 1, 0, "abColor"),
    lvl(7,  [tile("square","green"),tile("square","yellow"),tile("square","green"),tile("square","yellow"),tile("square","green")], [tile("square","green"),tile("square","purple"),tile("square","yellow")], 0, 0, "abColor"),
    lvl(8,  [tile("star","purple"),tile("star","red"),tile("star","purple"),tile("star","red"),tile("star","purple")], [tile("star","red"),tile("star","purple"),tile("star","blue")], 1, 0, "abColor"),
    lvl(9,  [tile("triangle","blue"),tile("triangle","green"),tile("triangle","blue"),tile("triangle","green"),tile("triangle","blue")], [tile("triangle","blue"),tile("triangle","green"),tile("triangle","yellow")], 0, 0, "abColor"),
    lvl(10, [tile("diamond","yellow"),tile("diamond","purple"),tile("diamond","yellow"),tile("diamond","purple"),tile("diamond","yellow")], [tile("diamond","red"),tile("diamond","yellow"),tile("diamond","purple")], 1, 0, "abColor"),

    // 11-20: Three-shape cycle (ABC), no timer
    lvl(11, [tile("circle","red"),tile("square","red"),tile("triangle","red"),tile("circle","red"),tile("square","red")], [tile("square","red"),tile("triangle","red"),tile("star","red")], 0, 0, "abc"),
    lvl(12, [tile("star","blue"),tile("diamond","blue"),tile("circle","blue"),tile("star","blue"),tile("diamond","blue")], [tile("circle","blue"),tile("diamond","blue"),tile("square","blue")], 1, 0, "abc"),
    lvl(13, [tile("triangle","green"),tile("circle","green"),tile("star","green"),tile("triangle","green"),tile("circle","green")], [tile("star","green"),tile("circle","green"),tile("diamond","green")], 1, 0, "abc"),
    lvl(14, [tile("square","yellow"),tile("diamond","yellow"),tile("triangle","yellow"),tile("square","yellow"),tile("diamond","yellow")], [tile("diamond","yellow"),tile("circle","yellow"),tile("triangle","yellow")], 0, 0, "abc"),
    lvl(15, [tile("diamond","purple"),tile("star","purple"),tile("square","purple"),tile("diamond","purple"),tile("star","purple")], [tile("square","purple"),tile("star","purple"),tile("circle","purple")], 1, 0, "abc"),
    lvl(16, [tile("circle","green"),tile("triangle","green"),tile("diamond","green"),tile("circle","green"),tile("triangle","green")], [tile("triangle","green"),tile("star","green"),tile("diamond","green")], 0, 0, "abc"),
    lvl(17, [tile("star","red"),tile("square","red"),tile("circle","red"),tile("star","red"),tile("square","red")], [tile("diamond","red"),tile("square","red"),tile("circle","red")], 1, 0, "abc"),
    lvl(18, [tile("triangle","blue"),tile("diamond","blue"),tile("star","blue"),tile("triangle","blue"),tile("diamond","blue")], [tile("star","blue"),tile("circle","blue"),tile("diamond","blue")], 2, 0, "abc"),
    lvl(19, [tile("square","purple"),tile("circle","purple"),tile("diamond","purple"),tile("square","purple"),tile("circle","purple")], [tile("diamond","purple"),tile("circle","purple"),tile("star","purple")], 1, 0, "abc"),
    lvl(20, [tile("diamond","yellow"),tile("triangle","yellow"),tile("circle","yellow"),tile("diamond","yellow"),tile("triangle","yellow")], [tile("triangle","yellow"),tile("square","yellow"),tile("circle","yellow")], 0, 0, "abc"),

    // 21-30: Rhythm patterns (AAB/AABB/ABB), no timer
    lvl(21, [tile("circle","red"),tile("circle","red"),tile("square","red"),tile("circle","red"),tile("circle","red")], [tile("circle","red"),tile("square","red"),tile("triangle","red")], 0, 0, "aab"),
    lvl(22, [tile("star","blue"),tile("star","blue"),tile("triangle","blue"),tile("star","blue"),tile("star","blue")], [tile("diamond","blue"),tile("star","blue"),tile("triangle","blue")], 1, 0, "aab"),
    lvl(23, [tile("diamond","green"),tile("diamond","green"),tile("circle","green"),tile("diamond","green"),tile("diamond","green")], [tile("diamond","green"),tile("star","green"),tile("circle","green")], 0, 0, "aab"),
    lvl(24, [tile("square","yellow"),tile("square","yellow"),tile("star","yellow"),tile("star","yellow"),tile("square","yellow")], [tile("square","yellow"),tile("triangle","yellow"),tile("star","yellow")], 0, 0, "aabb"),
    lvl(25, [tile("triangle","purple"),tile("triangle","purple"),tile("diamond","purple"),tile("diamond","purple"),tile("triangle","purple")], [tile("circle","purple"),tile("triangle","purple"),tile("diamond","purple")], 1, 0, "aabb"),
    lvl(26, [tile("circle","green"),tile("circle","green"),tile("star","green"),tile("star","green"),tile("circle","green")], [tile("star","green"),tile("circle","green"),tile("square","green")], 1, 0, "aabb"),
    lvl(27, [tile("star","red"),tile("diamond","red"),tile("diamond","red"),tile("star","red"),tile("diamond","red")], [tile("diamond","red"),tile("star","red"),tile("circle","red")], 0, 0, "abb"),
    lvl(28, [tile("circle","blue"),tile("triangle","blue"),tile("triangle","blue"),tile("circle","blue"),tile("triangle","blue")], [tile("square","blue"),tile("triangle","blue"),tile("circle","blue")], 1, 0, "abb"),
    lvl(29, [tile("square","yellow"),tile("circle","yellow"),tile("circle","yellow"),tile("square","yellow"),tile("circle","yellow")], [tile("circle","yellow"),tile("diamond","yellow"),tile("square","yellow")], 0, 0, "abb"),
    lvl(30, [tile("diamond","purple"),tile("star","purple"),tile("star","purple"),tile("diamond","purple"),tile("star","purple")], [tile("triangle","purple"),tile("star","purple"),tile("diamond","purple")], 1, 0, "abb"),

    // 31-40: Three-color cycle (abcColor), gentle timer introduced at 36
    lvl(31, [tile("circle","red"),tile("circle","blue"),tile("circle","green"),tile("circle","red"),tile("circle","blue")], [tile("circle","blue"),tile("circle","yellow"),tile("circle","green")], 0, 0, "abcColor"),
    lvl(32, [tile("square","yellow"),tile("square","purple"),tile("square","red"),tile("square","yellow"),tile("square","purple")], [tile("square","green"),tile("square","purple"),tile("square","red")], 1, 0, "abcColor"),
    lvl(33, [tile("star","green"),tile("star","blue"),tile("star","yellow"),tile("star","green"),tile("star","blue")], [tile("star","blue"),tile("star","red"),tile("star","yellow")], 0, 0, "abcColor"),
    lvl(34, [tile("triangle","purple"),tile("triangle","red"),tile("triangle","blue"),tile("triangle","purple"),tile("triangle","red")], [tile("triangle","green"),tile("triangle","red"),tile("triangle","blue")], 1, 0, "abcColor"),
    lvl(35, [tile("diamond","blue"),tile("diamond","yellow"),tile("diamond","purple"),tile("diamond","blue"),tile("diamond","yellow")], [tile("diamond","yellow"),tile("diamond","purple"),tile("diamond","red")], 0, 0, "abcColor"),
    lvl(36, [tile("circle","green"),tile("circle","red"),tile("circle","yellow"),tile("circle","green"),tile("circle","red")], [tile("circle","red"),tile("circle","blue"),tile("circle","yellow")], 0, 22, "abcColor"),
    lvl(37, [tile("star","red"),tile("star","purple"),tile("star","green"),tile("star","red"),tile("star","purple")], [tile("star","blue"),tile("star","purple"),tile("star","green")], 1, 22, "abcColor"),
    lvl(38, [tile("square","blue"),tile("square","green"),tile("square","red"),tile("square","blue"),tile("square","green")], [tile("square","green"),tile("square","yellow"),tile("square","red")], 0, 20, "abcColor"),
    lvl(39, [tile("triangle","yellow"),tile("triangle","blue"),tile("triangle","purple"),tile("triangle","yellow"),tile("triangle","blue")], [tile("triangle","red"),tile("triangle","blue"),tile("triangle","purple")], 1, 20, "abcColor"),
    lvl(40, [tile("diamond","red"),tile("diamond","green"),tile("diamond","blue"),tile("diamond","red"),tile("diamond","green")], [tile("diamond","green"),tile("diamond","yellow"),tile("diamond","blue")], 0, 20, "abcColor"),

    // 41-50: Shapes+colors together (abSync), timer
    lvl(41, [tile("circle","red"),tile("square","blue"),tile("circle","red"),tile("square","blue"),tile("circle","red")], [tile("circle","red"),tile("square","red"),tile("circle","blue")], 0, 20, "abSync"),
    lvl(42, [tile("star","green"),tile("triangle","yellow"),tile("star","green"),tile("triangle","yellow"),tile("star","green")], [tile("triangle","green"),tile("star","green"),tile("star","yellow")], 1, 20, "abSync"),
    lvl(43, [tile("diamond","purple"),tile("circle","red"),tile("diamond","purple"),tile("circle","red"),tile("diamond","purple")], [tile("diamond","purple"),tile("diamond","red"),tile("circle","purple")], 0, 18, "abSync"),
    lvl(44, [tile("triangle","blue"),tile("star","yellow"),tile("triangle","blue"),tile("star","yellow"),tile("triangle","blue")], [tile("triangle","yellow"),tile("star","blue"),tile("triangle","blue")], 2, 18, "abSync"),
    lvl(45, [tile("square","green"),tile("diamond","purple"),tile("square","green"),tile("diamond","purple"),tile("square","green")], [tile("square","green"),tile("diamond","green"),tile("square","purple")], 0, 18, "abSync"),
    lvl(46, [tile("circle","yellow"),tile("star","blue"),tile("circle","yellow"),tile("star","blue"),tile("circle","yellow")], [tile("circle","blue"),tile("circle","yellow"),tile("star","yellow")], 1, 17, "abSync"),
    lvl(47, [tile("diamond","red"),tile("triangle","green"),tile("diamond","red"),tile("triangle","green"),tile("diamond","red")], [tile("diamond","red"),tile("triangle","red"),tile("diamond","green")], 0, 17, "abSync"),
    lvl(48, [tile("star","purple"),tile("square","yellow"),tile("star","purple"),tile("square","yellow"),tile("star","purple")], [tile("star","yellow"),tile("square","purple"),tile("star","purple")], 2, 16, "abSync"),
    lvl(49, [tile("triangle","red"),tile("circle","green"),tile("triangle","red"),tile("circle","green"),tile("triangle","red")], [tile("triangle","red"),tile("circle","red"),tile("triangle","green")], 0, 16, "abSync"),
    lvl(50, [tile("square","blue"),tile("diamond","red"),tile("square","blue"),tile("diamond","red"),tile("square","blue")], [tile("square","red"),tile("diamond","blue"),tile("square","blue")], 2, 16, "abSync"),

    // 51-60: Bouncing/wave + four-shape cycle (abcd), timer
    lvl(51, [tile("circle","red"),tile("square","red"),tile("triangle","red"),tile("square","red"),tile("circle","red")], [tile("circle","red"),tile("triangle","red"),tile("star","red")], 0, 16, "wave"),
    lvl(52, [tile("star","blue"),tile("diamond","blue"),tile("circle","blue"),tile("diamond","blue"),tile("star","blue")], [tile("square","blue"),tile("star","blue"),tile("circle","blue")], 1, 16, "wave"),
    lvl(53, [tile("triangle","green"),tile("star","green"),tile("diamond","green"),tile("star","green"),tile("triangle","green")], [tile("triangle","green"),tile("circle","green"),tile("diamond","green")], 0, 15, "wave"),
    lvl(54, [tile("square","purple"),tile("circle","purple"),tile("star","purple"),tile("circle","purple"),tile("square","purple")], [tile("diamond","purple"),tile("square","purple"),tile("star","purple")], 1, 15, "wave"),
    lvl(55, [tile("diamond","yellow"),tile("triangle","yellow"),tile("square","yellow"),tile("triangle","yellow"),tile("diamond","yellow")], [tile("diamond","yellow"),tile("square","yellow"),tile("circle","yellow")], 0, 15, "wave"),
    lvl(56, [tile("circle","red"),tile("square","red"),tile("triangle","red"),tile("diamond","red"),tile("circle","red")], [tile("circle","red"),tile("star","red"),tile("diamond","red")], 0, 15, "abcd"),
    lvl(57, [tile("star","blue"),tile("circle","blue"),tile("diamond","blue"),tile("square","blue"),tile("star","blue")], [tile("triangle","blue"),tile("star","blue"),tile("square","blue")], 1, 14, "abcd"),
    lvl(58, [tile("triangle","green"),tile("diamond","green"),tile("star","green"),tile("circle","green"),tile("triangle","green")], [tile("triangle","green"),tile("square","green"),tile("circle","green")], 0, 14, "abcd"),
    lvl(59, [tile("square","purple"),tile("star","purple"),tile("circle","purple"),tile("triangle","purple"),tile("square","purple")], [tile("diamond","purple"),tile("square","purple"),tile("triangle","purple")], 1, 14, "abcd"),
    lvl(60, [tile("diamond","yellow"),tile("circle","yellow"),tile("square","yellow"),tile("star","yellow"),tile("diamond","yellow")], [tile("diamond","yellow"),tile("triangle","yellow"),tile("star","yellow")], 0, 14, "abcd"),

    // 61-70: Mixed 2 shapes x 3 colors (mix23), timer
    lvl(61, [tile("circle","red"),tile("square","blue"),tile("circle","green"),tile("square","red"),tile("circle","blue")], [tile("circle","blue"),tile("circle","red"),tile("square","blue")], 0, 14, "mix23"),
    lvl(62, [tile("star","yellow"),tile("triangle","purple"),tile("star","red"),tile("triangle","yellow"),tile("star","purple")], [tile("triangle","purple"),tile("star","purple"),tile("star","yellow")], 1, 14, "mix23"),
    lvl(63, [tile("diamond","green"),tile("circle","blue"),tile("diamond","yellow"),tile("circle","green"),tile("diamond","blue")], [tile("diamond","blue"),tile("circle","blue"),tile("diamond","green")], 0, 13, "mix23"),
    lvl(64, [tile("square","purple"),tile("star","red"),tile("square","green"),tile("star","purple"),tile("square","red")], [tile("square","purple"),tile("square","red"),tile("star","red")], 1, 13, "mix23"),
    lvl(65, [tile("triangle","blue"),tile("diamond","yellow"),tile("triangle","red"),tile("diamond","blue"),tile("triangle","yellow")], [tile("triangle","yellow"),tile("diamond","yellow"),tile("triangle","blue")], 0, 13, "mix23"),
    lvl(66, [tile("circle","green"),tile("star","purple"),tile("circle","yellow"),tile("star","green"),tile("circle","purple")], [tile("star","purple"),tile("circle","purple"),tile("circle","green")], 1, 13, "mix23"),
    lvl(67, [tile("diamond","red"),tile("square","blue"),tile("diamond","green"),tile("square","red"),tile("diamond","blue")], [tile("diamond","blue"),tile("diamond","red"),tile("square","blue")], 0, 12, "mix23"),
    lvl(68, [tile("star","yellow"),tile("circle","red"),tile("star","purple"),tile("circle","yellow"),tile("star","red")], [tile("circle","red"),tile("star","red"),tile("star","yellow")], 1, 12, "mix23"),
    lvl(69, [tile("triangle","green"),tile("diamond","purple"),tile("triangle","blue"),tile("diamond","green"),tile("triangle","purple")], [tile("triangle","purple"),tile("triangle","green"),tile("diamond","purple")], 0, 12, "mix23"),
    lvl(70, [tile("square","red"),tile("triangle","yellow"),tile("square","blue"),tile("triangle","red"),tile("square","yellow")], [tile("square","red"),tile("square","yellow"),tile("triangle","yellow")], 1, 12, "mix23"),

    // 71-80: Mixed 3 shapes x 2 colors (mix32), timer
    lvl(71, [tile("circle","red"),tile("square","blue"),tile("triangle","red"),tile("circle","blue"),tile("square","red")], [tile("square","red"),tile("square","blue"),tile("circle","red")], 0, 12, "mix32"),
    lvl(72, [tile("star","green"),tile("diamond","yellow"),tile("circle","green"),tile("star","yellow"),tile("diamond","green")], [tile("diamond","yellow"),tile("diamond","green"),tile("star","green")], 1, 12, "mix32"),
    lvl(73, [tile("triangle","purple"),tile("circle","red"),tile("star","purple"),tile("triangle","red"),tile("circle","purple")], [tile("circle","purple"),tile("circle","red"),tile("triangle","purple")], 0, 11, "mix32"),
    lvl(74, [tile("square","blue"),tile("diamond","green"),tile("triangle","blue"),tile("square","green"),tile("diamond","blue")], [tile("diamond","green"),tile("diamond","blue"),tile("square","blue")], 1, 11, "mix32"),
    lvl(75, [tile("circle","yellow"),tile("star","purple"),tile("square","yellow"),tile("circle","purple"),tile("star","yellow")], [tile("star","yellow"),tile("star","purple"),tile("circle","yellow")], 0, 11, "mix32"),
    lvl(76, [tile("diamond","red"),tile("triangle","blue"),tile("star","red"),tile("diamond","blue"),tile("triangle","red")], [tile("triangle","blue"),tile("triangle","red"),tile("diamond","red")], 1, 11, "mix32"),
    lvl(77, [tile("square","green"),tile("circle","yellow"),tile("diamond","green"),tile("square","yellow"),tile("circle","green")], [tile("circle","green"),tile("circle","yellow"),tile("square","green")], 0, 10, "mix32"),
    lvl(78, [tile("star","blue"),tile("triangle","red"),tile("circle","blue"),tile("star","red"),tile("triangle","blue")], [tile("triangle","red"),tile("triangle","blue"),tile("star","blue")], 1, 10, "mix32"),
    lvl(79, [tile("diamond","purple"),tile("square","green"),tile("star","purple"),tile("diamond","green"),tile("square","purple")], [tile("square","purple"),tile("square","green"),tile("diamond","purple")], 0, 10, "mix32"),
    lvl(80, [tile("circle","red"),tile("triangle","yellow"),tile("diamond","red"),tile("circle","yellow"),tile("triangle","red")], [tile("triangle","yellow"),tile("triangle","red"),tile("circle","red")], 1, 10, "mix32"),

    // 81-90: Mastery mix - harder combos, tighter timer
    lvl(81, [tile("star","blue"),tile("diamond","red"),tile("star","blue"),tile("diamond","red"),tile("star","blue")], [tile("star","blue"),tile("star","red"),tile("diamond","blue")], 0, 10, "abSync"),
    lvl(82, [tile("circle","green"),tile("square","green"),tile("triangle","green"),tile("circle","green"),tile("square","green")], [tile("triangle","green"),tile("square","green"),tile("diamond","green")], 1, 10, "abc"),
    lvl(83, [tile("triangle","yellow"),tile("circle","yellow"),tile("diamond","yellow"),tile("circle","yellow"),tile("triangle","yellow")], [tile("triangle","yellow"),tile("star","yellow"),tile("diamond","yellow")], 0, 9, "wave"),
    lvl(84, [tile("square","purple"),tile("star","purple"),tile("diamond","purple"),tile("circle","purple"),tile("square","purple")], [tile("square","purple"),tile("triangle","purple"),tile("circle","purple")], 0, 9, "abcd"),
    lvl(85, [tile("diamond","red"),tile("circle","blue"),tile("diamond","green"),tile("circle","red"),tile("diamond","blue")], [tile("diamond","blue"),tile("circle","blue"),tile("diamond","red")], 0, 9, "mix23"),
    lvl(86, [tile("star","yellow"),tile("triangle","purple"),tile("square","yellow"),tile("star","purple"),tile("triangle","yellow")], [tile("triangle","yellow"),tile("triangle","purple"),tile("star","yellow")], 0, 9, "mix32"),
    lvl(87, [tile("circle","red"),tile("circle","green"),tile("circle","blue"),tile("circle","red"),tile("circle","green")], [tile("circle","green"),tile("circle","yellow"),tile("circle","blue")], 0, 9, "abcColor"),
    lvl(88, [tile("square","blue"),tile("triangle","blue"),tile("triangle","blue"),tile("square","blue"),tile("triangle","blue")], [tile("star","blue"),tile("triangle","blue"),tile("square","blue")], 1, 8, "abb"),
    lvl(89, [tile("diamond","green"),tile("star","yellow"),tile("diamond","green"),tile("star","yellow"),tile("diamond","green")], [tile("diamond","green"),tile("diamond","yellow"),tile("star","green")], 0, 8, "abSync"),
    lvl(90, [tile("circle","purple"),tile("square","red"),tile("circle","green"),tile("square","purple"),tile("circle","red")], [tile("circle","red"),tile("square","red"),tile("circle","purple")], 0, 8, "mix23"),

    // 91-100: Final stretch - all types, tight but fair timers
    lvl(91, [tile("star","red"),tile("circle","blue"),tile("diamond","red"),tile("star","blue"),tile("circle","red")], [tile("circle","red"),tile("circle","blue"),tile("star","red")], 0, 8, "mix32"),
    lvl(92, [tile("triangle","green"),tile("square","green"),tile("star","green"),tile("triangle","green"),tile("square","green")], [tile("star","green"),tile("circle","green"),tile("square","green")], 2, 8, "abc"),
    lvl(93, [tile("diamond","yellow"),tile("circle","yellow"),tile("star","yellow"),tile("circle","yellow"),tile("diamond","yellow")], [tile("diamond","yellow"),tile("triangle","yellow"),tile("star","yellow")], 0, 8, "wave"),
    lvl(94, [tile("square","blue"),tile("triangle","red"),tile("square","blue"),tile("triangle","red"),tile("square","blue")], [tile("square","blue"),tile("triangle","blue"),tile("square","red")], 0, 7, "abSync"),
    lvl(95, [tile("circle","purple"),tile("diamond","purple"),tile("star","purple"),tile("square","purple"),tile("circle","purple")], [tile("circle","purple"),tile("triangle","purple"),tile("square","purple")], 0, 7, "abcd"),
    lvl(96, [tile("star","green"),tile("circle","yellow"),tile("star","red"),tile("circle","green"),tile("star","yellow")], [tile("circle","yellow"),tile("star","yellow"),tile("star","green")], 1, 7, "mix23"),
    lvl(97, [tile("triangle","blue"),tile("diamond","purple"),tile("circle","blue"),tile("triangle","purple"),tile("diamond","blue")], [tile("diamond","blue"),tile("diamond","purple"),tile("triangle","blue")], 0, 7, "mix32"),
    lvl(98, [tile("square","red"),tile("square","yellow"),tile("square","green"),tile("square","red"),tile("square","yellow")], [tile("square","yellow"),tile("square","blue"),tile("square","green")], 0, 7, "abcColor"),
    lvl(99, [tile("diamond","purple"),tile("star","green"),tile("circle","purple"),tile("star","green"),tile("diamond","purple")], [tile("diamond","purple"),tile("circle","green"),tile("diamond","green")], 0, 7, "abSync"),
    lvl(100,[tile("circle","red"),tile("square","blue"),tile("triangle","green"),tile("diamond","yellow"),tile("circle","red")], [tile("circle","red"),tile("star","red"),tile("diamond","red")], 0, 7, "abcd"),
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const patternPartyCampaign: LevelCampaign<PatternPartyLevel> = {
  gameId: "pattern-party",
  levels: staticLevels("pattern-party", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    const pattern = generateEndlessLevel(index);
    return {
      id: `pattern-party-${index}`,
      index,
      difficulty: 10,
      data: {
        ...pattern,
        objective: { type: "solve" },
        ...(pattern.timer > 0 ? { limits: { timeSeconds: pattern.timer } } : {}),
      },
    };
  },
};

export function levelConfig(index: number): PatternPartyLevel {
  return getLevel(patternPartyCampaign, index).data;
}

export { CAMPAIGN_LEVELS };
