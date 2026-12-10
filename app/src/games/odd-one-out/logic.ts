/*
 * Pure Odd One Out rules and art ported from Gaming/odd-one-out.js.
 * No Phaser, no DOM: reused by the scene, the level validator and unit tests.
 */

export type OddAttr = "color" | "size" | "flip" | "shape" | "tilt" | "detail";
export type OddShape = "fish" | "flower" | "bug" | "star" | "rocket";

export interface OddItem {
  shape: OddShape;
  color: string;
  size: number;
  flip: boolean;
  rot: number;
  detail: number;
}

export interface OddRound {
  base: OddShape;
  attr: OddAttr;
  items: OddItem[];
  oddIdx: number;
}

export const BASES: readonly OddShape[] = ["fish", "flower", "bug", "star", "rocket"];
export const COLORS: readonly string[] = [
  "#f97316",
  "#22c55e",
  "#38bdf8",
  "#ec4899",
  "#a78bfa",
  "#facc15",
];
export const ATTRS: readonly OddAttr[] = ["color", "size", "flip", "shape", "tilt", "detail"];
export const FIELDS: readonly (keyof OddItem)[] = ["shape", "color", "size", "flip", "rot", "detail"];
export const ATTR_FIELD: Record<OddAttr, keyof OddItem> = {
  color: "color",
  size: "size",
  flip: "flip",
  shape: "shape",
  tilt: "rot",
  detail: "detail",
};
export const DEFAULT_CELLS = 6;
export const DEFAULT_TURN_MS = 15000;

/** Two columns for the small 4-picture rounds, three for the 6-picture ones. */
export function colsFor(count: number): number {
  return count <= 4 ? 2 : 3;
}

export function attrLabel(attr: OddAttr): string {
  if (attr === "flip") return "Mirror";
  if (attr === "tilt") return "Tilt";
  if (attr === "detail") return "Detail";
  if (attr === "shape") return "Shape";
  if (attr === "size") return "Size";
  return "Color";
}

export function promptFor(attr: OddAttr): string {
  if (attr === "color") return "One picture has a different color - tap it!";
  if (attr === "size") return "One picture is smaller - tap it!";
  if (attr === "flip") return "One picture is mirrored - tap it!";
  if (attr === "shape") return "One picture is a different shape - tap it!";
  if (attr === "tilt") return "One picture is tilted - tap it!";
  return "One picture is missing a detail - tap it!";
}

/* ------------------------------ seeded RNG ------------------------------ */

/** mulberry32 - tiny deterministic seeded PRNG, ported verbatim. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  if (!a) a = 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* --------------------------- round generation --------------------------- */

/** Builds one round; the odd cell differs in exactly `attr`. */
export function buildRound(seed: number, attr: OddAttr, cells = DEFAULT_CELLS): OddRound {
  const rnd = mulberry32(seed);
  const n = Math.max(4, cells || DEFAULT_CELLS);
  const baseIdx = Math.floor(rnd() * BASES.length) % BASES.length;
  const base = BASES[baseIdx] ?? "fish";
  const oddIdx = Math.floor(rnd() * n) % n;
  const colorIdx = Math.floor(rnd() * COLORS.length) % COLORS.length;
  const color = COLORS[colorIdx] ?? "#f97316";
  const items: OddItem[] = [];
  for (let i = 0; i < n; i += 1) {
    items.push({ shape: base, color, size: 1, flip: false, rot: 0, detail: 0 });
  }

  const odd = items[oddIdx];
  if (odd) {
    if (attr === "color") {
      const shift = 1 + (Math.floor(rnd() * (COLORS.length - 1)) % (COLORS.length - 1));
      odd.color = COLORS[(colorIdx + shift) % COLORS.length] ?? color;
    } else if (attr === "size") {
      odd.size = Math.round((0.58 + rnd() * 0.18) * 100) / 100;
    } else if (attr === "flip") {
      odd.flip = true;
    } else if (attr === "shape") {
      const shift = 1 + (Math.floor(rnd() * (BASES.length - 1)) % (BASES.length - 1));
      odd.shape = BASES[(baseIdx + shift) % BASES.length] ?? base;
    } else if (attr === "tilt") {
      const deg = Math.round(20 + rnd() * 18);
      odd.rot = rnd() < 0.5 ? -deg : deg;
    } else {
      odd.detail = 1;
    }
  }

  return { base, attr, items, oddIdx };
}

/**
 * Solvable = all non-odd items identical AND the odd one differs in exactly
 * the round attribute (size must be smaller, tilt must be visible).
 */
export function isSolvable(round: OddRound | null | undefined): boolean {
  if (!round || !Array.isArray(round.items) || round.items.length < 4) return false;
  const idx = round.oddIdx;
  if (!Number.isInteger(idx) || idx < 0 || idx >= round.items.length) return false;
  const field = ATTR_FIELD[round.attr];
  if (!field) return false;
  const others = round.items.filter((_, i) => i !== idx);
  const reference = others[0];
  const odd = round.items[idx];
  if (!reference || !odd) return false;
  if (!others.every((item) => FIELDS.every((key) => item[key] === reference[key]))) return false;
  if (odd[field] === reference[field]) return false;
  if (!FIELDS.every((key) => key === field || odd[key] === reference[key])) return false;
  if (round.attr === "size" && !(odd.size < reference.size)) return false;
  if (round.attr === "tilt" && Math.abs(odd.rot) < 15) return false;
  return true;
}

