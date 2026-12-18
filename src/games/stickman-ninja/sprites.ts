/*
 * Pixel-data frames for the ninja and the rival. Every frame is a 12-wide
 * character grid stamped at an integer art scale (two screen pixels per art
 * pixel at 1x), so the hero keeps the chunky VGA look of the board.
 *
 * Frames are composed from one 14-row torso plus an 8-row leg pose, which
 * keeps the silhouettes consistent while the legs carry the animation.
 */
import { MIX, VGA } from "../../engine/pixel";

export type NinjaPose =
  | "idle"
  | "runA"
  | "runB"
  | "runC"
  | "runD"
  | "jump"
  | "fall"
  | "land"
  | "climbA"
  | "climbB"
  | "aim"
  | "strike"
  | "crouch";

const PALETTE: Record<string, number> = {
  k: VGA.black,
  b: VGA.cyan,
  d: MIX.deepTeal,
  w: VGA.white,
  s: VGA.red,
};

const RIVAL_PALETTE: Record<string, number> = {
  ...PALETTE,
  b: VGA.magenta,
  d: MIX.deepPurple,
  s: VGA.yellow,
};

/** Hidden or eliminated: the same silhouette, drained of colour. */
export const HIDDEN_PALETTE: Record<string, number> = {
  ...PALETTE,
  b: VGA.gray,
  d: MIX.inkMuted,
  w: MIX.silverLight,
  s: MIX.inkMuted,
};

/** Head, mask and torso. Rows 0-13. */
const BODY = [
  "............",
  "....kkkk....",
  "...kbbbbk...",
  "...kbbbbk...",
  "...kbwwbk...",
  "...kbbbbk...",
  "....kbbk....",
  "...kkbbkk...",
  "..kbkbbkbk..",
  "..kbkbbkbk..",
  "..kbkbbkbk..",
  "...kbbbbk...",
  "...kbddbk...",
  "...kbkkbk...",
] as const;

const mirror = (rows: readonly string[]): readonly string[] =>
  rows.map((row) => [...row].reverse().join(""));

const STAND = [
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "..kkbk.kbkk.",
  "..kkkk.kkkk.",
] as const;

const RUN_A = [
  "..kbk..kbk..",
  "..kbk..kbk..",
  "..kbk..kbk..",
  ".kkbk..kbk..",
  ".kkkk..kbk..",
  ".......kbk..",
  ".......kbkk.",
  ".......kkkk.",
] as const;

const RUN_B = [
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "..kkbk.kbkk.",
  "............",
] as const;

const RUN_C = mirror(RUN_A);
const RUN_D = RUN_B;

const JUMP = [
  "..kbk..kbk..",
  "..kbk..kbk..",
  ".kkbk..kbkk.",
  ".kkkk..kkkk.",
  "............",
  "............",
  "............",
  "............",
] as const;

const FALL = [
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "..kbk...kbk.",
  "..kbk...kbk.",
  ".kkbk...kbkk",
  ".kkkk...kkkk",
  "............",
] as const;

const CLIMB_A = [
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "..kbk...kbk.",
  "..kbk...kbk.",
  "..kkk...kkk.",
  "............",
] as const;

const CLIMB_B = [
  "...kbk.kbk..",
  "...kbk.kbk..",
  "..kbk...kbk.",
  "..kbk...kbk.",
  "..kbk...kbk.",
  "..kkk...kkk.",
  "............",
  "............",
] as const;

const AIM = [
  "..kbk...kbk.",
  "..kbk...kbk.",
  "..kbk...kbk.",
  "..kbk...kbk.",
  "..kbk...kbk.",
  "..kbk...kbk.",
  ".kkbk...kbkk",
  ".kkkk...kkkk",
] as const;

const STRIKE = [
  "..kbk...kbk.",
  "..kbk...kbk.",
  "..kbk...kbk.",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "...kbk.kbk..",
  "..kkk..kkk..",
  "............",
] as const;

/** A full compressed frame for landing and crouching. */
const CROUCH = [
  "............",
  "....kkkk....",
  "...kbbbbk...",
  "...kbwwbk...",
  "...kbbbbk...",
  "....kbbk....",
  "...kkbbkk...",
  "..kbkbbkbk..",
  "..kbkbbkbk..",
  "...kbbbbk...",
  "...kbddbk...",
  "..kbkkkkbk..",
  "..kbk..kbk..",
  "..kbk..kbk..",
  ".kkkk..kkkk.",
] as const;

const frame = (legs: readonly string[]): readonly string[] => [...BODY, ...legs];

const FRAMES: Record<NinjaPose, readonly string[]> = {
  idle: frame(STAND),
  runA: frame(RUN_A),
  runB: frame(RUN_B),
  runC: frame(RUN_C),
  runD: frame(RUN_D),
  jump: frame(JUMP),
  fall: frame(FALL),
  land: CROUCH,
  climbA: frame(CLIMB_A),
  climbB: frame(CLIMB_B),
  aim: frame(AIM),
  strike: frame(STRIKE),
  crouch: CROUCH,
};

export function ninjaRows(pose: NinjaPose): readonly string[] {
  return FRAMES[pose] ?? FRAMES.idle;
}

export function ninjaPalette(seat: 0 | 1): Record<string, number> {
  return seat === 0 ? PALETTE : RIVAL_PALETTE;
}

/** Mirror every row for a left-facing draw. */
export function mirrorRows(rows: readonly string[]): readonly string[] {
  return mirror(rows);
}
