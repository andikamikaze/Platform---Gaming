/*
 * Pixel-art vocabulary for Dungeon: authored character bitmaps for the
 * adventurer and the three crypt foes. Pure data and palettes, no game rules
 * and no DOM. Sprites are character grids stamped through stampSprite(), so
 * every pixel lands on the integer grid and nothing is antialiased.
 */
import { MIX, VGA } from "../../engine/pixel";
import type { EnemyType } from "./logic";

export type ActorKind = "player" | EnemyType;

export interface ActorFrame {
  /** Character grid; "." (or any unmapped char) stays transparent. */
  readonly rows: readonly string[];
  /** Extra vertical offset in art pixels, for breathing and squash. */
  readonly dy?: number;
}

export interface ActorArt {
  readonly frames: readonly ActorFrame[];
  readonly palette: Record<string, number>;
  /** Whole-pixel art scale applied when stamping into a tile. */
  readonly scale: number;
  /** Frame cadence in frames per second (stepped, never eased). */
  readonly fps: number;
  /** Ground shadow offset from the actor centre, in board pixels. */
  readonly shadow: { readonly y: number; readonly rx: number };
}

/* -------------------------------- player --------------------------------- */

/** Adventurer, 12x14: domed helm, dark visor with glowing eye slits. */
const PLAYER_ROWS = [
  "....oooo....",
  "...obbbbo...",
  "..oblbbbbo..",
  "..obbbbbbo..",
  "..okkkkkko..",
  "..okekkeko..",
  "...obbbbo...",
  ".oooooooooo.",
  ".obbbbbbbbo.",
  ".obdlbbdbbo.",
  "..obbbbbbo..",
  "..obdyydbo..",
  "..obo..obo..",
  "..oo....oo..",
] as const;

/* -------------------------------- enemies -------------------------------- */

/** Imp, 14x14: bone horns, wide head, yellow eyes, fanged grin. */
const IMP_ROWS = [
  "...o......o...",
  "..owo....owo..",
  "..owo....owo..",
  "...oobbbboo...",
  "..obbbbbbbbo..",
  ".obbbbbbbbbbo.",
  ".obyybbbyybbo.",
  ".obbbbbbbbbbo.",
  "..obkwkkwkbo..",
  "..obddddddbo..",
  ".obbbbbbbbbbo.",
  "..obbbbbbbbo..",
  "..obo....obo..",
  "..oo......oo..",
] as const;

/** Imp blink frame: eyes shut, one art pixel lower. */
const IMP_BLINK_ROWS = [
  "...o......o...",
  "..owo....owo..",
  "..owo....owo..",
  "...oobbbboo...",
  "..obbbbbbbbo..",
  ".obbbbbbbbbbo.",
  ".obkkbbbkkbbo.",
  ".obbbbbbbbbbo.",
  "..obkwkkwkbo..",
  "..obddddddbo..",
  ".obbbbbbbbbbo.",
  "..obbbbbbbbo..",
  "..obo....obo..",
  "..oo......oo..",
] as const;

/** Bat, 16x11: wide membrane wings, small body, black bead eyes. */
const BAT_WINGS_DOWN = [
  "................",
  "......oooo......",
  ".....obbbbo.....",
  "o....obbbbo....o",
  "oo..oobbbboo..oo",
  "odo..obbbbo..odo",
  "oddo.okbbko.oddo",
  "odo..obbbbo..odo",
  "oo..oobbbboo..oo",
  "o....o.oo.o....o",
  "................",
] as const;

/** Bat flap frame: wings lifted level with the head. */
const BAT_WINGS_UP = [
  "................",
  "o.....oooo.....o",
  "oo...obbbbo...oo",
  "odo..obbbbo..odo",
  "oddo.obbbbo.oddo",
  "odo..obbbbo..odo",
  "oo...okbbko...oo",
  "o....obbbbo....o",
  ".....obbbbo.....",
  "......o..o......",
  "................",
] as const;

/** Slime, 12x10: glossy dome, two eyes, dark smile. */
const SLIME_TALL = [
  "............",
  "....oooo....",
  "..oobbbboo..",
  ".obllbbbbbo.",
  ".oblbbbbbbo.",
  "obbkbbbbkbbo",
  "obbbkkbbbbbo",
  ".obbbbbbbbo.",
  "..oooooooo..",
  "............",
] as const;

/** Slime squash frame: same footprint, pressed flat. */
const SLIME_SQUASH = [
  "............",
  "............",
  "..oooooooo..",
  "obllbbbbbbbo",
  "oblbbbbbbbbo",
  "obbkbbbbkbbo",
  "obbbkkbbbbbo",
  ".obbbbbbbbo.",
  "..oooooooo..",
  "............",
] as const;

/* -------------------------------- registry ------------------------------- */

export const ACTOR_ART: Record<ActorKind, ActorArt> = {
  player: {
    frames: [{ rows: PLAYER_ROWS }, { rows: PLAYER_ROWS, dy: 1 }],
    palette: {
      o: VGA.black,
      b: VGA.cyan,
      d: VGA.teal,
      l: VGA.white,
      e: VGA.white,
      k: VGA.black,
      y: VGA.yellow,
    },
    scale: 2,
    fps: 1.6,
    shadow: { y: 16, rx: 8 },
  },
  imp: {
    frames: [
      { rows: IMP_ROWS },
      { rows: IMP_ROWS },
      { rows: IMP_ROWS },
      { rows: IMP_BLINK_ROWS, dy: 1 },
    ],
    palette: {
      o: VGA.black,
      b: VGA.red,
      d: VGA.maroon,
      y: VGA.yellow,
      w: VGA.white,
      k: VGA.black,
    },
    scale: 2,
    fps: 4,
    shadow: { y: 16, rx: 8 },
  },
  bat: {
    frames: [{ rows: BAT_WINGS_DOWN }, { rows: BAT_WINGS_UP }],
    palette: {
      o: VGA.black,
      b: VGA.magenta,
      d: MIX.deepPurple,
      k: VGA.black,
    },
    scale: 2,
    fps: 7,
    shadow: { y: 12, rx: 6 },
  },
  slime: {
    frames: [{ rows: SLIME_TALL }, { rows: SLIME_SQUASH }],
    palette: {
      o: VGA.black,
      b: VGA.lime,
      d: VGA.green,
      l: VGA.white,
      k: VGA.black,
    },
    scale: 2,
    fps: 3,
    shadow: { y: 11, rx: 7 },
  },
};