/** Deterministic generator with validation + retry, ported from the legacy game. */
export function makeRound(seed: number, attr: OddAttr, cells = DEFAULT_CELLS): OddRound {
  const n = Math.max(4, cells || DEFAULT_CELLS);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const round = buildRound((seed + attempt * 0x9e3779b9) >>> 0, attr, n);
    if (isSolvable(round)) return round;
  }

  const items: OddItem[] = [];
  for (let i = 0; i < n; i += 1) {
    items.push({ shape: "fish", color: COLORS[0] ?? "#f97316", size: 1, flip: false, rot: 0, detail: 0 });
  }
  const oddIdx = Math.min(2, n - 1);
  const odd = items[oddIdx];
  if (odd) {
    if (attr === "color") odd.color = COLORS[2] ?? "#38bdf8";
    else if (attr === "size") odd.size = 0.65;
    else if (attr === "flip") odd.flip = true;
    else if (attr === "shape") odd.shape = "star";
    else if (attr === "tilt") odd.rot = 30;
    else odd.detail = 1;
  }
  return { base: "fish", attr, items, oddIdx };
}

/* ------------------------ cute stroke shapes (port) ------------------------ */

function pen(color: string, width: number): string {
  return `fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;
}

function blob(color: string, width: number, opacity: number): string {
  return `fill="${color}" fill-opacity="${opacity}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"`;
}

/*
 * 100x100 box, all left-right asymmetric so mirroring is always visible.
 * detail === 1 removes one detail from the drawing.
 */
export const SHAPES: Record<OddShape, (color: string, detail: number) => string> = {
  fish: (color, detail) =>
    `<path ${blob(color, 5, 0.18)} d="M34 40 L10 32 L17 50 L10 68 L34 60 Z"/>` +
    `<ellipse ${blob(color, 5, 0.12)} cx="58" cy="50" rx="26" ry="18"/>` +
    (detail ? "" : `<circle cx="70" cy="45" r="4.2" fill="${color}"/>`),
  flower: (color, detail) =>
    `<path ${pen(color, 5)} d="M50 47 C47 62 53 76 50 93"/>` +
    (detail ? "" : `<path ${blob(color, 4, 0.2)} d="M52 74 C62 63 77 65 81 77 C72 87 58 84 52 74 Z"/>`) +
    `<circle ${blob(color, 4.5, 0.18)} cx="50" cy="19" r="9.5"/>` +
    `<circle ${blob(color, 4.5, 0.18)} cx="65.2" cy="30.1" r="9.5"/>` +
    `<circle ${blob(color, 4.5, 0.18)} cx="59.4" cy="47.9" r="9.5"/>` +
    `<circle ${blob(color, 4.5, 0.18)} cx="40.6" cy="47.9" r="9.5"/>` +
    `<circle ${blob(color, 4.5, 0.18)} cx="34.8" cy="30.1" r="9.5"/>` +
    `<circle ${blob(color, 4.5, 0.55)} cx="50" cy="35" r="8"/>`,
  bug: (color, detail) =>
    `<path ${pen(color, 4)} d="M43 18 C40 10 34 7 29 9"/>` +
    `<path ${pen(color, 4)} d="M57 18 C60 10 66 7 71 9"/>` +
    `<circle ${blob(color, 5, 0.3)} cx="50" cy="26" r="10"/>` +
    `<ellipse ${blob(color, 5, 0.12)} cx="50" cy="58" rx="23" ry="27"/>` +
    `<path ${pen(color, 3)} d="M50 33 L50 84" opacity=".55"/>` +
    `<circle cx="41" cy="50" r="4.6" fill="${color}"/>` +
    `<circle cx="44" cy="68" r="3.6" fill="${color}"/>` +
    (detail
      ? ""
      : `<circle cx="60" cy="60" r="5.4" fill="${color}"/>` +
        `<circle cx="58" cy="43" r="3.4" fill="${color}"/>`) +
    `<path ${pen(color, 4)} d="M27 48 L17 44 M27 60 L16 60 M28 71 L19 76 M73 48 L83 44 M73 60 L84 60 M72 71 L81 76"/>`,
  star: (color, detail) =>
    (detail ? "" : `<path ${pen(color, 4.5)} d="M86 22 L93 15 M78 10 L83 4"/>`) +
    `<polygon ${blob(color, 5, 0.15)} transform="rotate(16 52 48)" points="52,18 59.4,37.9 80.5,38.7 63.9,51.9 69.6,72.3 52,60.5 34.4,72.3 40.1,51.9 23.5,38.7 44.7,37.9"/>`,
  rocket: (color, detail) =>
    `<g transform="rotate(20 50 52)">` +
    `<path ${pen(color, 4)} d="M44 76 C41 87 46 93 44 98"/>` +
    `<path ${pen(color, 4)} d="M56 76 C59 84 55 89 57 93"/>` +
    `<path ${blob(color, 4, 0.25)} d="M37 54 L24 73 L37 69 Z"/>` +
    `<path ${blob(color, 4, 0.25)} d="M63 54 L76 73 L63 69 Z"/>` +
    `<path ${blob(color, 5, 0.12)} d="M50 6 C58 18 63 33 63 47 L63 60 C63 69 57 73 50 73 C43 73 37 69 37 60 L37 47 C37 33 42 18 50 6 Z"/>` +
    (detail ? "" : `<circle ${pen(color, 4)} cx="50" cy="40" r="7.5"/>`) +
    `</g>`,
};

/** Full SVG markup for one picture (transforms are applied by the renderer). */
export function shapeSvg(item: OddItem): string {
  const draw = SHAPES[item.shape];
  return draw ? draw(item.color, item.detail) : "";
}

/** Stable texture key: shape + color + detail completely determine the drawing. */
export function shapeTextureKey(item: OddItem): string {
  return `odd-shape-${item.shape}-${item.color.replace(/[^0-9a-z]/gi, "")}-${item.detail}`;
}
