/*
 * Campaign data for beat-maker. Levels 1-100 are the handcrafted patterns
 * ported from Gaming/beat-maker.js; 101+ uses the legacy deterministic
 * generator so the endless campaign keeps rising in density and tempo.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  type BeatCell,
  ROWS,
  STEPS,
  cellKey,
  clamp,
  mulberry32,
  sanitizeSeq,
} from "./logic";

export { CAMPAIGN_LEVELS };

export interface BeatMakerLevel extends PuzzleLevelData {
  name: string;
  bpm: number;
  /** Legacy timing window in ms; used to cap hit flashes. */
  windowMs: number;
  targetScore: number;
  /** The pattern the player has to recreate. */
  seq: BeatCell[];
  generated?: boolean;
}

export type Pair = readonly [number, number];

function makeLevel(
  name: string,
  bpm: number,
  windowMs: number,
  targetScore: number,
  seq: readonly BeatCell[],
): BeatMakerLevel {
  return {
    name,
    bpm,
    windowMs,
    targetScore,
    seq: sanitizeSeq(seq),
    objective: { type: "target-score", target: targetScore },
  };
}

/** Ported verbatim from the legacy handcrafted level table. */
export function buildHandcraftedLevels(): BeatMakerLevel[] {
  const levels: BeatMakerLevel[] = [];
  const push = (name: string, bpm: number, windowMs: number, targetScore: number, seq: BeatCell[]): void => {
    levels.push(makeLevel(name, bpm, windowMs, targetScore, seq));
  };
  const k = (s: number): Pair => [0, s];
  const sn = (s: number): Pair => [1, s];
  const cp = (s: number): Pair => [2, s];
  const hh = (s: number): Pair => [3, s];
  const oh = (s: number): Pair => [4, s];
  const tm = (s: number): Pair => [5, s];
  const rm = (s: number): Pair => [6, s];
  const cb = (s: number): Pair => [7, s];
  const every = (r: number, step: number, start = 0): Pair[] => {
    const out: Pair[] = [];
    for (let s = start; s < STEPS; s += step) out.push([r, s]);
    return out;
  };
  const pat = (...parts: Pair[][]): BeatCell[] => parts.flat().map(([r, s]) => ({ r, s }));

  // 1-10: core groove basics (kick/snare/hat)
  push("First Pulse", 84, 140, 60, pat([k(0), k(8), sn(4), sn(12)]));
  push("Four on Floor", 88, 135, 62, pat(every(0, 4), [sn(4), sn(12)]));
  push("Backbeat", 90, 130, 64, pat(every(0, 4), [sn(4), sn(12), hh(0), hh(8)]));
  push("Hat Steps", 92, 130, 66, pat(every(0, 4), [sn(4), sn(12)], every(3, 4)));
  push("Offbeat Kick", 94, 125, 68, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 4)));
  push("Clap Intro", 96, 125, 70, pat(every(0, 4), [sn(4), sn(12), cp(4), cp(12)], every(3, 4)));
  push("Steady Eight", 98, 120, 72, pat(every(0, 4), [sn(4), sn(12)], every(3, 2)));
  push("Syncopation 1", 100, 120, 74, pat([k(0), k(3), k(8), k(11), sn(4), sn(12)], every(3, 2)));
  push("Tom Accent", 102, 118, 75, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [tm(14)]));
  push("Groove Check", 104, 115, 76, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(12)], every(3, 2), [tm(15)]));

  // 11-20: hats, open hats, rim
  push("Open Hat Lift", 106, 115, 77, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [oh(6), oh(14)]));
  push("Rim Click", 108, 112, 78, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [rm(2), rm(10)]));
  push("Disco Push", 110, 112, 79, pat(every(0, 2), [sn(4), sn(12)], every(3, 2), [oh(14)]));
  push("Clap Layer", 110, 110, 80, pat(every(0, 4), [sn(4), sn(12), cp(4), cp(12)], every(3, 2), [rm(15)]));
  push("Tom Roll Lite", 112, 110, 80, pat([k(0), k(8), k(10), sn(4), sn(12)], every(3, 2), [tm(13), tm(14), tm(15)]));
  push("Cowbell Tap", 112, 108, 81, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [cb(0), cb(8)]));
  push("Funk Skip", 114, 108, 81, pat([k(0), k(3), k(7), k(8), k(11), sn(4), sn(12)], every(3, 2), [oh(6)]));
  push("Rim Groove", 114, 106, 82, pat([k(0), k(8), k(10), sn(4), sn(12)], every(3, 2), [rm(1), rm(9), oh(14)]));
  push("Hat Gallop", 116, 106, 82, pat(every(0, 4), [sn(4), sn(12)], [hh(0), hh(2), hh(3), hh(4), hh(6), hh(7), hh(8), hh(10), hh(11), hh(12), hh(14), hh(15)]));
  push("Pocket Beat", 116, 105, 83, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(12)], [hh(0), hh(2), hh(4), hh(6), hh(8), hh(10), hh(12), hh(14)], [rm(3), oh(14)]));

  // 21-30: denser grooves
  push("Drive", 118, 105, 83, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [k(10), cp(12)]));
  push("Syncopation 2", 118, 104, 84, pat([k(0), k(2), k(8), k(10), sn(4), sn(12)], every(3, 2), [oh(6), oh(14)]));
  push("Percussion Pop", 120, 104, 84, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [rm(2), rm(10), cb(15)]));
  push("Tom Bridge", 120, 102, 85, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [tm(13), tm(14), tm(15), cb(0)]));
  push("Breakbeat Lite", 122, 102, 85, pat([k(0), k(7), k(8), k(10), sn(4), sn(12)], every(3, 2), [oh(6), rm(9)]));
  push("Club Clap", 122, 100, 86, pat(every(0, 4), [sn(4), sn(12), cp(4), cp(12)], every(3, 2), [cb(2), cb(10)]));
  push("Offgrid Feel", 124, 100, 86, pat([k(0), k(3), k(6), k(8), k(11), k(14), sn(4), sn(12)], every(3, 2), [oh(14)]));
  push("Rim Shot Run", 124, 98, 87, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [rm(1), rm(3), rm(9), rm(11), cp(4)]));
  push("Cowbell Funk", 126, 98, 87, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [cb(0), cb(4), cb(8), cb(12)]));
  push("Midpoint Mix", 126, 96, 88, pat([k(0), k(3), k(8), k(10), sn(4), sn(12), cp(12)], every(3, 2), [oh(6), oh(14), tm(15)]));

  // 31-40: more instruments, faster
  push("Turbo Hats", 128, 96, 88, pat(every(0, 4), [sn(4), sn(12)], every(3, 1, 0).filter((_, i) => i % 2 === 0), [oh(6), oh(14)]));
  push("Kick Maze", 128, 95, 88, pat([k(0), k(2), k(6), k(8), k(10), k(14), sn(4), sn(12)], every(3, 2), [cp(12)]));
  push("Snare Ghost", 130, 95, 89, pat(every(0, 4), [sn(4), sn(7), sn(12)], every(3, 2), [rm(15)]));
  push("Tribal Tom", 130, 94, 89, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [tm(2), tm(3), tm(10), tm(11), cb(0)]));
  push("Neon Clap", 132, 94, 89, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(14), rm(1)]));
  push("Double Rim", 132, 92, 90, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [rm(1), rm(2), rm(9), rm(10), oh(6)]));
  push("Bass Punch", 134, 92, 90, pat([k(0), k(1), k(4), k(8), k(9), k(12), sn(4), sn(12)], every(3, 2), [cp(12)]));
  push("Hat Sprint", 134, 91, 90, pat([k(0), k(8), sn(4), sn(12)], every(3, 1), [oh(6), oh(14)]));
  push("Cowbell Drive", 136, 91, 91, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [cb(0), cb(2), cb(8), cb(10), tm(15)]));
  push("Pressure", 136, 90, 91, pat([k(0), k(3), k(7), k(8), k(11), k(15), sn(4), sn(12)], every(3, 2), [cp(4), cp(12), oh(14)]));

  // 41-50: complex patterns
  push("Crossfire", 138, 90, 91, pat([k(0), k(5), k(8), k(13), sn(4), sn(12)], every(3, 2), [rm(2), rm(10), oh(6), oh(14)]));
  push("Tom Cascade", 138, 88, 92, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [tm(5), tm(6), tm(7), tm(13), tm(14), tm(15)]));
  push("Broken Beat", 140, 88, 92, pat([k(0), k(3), k(6), k(10), k(14), sn(4), sn(12)], every(3, 2), [cp(12), rm(9)]));
  push("Alarm", 140, 87, 92, pat(every(0, 4), [sn(4), sn(12)], every(3, 2), [cb(1), cb(5), cb(9), cb(13), oh(14)]));
  push("Snare Rush", 142, 87, 93, pat([k(0), k(8), sn(4), sn(6), sn(12), sn(14)], every(3, 2), [rm(2), rm(10)]));
  push("Full Kit", 142, 86, 93, pat([k(0), k(8), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(6), oh(14), tm(15), rm(1)]));
  push("Stutter", 144, 86, 93, pat([k(0), k(1), k(8), k(9), sn(4), sn(12)], every(3, 2), [hh(2), hh(6), hh(10), hh(14), cb(0)]));
  push("Perc Storm", 144, 85, 94, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [rm(1), rm(3), rm(9), rm(11), tm(15)]));
  push("Open Close", 146, 85, 94, pat(every(0, 4), [sn(4), sn(12)], [hh(0), hh(2), hh(4), hh(8), hh(10), hh(12), oh(6), oh(14)], [cp(12)]));
  push("Half Century", 146, 84, 94, pat([k(0), k(3), k(7), k(8), k(11), k(15), sn(4), sn(12), cp(12)], every(3, 2), [oh(6), oh(14), rm(1), tm(13), cb(0)]));

  // 51-60: high density
  push("Engine", 148, 84, 94, pat([k(0), k(2), k(8), k(10), sn(4), sn(12)], every(3, 1), [cp(4), cp(12)]));
  push("Rimfire", 148, 83, 95, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [rm(0), rm(2), rm(4), rm(8), rm(10), rm(12), oh(14)]));
  push("Tom Thunder", 150, 83, 95, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [tm(1), tm(2), tm(3), tm(9), tm(10), tm(11), cb(8)]));
  push("Sync Blitz", 150, 82, 95, pat([k(0), k(3), k(5), k(8), k(11), k(13), sn(4), sn(12)], every(3, 2), [cp(12), oh(6), oh(14)]));
  push("Cowbell Riot", 152, 82, 95, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [cb(0), cb(1), cb(4), cb(5), cb(8), cb(9), cb(12), cb(13)]));
  push("Ghost Grid", 152, 81, 96, pat([k(0), k(7), k(8), k(15), sn(4), sn(12)], every(3, 2), [rm(3), rm(6), rm(11), rm(14), cp(4)]));
  push("Double Time", 154, 81, 96, pat(every(0, 2), [sn(4), sn(12)], every(3, 2), [oh(6), oh(14)]));
  push("Clap Trap", 154, 80, 96, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [cp(2), cp(4), cp(10), cp(12), rm(1)]));
  push("Polyrhythm Hint", 156, 80, 96, pat([k(0), k(3), k(6), k(9), k(12), sn(4), sn(12)], every(3, 2), [tm(14), tm(15), oh(10)]));
  push("Relentless", 156, 79, 97, pat([k(0), k(2), k(4), k(8), k(10), k(12), sn(4), sn(12)], every(3, 1), [cp(12), oh(14)]));

  // 61-70: advanced
  push("Breakdown", 158, 79, 97, pat([k(0), k(7), k(8), k(15), sn(4), sn(12)], every(3, 2), [rm(1), rm(5), rm(9), rm(13), tm(14)]));
  push("Hat Storm", 158, 78, 97, pat([k(0), k(8), sn(4), sn(12)], every(3, 1), [oh(4), oh(12), cp(12)]));
  push("Kick Drums", 160, 78, 97, pat([k(0), k(1), k(3), k(8), k(9), k(11), sn(4), sn(12)], every(3, 2), [tm(6), tm(14), cb(0)]));
  push("Metal March", 160, 77, 97, pat(every(0, 2), [sn(4), sn(12)], every(3, 2), [cb(0), cb(4), cb(8), cb(12), rm(2)]));
  push("Snare Web", 162, 77, 98, pat([k(0), k(8), sn(2), sn(4), sn(6), sn(10), sn(12), sn(14)], every(3, 2), [oh(14)]));
  push("Tom Engine", 162, 76, 98, pat([k(0), k(4), k(8), k(12), sn(4), sn(12)], every(3, 2), [tm(1), tm(2), tm(3), tm(5), tm(6), tm(7), tm(9), tm(10), tm(11), tm(13), tm(14), tm(15)]));
  push("Rim Machine", 164, 76, 98, pat([k(0), k(6), k(8), k(14), sn(4), sn(12)], every(3, 2), [rm(0), rm(1), rm(2), rm(3), rm(8), rm(9), rm(10), rm(11)]));
  push("Full Assault", 164, 75, 98, pat([k(0), k(3), k(6), k(8), k(11), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(6), oh(14), tm(15)]));
  push("Chaos Order", 166, 75, 98, pat([k(0), k(2), k(5), k(8), k(10), k(13), sn(4), sn(12)], every(3, 1), [rm(7), rm(15), cb(0)]));
  push("Seventy", 166, 74, 98, pat([k(0), k(3), k(7), k(8), k(11), k(15), sn(4), sn(12)], every(3, 2), [cp(4), cp(12), rm(1), rm(9), tm(14), oh(6), oh(14)]));

  // 71-80: expert
  push("Precision", 168, 74, 99, pat([k(0), k(4), k(6), k(8), k(12), k(14), sn(4), sn(12)], every(3, 2), [rm(1), rm(3), rm(9), rm(11), oh(2), oh(10)]));
  push("Velocity", 168, 73, 99, pat(every(0, 2), [sn(4), sn(12)], every(3, 1), [cp(12), oh(14)]));
  push("Dense Grid", 170, 73, 99, pat([k(0), k(2), k(6), k(8), k(10), k(14), sn(4), sn(12)], every(3, 2), [cp(4), cp(12), tm(13), tm(15), rm(1), rm(9)]));
  push("Cowbell Fury", 170, 72, 99, pat([k(0), k(8), sn(4), sn(12)], every(3, 2), [cb(0), cb(2), cb(4), cb(6), cb(8), cb(10), cb(12), cb(14), oh(14)]));
  push("Tightrope", 172, 72, 99, pat([k(0), k(3), k(5), k(7), k(8), k(11), k(13), k(15), sn(4), sn(12)], every(3, 2), [rm(2), rm(10), oh(6)]));
  push("Snare Barrage", 172, 71, 99, pat([k(0), k(8), sn(2), sn(4), sn(6), sn(8), sn(10), sn(12), sn(14)], every(3, 2), [cp(4), cp(12)]));
  push("All Hands", 174, 71, 99, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [hh(1), hh(3), hh(5), hh(7), hh(9), hh(11), hh(13), hh(15), oh(2), oh(10)]));
  push("Fracture", 174, 70, 99, pat([k(0), k(1), k(6), k(8), k(9), k(14), sn(4), sn(12)], every(3, 2), [rm(3), rm(7), rm(11), rm(15), tm(13), cb(0)]));
  push("Overdrive", 176, 70, 99, pat(every(0, 2), [sn(4), sn(12), cp(12)], every(3, 1), [tm(14), tm(15), oh(6)]));
  push("Eighty", 176, 69, 99, pat([k(0), k(3), k(6), k(8), k(11), k(14), sn(4), sn(12)], every(3, 2), [cp(4), cp(12), rm(1), rm(2), rm(9), rm(10), oh(6), oh(14), tm(15), cb(0)]));

  // 81-90: master
  push("Master Beat", 178, 69, 100, pat([k(0), k(2), k(4), k(6), k(8), k(10), k(12), k(14), sn(4), sn(12)], every(3, 2), [cp(12), oh(14), rm(1)]));
  push("Cross Rhythm", 178, 68, 100, pat([k(0), k(3), k(5), k(8), k(11), k(13), sn(4), sn(12)], every(3, 1), [cb(0), cb(8), tm(15)]));
  push("Full Spectrum", 180, 68, 100, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(6), oh(14), rm(1), rm(9), tm(13), tm(15), cb(0), cb(8)]));
  push("No Mercy", 180, 67, 100, pat([k(0), k(1), k(3), k(6), k(8), k(9), k(11), k(14), sn(4), sn(12)], every(3, 2), [cp(12), rm(2), rm(10), oh(6), oh(14)]));
  push("Thunder Roll", 182, 67, 100, pat([k(0), k(8), sn(4), sn(12)], every(3, 1), [tm(1), tm(2), tm(3), tm(5), tm(6), tm(7), tm(9), tm(10), tm(11), tm(13), tm(14), tm(15)]));
  push("Staccato", 182, 66, 100, pat([k(0), k(2), k(4), k(6), k(8), k(10), k(12), k(14), sn(4), sn(12)], every(3, 2), [rm(1), rm(3), rm(5), rm(7), rm(9), rm(11), rm(13), rm(15)]));
  push("Pressure Cooker", 184, 66, 100, pat([k(0), k(3), k(7), k(8), k(11), k(15), sn(4), sn(12), cp(4), cp(12)], every(3, 1), [oh(6), oh(14)]));
  push("Iron Groove", 184, 65, 100, pat(every(0, 2), [sn(4), sn(12)], every(3, 2), [cb(0), cb(2), cb(4), cb(6), cb(8), cb(10), cb(12), cb(14), tm(15)]));
  push("Frantic", 186, 65, 100, pat([k(0), k(1), k(4), k(6), k(8), k(9), k(12), k(14), sn(4), sn(12)], every(3, 2), [cp(12), rm(2), rm(3), rm(10), rm(11), oh(6), oh(14)]));
  push("Ninety", 186, 64, 100, pat([k(0), k(3), k(6), k(8), k(11), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 1), [oh(14), tm(13), tm(15), rm(1), cb(0)]));

  // 91-100: finale
  push("Redline", 188, 64, 100, pat([k(0), k(2), k(5), k(8), k(10), k(13), sn(4), sn(12)], every(3, 1), [cp(4), cp(12), rm(7), rm(15)]));
  push("Total Kit", 188, 63, 100, pat([k(0), k(6), k(8), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(6), oh(14), tm(1), tm(3), tm(9), tm(11), rm(2), rm(10), cb(0), cb(8)]));
  push("Afterburner", 190, 63, 100, pat(every(0, 2), [sn(4), sn(12)], every(3, 1), [cp(4), cp(12), tm(15), oh(6), oh(14)]));
  push("Gauntlet", 190, 62, 100, pat([k(0), k(1), k(3), k(5), k(8), k(9), k(11), k(13), sn(4), sn(12)], every(3, 2), [cp(12), rm(2), rm(6), rm(10), rm(14), oh(7), oh(15)]));
  push("Storm", 192, 62, 100, pat([k(0), k(3), k(6), k(8), k(11), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 1), [rm(1), rm(9), tm(13), tm(14), tm(15), oh(2)]));
  push("Blackout", 192, 61, 100, pat([k(0), k(2), k(4), k(6), k(8), k(10), k(12), k(14), sn(4), sn(12)], every(3, 1), [cp(4), cp(12), cb(1), cb(5), cb(9), cb(13)]));
  push("Final Form", 194, 61, 100, pat([k(0), k(3), k(5), k(7), k(8), k(11), k(13), k(15), sn(4), sn(12), cp(4), cp(12)], every(3, 2), [oh(6), oh(14), rm(1), rm(2), rm(9), rm(10), tm(14), cb(0)]));
  push("Encore", 196, 60, 100, pat(every(0, 2), [sn(4), sn(12)], every(3, 1), [cp(4), cp(12), rm(1), rm(5), rm(9), rm(13), tm(15), cb(0), cb(8)]));
  push("Last Call", 198, 60, 100, pat([k(0), k(1), k(3), k(6), k(7), k(8), k(9), k(11), k(14), k(15), sn(4), sn(12), cp(4), cp(12)], every(3, 1), [oh(2), oh(10), rm(5), rm(13), tm(14)]));
  push("Beat Master", 200, 58, 100, pat([k(0), k(2), k(3), k(6), k(8), k(10), k(11), k(14), sn(4), sn(12), cp(4), cp(12)], every(3, 1), [oh(6), oh(14), rm(1), rm(5), rm(9), rm(13), tm(7), tm(15), cb(0), cb(8)]));

  return levels;
}

