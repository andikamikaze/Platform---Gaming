/*
 * Chunky pixel animal artwork for Counting Farm. Every critter is a
 * front-facing bust on the same 16x14 character grid so the herd reads as one
 * family; only the ears, colours and small trims change per kind. Rows are
 * stamped with stampSprite() from the shared pixel kit.
 */
import { MIX, VGA } from "../../engine/pixel";
import type { AnimalKind } from "./logic";

export interface AnimalSprite {
  /** Character -> VGA colour. Dots stay transparent. */
  palette: Record<string, number>;
  rows: readonly string[];
}

/*
 * Shared face: O outline, B body, M muzzle, E eye. Each kind overrides the
 * rows it needs (ears, horns, comb, patches, nostrils, legs).
 */
const FACE: readonly string[] = [
  "................",
  "................",
  "....OO....OO....",
  "...OBBO..OBBO...",
  "..OBBBBBBBBBBO..",
  ".OBBBBBBBBBBBBO.",
  ".OBBBEBBBBEBBBO.",
  ".OBBBBBBBBBBBBO.",
  ".OBBBBMMMMBBBBO.",
  ".OBBBBBBBBBBBBO.",
  "..OBBBBBBBBBBO..",
  "...OBBBBBBBBO...",
  "....OBB..BBO....",
  "....OO....OO....",
];

function rows(overrides: Record<number, string> = {}): string[] {
  return FACE.map((row, index) => overrides[index] ?? row);
}

export const ANIMAL_PIXELS: Record<AnimalKind, AnimalSprite> = {
  cow: {
    palette: {
      O: VGA.black,
      B: VGA.white,
      M: VGA.magenta,
      E: VGA.black,
      h: VGA.yellow,
      d: VGA.black,
      p: MIX.deepMaroon,
    },
    rows: rows({
      1: "....h......h....",
      5: ".OBBBdBBBBBdBBO.",
      7: ".OBdBBBBBBBdBBO.",
      9: ".OBBBMpMMpMBBBO.",
    }),
  },
  pig: {
    palette: {
      O: MIX.deepMaroon,
      B: MIX.brownLight,
      M: VGA.magenta,
      E: VGA.black,
      p: MIX.deepMaroon,
    },
    rows: rows({
      8: ".OBBBMMMMMMBBBO.",
      9: ".OBBBMMppMMBBBO.",
    }),
  },
  sheep: {
    palette: {
      O: MIX.inkMuted,
      B: VGA.white,
      M: VGA.gray,
      E: VGA.black,
      W: VGA.white,
      d: VGA.silver,
    },
    rows: rows({
      1: "...WW..WW..WW...",
      2: "..WWWWWWWWWWWW..",
      12: "....Odd..ddO....",
    }),
  },
  duck: {
    palette: {
      O: MIX.deepOlive,
      B: VGA.yellow,
      M: VGA.red,
      E: VGA.black,
      d: VGA.olive,
    },
    rows: rows({
      2: ".....OOOOOO.....",
      3: "....OBBBBBBO....",
      8: ".OBBBMMMMMMBBBO.",
    }),
  },
  chicken: {
    palette: {
      O: MIX.inkMuted,
      B: VGA.white,
      M: VGA.yellow,
      E: VGA.black,
      R: VGA.red,
      y: VGA.yellow,
      d: VGA.silver,
    },
    rows: rows({
      1: ".......RR.......",
      2: ".....ORRRRO.....",
      3: "....OBBBBBBO....",
      9: ".OBBBBMMMMBBBBO.",
      12: "....Oyy..yyO....",
    }),
  },
  horse: {
    palette: {
      O: VGA.black,
      B: MIX.brown,
      M: MIX.brownLight,
      E: VGA.black,
      n: VGA.black,
    },
    rows: rows({
      2: "...OO......OO...",
      3: "..OnnO....OnnO..",
      5: ".OnBBBBBBBBBBBO.",
      6: ".OnBBEBBBBEBBBO.",
      9: ".OBBBBMnMMnMBBO.",
    }),
  },
  goat: {
    palette: {
      O: VGA.black,
      B: VGA.silver,
      M: VGA.white,
      E: VGA.black,
      h: VGA.white,
      d: VGA.gray,
    },
    rows: rows({
      1: "...hh......hh...",
      3: "..OhBBO..OBBhO..",
      9: ".OBBBBMhhMBBBBO.",
    }),
  },
  rabbit: {
    palette: {
      O: MIX.inkMuted,
      B: VGA.white,
      M: VGA.magenta,
      E: VGA.black,
      p: VGA.magenta,
      d: VGA.silver,
    },
    rows: rows({
      0: "....OO....OO....",
      1: "....OpO..OpO....",
      2: "....OpO..OpO....",
      9: ".OBBBBBMppMBBBO.",
    }),
  },
};
