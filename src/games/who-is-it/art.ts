/*
 * Procedural 16x16 pixel portraits for Who Is It?. Pure character-grid data -
 * no Phaser here; scene.ts bakes each face into a texture with the shared
 * pixel kit so the suspects stay chunky at every card size.
 */
import type { BitmapSpec } from "../../engine/pixel";
import type { Character, HairColor, SkinTone } from "./logic";

const SIZE = 16;

const SKIN: Record<SkinTone, { base: number; shade: number }> = {
  light: { base: 0xf0c8a0, shade: 0xc89870 },
  medium: { base: 0xc08050, shade: 0x905830 },
  dark: { base: 0x805030, shade: 0x502810 },
};

const HAIR: Record<HairColor, number> = {
  black: 0x202020,
  brown: 0x5a3018,
  blonde: 0xd8b048,
  red: 0xb04020,
  white: 0xd8d8d8,
  none: 0x909090,
};

const SHIRTS = [0xc03030, 0x3050c0, 0x208040, 0xc08020, 0x8040a0, 0xc04080, 0x208080, 0xc06020];
const HATS = [0xc02020, 0x2040c0, 0x208040, 0x8040a0];
const HAT_BANDS = [0x801010, 0x102080, 0x105020, 0x502060];
const IRIS = [0x202040, 0x203020, 0x402010, 0x202060];

function grid(): string[][] {
  return Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => "."));
}

function put(g: string[][], x: number, y: number, ch: string): void {
  if (x < 0 || x >= SIZE) return;
  const row = g[y];
  if (row) row[x] = ch;
}

function span(g: string[][], y: number, x0: number, x1: number, ch: string): void {
  for (let x = x0; x <= x1; x += 1) put(g, x, y, ch);
}

function lighten(color: number): number {
  const r = Math.min(255, ((color >> 16) & 0xff) + 48);
  const g = Math.min(255, ((color >> 8) & 0xff) + 48);
  const b = Math.min(255, (color & 0xff) + 48);
  return (r << 16) | (g << 8) | b;
}

function darken(color: number): number {
  const r = Math.max(0, ((color >> 16) & 0xff) - 48);
  const g = Math.max(0, ((color >> 8) & 0xff) - 48);
  const b = Math.max(0, (color & 0xff) - 48);
  return (r << 16) | (g << 8) | b;
}

function paintHead(g: string[][]): void {
  const rows: ReadonlyArray<readonly [number, number, number]> = [
    [2, 4, 11],
    [3, 3, 12],
    [4, 2, 13],
    [5, 2, 13],
    [6, 2, 13],
    [7, 2, 13],
    [8, 2, 13],
    [9, 2, 13],
    [10, 3, 12],
    [11, 4, 11],
    [12, 5, 10],
    [13, 5, 10],
  ];
  for (const [y, x0, x1] of rows) span(g, y, x0, x1, "s");
  // Nose and jaw shading keep the face readable at 2x.
  put(g, 7, 8, "S");
  put(g, 8, 8, "S");
  put(g, 7, 9, "S");
  put(g, 6, 12, "S");
  put(g, 9, 12, "S");
}

function paintEyes(g: string[][], female: boolean): void {
  for (const eyeX of [4, 10]) {
    put(g, eyeX, 6, "e");
    put(g, eyeX + 1, 6, "e");
    put(g, eyeX, 7, "e");
    put(g, eyeX + 1, 7, "p");
  }
  if (female) {
    put(g, 3, 5, "g");
    put(g, 12, 5, "g");
  }
}

function paintMouth(g: string[][], female: boolean): void {
  span(g, 10, 5, 10, female ? "l" : "m");
}