/** Legacy endless generator for level 101+. Deterministic per level index. */
export function generateEndlessLevel(levelNum: number): BeatMakerLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.trunc(levelNum));
  const tier = n - CAMPAIGN_LEVELS;
  const rng = mulberry32((n * 2654435761) >>> 0);
  const bpm = clamp(110 + Math.floor(tier * 1.5) + Math.floor(rng() * 20), 110, 220);
  const windowMs = clamp(70 - Math.floor(tier / 10), 40, 70);
  const targetScore = clamp(85 + Math.floor(tier / 15), 85, 100);
  const density = clamp(0.18 + tier * 0.002 + rng() * 0.08, 0.18, 0.62);
  const seq: BeatCell[] = [];
  const pushCell = (r: number, s: number): void => {
    const key = cellKey(r, s);
    if (!seq.some((cell) => cellKey(cell.r, cell.s) === key)) seq.push({ r, s });
  };
  for (let s = 0; s < STEPS; s += 4) pushCell(0, s); // kick anchor
  pushCell(1, 4);
  pushCell(1, 12); // snare backbeat
  for (let s = 0; s < STEPS; s += 1) {
    if (rng() < density * 0.55) pushCell(3, s); // hats
    for (let r = 0; r < ROWS; r += 1) {
      if (r === 0 || r === 1 || r === 3) continue;
      const chance = density * (r === 2 ? 0.22 : r === 4 ? 0.18 : r === 5 ? 0.14 : r === 6 ? 0.12 : 0.1);
      if (rng() < chance) pushCell(r, s);
    }
  }
  // Ensure a playable minimum.
  if (seq.length < 6) {
    pushCell(3, 0);
    pushCell(3, 8);
    pushCell(2, 12);
  }
  seq.sort((a, b) => a.s - b.s || a.r - b.r);
  return {
    name: `Endless ${n}`,
    bpm,
    windowMs,
    targetScore,
    seq,
    generated: true,
    objective: { type: "target-score", target: targetScore },
  };
}

function difficultyFor(bpm: number): number {
  return clamp(Math.round(1 + ((bpm - 84) / (200 - 84)) * 9), 1, 10);
}

const HANDCRAFTED_LEVELS = buildHandcraftedLevels();

export const beatMakerCampaign: LevelCampaign<BeatMakerLevel> = {
  gameId: "beat-maker",
  levels: staticLevels("beat-maker", HANDCRAFTED_LEVELS, {
    difficulty: (index) => {
      const level = HANDCRAFTED_LEVELS[index - 1];
      return level ? difficultyFor(level.bpm) : 1;
    },
  }),
  generate(index) {
    const data = generateEndlessLevel(index);
    return {
      id: `beat-maker-${index}`,
      index,
      difficulty: difficultyFor(data.bpm),
      data,
    };
  },
};

export function levelConfig(index: number): BeatMakerLevel {
  return getLevel(beatMakerCampaign, index).data;
}
