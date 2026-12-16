/*
 * Chunky 16x16 suspect portraits for Little Detective. Pure character-grid
 * data: the scene stamps each portrait into a Graphics with the shared pixel
 * kit, so no canvas texture is needed. Colours snap to the VGA palette.
 */
import { MIX, VGA, snapToPalette, type BitmapSpec } from "../../engine/pixel";

const SIZE = 16;

const SKIN = snapToPalette(0xe0a878);
const SKIN_SHADE = snapToPalette(0xb07850);
const HAIR = MIX.brown;
const HAIR_LIGHT = MIX.brownLight;

/** Deeper partner for each base palette colour used by coats and hats. */
const DEEP: Record<number, number> = {
  [VGA.blue]: VGA.navy,
  [VGA.navy]: MIX.deepNavy,
  [VGA.cyan]: VGA.teal,
  [VGA.teal]: MIX.deepTeal,
  [VGA.green]: MIX.deepGreen,
  [VGA.lime]: VGA.green,
  [VGA.yellow]: VGA.olive,
  [VGA.olive]: MIX.deepOlive,
  [VGA.red]: VGA.maroon,
  [VGA.maroon]: MIX.deepMaroon,
  [VGA.magenta]: VGA.purple,
  [VGA.purple]: MIX.deepPurple,
  [VGA.gray]: MIX.inkMuted,
  [VGA.silver]: VGA.gray,
  [VGA.white]: VGA.silver,
};

function grid(): string[][] {
  return Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => "."));
}

function put(g: string[][], x: number, y: number, ch: string): void {
  if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return;
  const row = g[y];
  if (row) row[x] = ch;
}

function span(g: string[][], y: number, x0: number, x1: number, ch: string): void {
  for (let x = x0; x <= x1; x += 1) put(g, x, y, ch);
}

interface Look {
  hat: "cap" | "fedora" | "beanie" | "none";
  glasses: boolean;
  hair: "short" | "long";
  scarf: boolean;
}

const LOOKS: readonly Look[] = [
  { hat: "cap", glasses: false, hair: "short", scarf: false },
  { hat: "fedora", glasses: true, hair: "short", scarf: false },
  { hat: "none", glasses: false, hair: "long", scarf: true },
  { hat: "beanie", glasses: false, hair: "short", scarf: true },
];

/** Deterministic chunky portrait for one suspect, as a character grid. */
export function suspectPortrait(look: number, hue: string): BitmapSpec {
  const style = LOOKS[((look % LOOKS.length) + LOOKS.length) % LOOKS.length] ?? LOOKS[0]!;
  const g = grid();
  const coat = snapToPalette(hue);
  const coatDeep = DEEP[coat] ?? MIX.deepGray;
  const hat = coat;
  const hatDeep = coatDeep;

  // Hair sits behind the face.
  span(g, 1, 5, 10, "h");
  span(g, 2, 4, 11, "h");
  put(g, 3, 3, "h");
  put(g, 12, 3, "h");
  put(g, 2, 4, "h");
  put(g, 13, 4, "h");
  put(g, 2, 5, "h");
  put(g, 13, 5, "h");
  put(g, 6, 1, "H");
  put(g, 7, 1, "H");
  if (style.hair === "long") {
    for (let y = 6; y <= 9; y += 1) {
      put(g, 2, y, "h");
      put(g, 13, y, "h");
    }
    put(g, 3, 10, "h");
    put(g, 12, 10, "h");
  }

  // Face: forehead, cheeks, jaw.
  const face: ReadonlyArray<readonly [number, number, number]> = [
    [2, 5, 10],
    [3, 4, 11],
    [4, 3, 12],
    [5, 3, 12],
    [6, 3, 12],
    [7, 3, 12],
    [8, 4, 11],
    [9, 5, 10],
  ];
  for (const [y, x0, x1] of face) span(g, y, x0, x1, "s");
  put(g, 2, 6, "s");
  put(g, 13, 6, "s");
  put(g, 2, 7, "S");
  put(g, 13, 7, "S");
  put(g, 4, 8, "S");
  put(g, 11, 8, "S");
  put(g, 5, 9, "S");
  put(g, 10, 9, "S");

  // Eyes: a white row with a pupil under the inner corner.
  put(g, 5, 4, "e");
  put(g, 6, 4, "e");
  put(g, 9, 4, "e");
  put(g, 10, 4, "e");
  put(g, 6, 5, "p");
  put(g, 9, 5, "p");

  // Nose and mouth.
  put(g, 7, 7, "S");
  put(g, 8, 7, "S");
  span(g, 8, 6, 9, "m");
  put(g, 5, 8, "S");
  put(g, 10, 8, "S");

  if (style.glasses) {
    span(g, 3, 4, 7, "g");
    span(g, 3, 8, 11, "g");
    put(g, 4, 4, "g");
    put(g, 7, 4, "g");
    put(g, 8, 4, "g");
    put(g, 11, 4, "g");
    put(g, 4, 5, "g");
    put(g, 7, 5, "g");
    put(g, 8, 5, "g");
    put(g, 11, 5, "g");
    span(g, 6, 4, 7, "g");
    span(g, 6, 8, 11, "g");
  }

  if (style.hat === "cap") {
    span(g, 0, 5, 10, "t");
    span(g, 1, 4, 11, "t");
    span(g, 2, 3, 12, "T");
  } else if (style.hat === "fedora") {
    span(g, 0, 5, 10, "t");
    span(g, 1, 4, 11, "T");
    span(g, 2, 2, 13, "t");
  } else if (style.hat === "beanie") {
    span(g, 0, 4, 11, "t");
    span(g, 1, 4, 11, "t");
    span(g, 2, 4, 11, "T");
    put(g, 7, 0, "T");
    put(g, 8, 0, "T");
  }

  // Neck, coat and lapels.
  span(g, 10, 6, 9, "s");
  put(g, 6, 10, "S");
  put(g, 9, 10, "S");
  span(g, 11, 5, 10, "c");
  span(g, 12, 4, 11, "c");
  span(g, 13, 3, 12, "c");
  span(g, 14, 2, 13, "c");
  span(g, 15, 2, 13, "C");
  put(g, 7, 12, "C");
  put(g, 8, 12, "C");
  put(g, 7, 13, "C");
  put(g, 8, 13, "C");

  if (style.scarf) {
    span(g, 11, 4, 11, "t");
    put(g, 7, 12, "T");
    put(g, 8, 12, "T");
  }

  return {
    palette: {
      s: SKIN,
      S: SKIN_SHADE,
      h: HAIR,
      H: HAIR_LIGHT,
      e: VGA.white,
      p: VGA.black,
      m: VGA.maroon,
      g: VGA.black,
      t: hat,
      T: hatDeep,
      c: coat,
      C: coatDeep,
    },
    rows: g.map((row) => row.join("")),
  };
}