function paintHair(g: string[][], style: Character["style"]): void {
  if (style === "bald") return;
  if (style === "curly") {
    span(g, 1, 4, 11, "h");
    span(g, 2, 3, 12, "h");
    span(g, 3, 2, 13, "h");
    put(g, 5, 0, "h");
    put(g, 6, 0, "h");
    put(g, 9, 0, "h");
    put(g, 10, 0, "h");
    put(g, 2, 2, "h");
    put(g, 1, 3, "h");
    put(g, 1, 4, "h");
    put(g, 1, 5, "h");
    put(g, 13, 2, "h");
    put(g, 14, 3, "h");
    put(g, 14, 4, "h");
    put(g, 14, 5, "h");
    return;
  }
  span(g, 1, 5, 10, "h");
  span(g, 2, 4, 11, "h");
  span(g, 3, 3, 12, "h");
  put(g, 3, 4, "h");
  put(g, 12, 4, "h");
  put(g, 2, 5, "h");
  put(g, 13, 5, "h");
  put(g, 6, 2, "H");
  put(g, 7, 2, "H");
  if (style === "long") {
    for (let y = 6; y <= 11; y += 1) {
      put(g, 2, y, "h");
      put(g, 13, y, "h");
    }
    put(g, 3, 12, "h");
    put(g, 12, 12, "h");
    put(g, 4, 13, "h");
    put(g, 11, 13, "h");
  }
}

function paintHat(g: string[][], type: NonNullable<Character["hatType"]>): void {
  if (type === "cap") {
    span(g, 1, 5, 10, "t");
    span(g, 2, 4, 11, "t");
    span(g, 3, 4, 11, "T");
    span(g, 4, 3, 12, "t");
    return;
  }
  span(g, 0, 5, 10, "t");
  span(g, 1, 4, 11, "t");
  span(g, 2, 4, 11, "t");
  span(g, 3, 4, 11, "t");
  span(g, 4, 4, 11, "T");
}

function paintFacialHair(g: string[][], facial: Character["facial"]): void {
  if (facial === "mustache" || facial === "beard") span(g, 9, 5, 10, "b");
  if (facial !== "beard") return;
  put(g, 3, 10, "b");
  put(g, 4, 10, "b");
  put(g, 11, 10, "b");
  put(g, 12, 10, "b");
  span(g, 11, 4, 11, "b");
  span(g, 12, 5, 10, "b");
  put(g, 6, 13, "b");
  put(g, 9, 13, "b");
}

function paintGlasses(g: string[][]): void {
  for (const x of [3, 6, 9, 12]) {
    put(g, x, 6, "g");
    put(g, x, 7, "g");
  }
  put(g, 7, 6, "g");
  put(g, 8, 6, "g");
}

function paintAccessories(g: string[][], character: Character, female: boolean): void {
  if (character.earrings) {
    put(g, 1, 8, "r");
    put(g, 14, 8, "r");
  }
  if (female) {
    put(g, 3, 8, "k");
    put(g, 12, 8, "k");
  }
}

function paintShirt(g: string[][]): void {
  span(g, 14, 4, 11, "c");
  span(g, 15, 3, 12, "c");
  put(g, 7, 15, "C");
  put(g, 8, 15, "C");
}

/** Deterministic chunky portrait for one suspect, as a character grid. */
export function faceBitmap(character: Character): BitmapSpec {
  const g = grid();
  const female = character.gender === "f";
  const skin = SKIN[character.skin];
  const hair = HAIR[character.hair];
  const shirt = SHIRTS[character.id % SHIRTS.length] ?? SHIRTS[0] ?? 0x3050c0;
  const hat = HATS[character.id % HATS.length] ?? HATS[0] ?? 0xc02020;
  const hatBand = HAT_BANDS[character.id % HAT_BANDS.length] ?? HAT_BANDS[0] ?? 0x801010;
  const iris = IRIS[character.id % IRIS.length] ?? IRIS[0] ?? 0x202040;

  paintHead(g);
  paintHair(g, character.style);
  paintEyes(g, female);
  paintMouth(g, female);
  paintFacialHair(g, character.facial);
  if (character.glasses) paintGlasses(g);
  if (character.hat && character.hatType) paintHat(g, character.hatType);
  paintAccessories(g, character, female);
  paintShirt(g);

  return {
    palette: {
      s: skin.base,
      S: skin.shade,
      h: hair,
      H: lighten(hair),
      b: hair,
      e: 0xffffff,
      p: iris,
      m: female ? 0xc04060 : 0x802020,
      l: 0xc04060,
      g: 0x202020,
      t: hat,
      T: hatBand,
      r: 0xf0c020,
      c: shirt,
      C: darken(shirt),
      k: 0xd08080,
    },
    rows: g.map((row) => row.join("")),
  };
}
