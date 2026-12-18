/*
 * GTA sprite banks: 3/4-view billboards for cars, people and trees, plus the
 * pseudo-3D helpers the scene shares. Everything is authored as character
 * grids and baked once into canvas textures by `bakeGtaTextures`; the scene
 * only swaps textures and positions, never rebuilds geometry per frame.
 */
import type Phaser from "phaser";
import { MIX, VGA } from "../../engine/pixel/palette";
import { bitmapTexture } from "../../engine/pixel/sprites";
import { VEHICLES } from "./logic";
import type { CityBuilding, PropKind, VehicleSpec } from "./logic";

export type Dir4 = "n" | "e" | "s" | "w";
export const DIRS: readonly Dir4[] = ["n", "e", "s", "w"];

/** Eight-way facing for people; cars stay on the four cardinal billboards. */
export type Dir8 = "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw";
export const DIRS8: readonly Dir8[] = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];

/** Walk cycle: alternating leg frames around the idle pose. */
export const PED_WALK_FRAMES = [1, 0, 2, 0] as const;

export type PedKind = "civ" | "gang" | "cop" | "player";
export const CIV_VARIANTS = 3;

/* ------------------------------------------------------------------ */
/* Direction helpers                                                   */
/* ------------------------------------------------------------------ */

/** World angle (radians, +y down) to the four billboard facings. */
export function dirFromAngle(ang: number): Dir4 {
  const sector = ((Math.round(ang / (Math.PI / 2)) % 4) + 4) % 4;
  return (["e", "s", "w", "n"] as const)[sector] ?? "e";
}

/** Movement vector to a facing; ties prefer the vertical axis. */
export function dirFromVector(dx: number, dy: number): Dir4 {
  if (Math.abs(dx) > Math.abs(dy)) return dx >= 0 ? "e" : "w";
  return dy >= 0 ? "s" : "n";
}

/** Eight-way facing from a movement vector. */
export function dir8FromVector(dx: number, dy: number): Dir8 {
  if (dx === 0 && dy === 0) return "s";
  const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  const index = ((sector % 8) + 8) % 8;
  return (["e", "se", "s", "sw", "w", "nw", "n", "ne"] as const)[index] ?? "e";
}

/* ------------------------------------------------------------------ */
/* Building projection                                                 */
/* ------------------------------------------------------------------ */

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BuildingProjection {
  /** Extrusion above the footprint, in world pixels. Never more than 24. */
  height: number;
  roof: PixelRect;
  facade: PixelRect;
  /** Painter's-algorithm key: the footprint's south edge. */
  depth: number;
}

/**
 * Deterministic extrusion for a footprint. Height comes from the block
 * coordinates, never from the seeded RNG, so city generation stays untouched.
 */
export function projectBuilding(
  b: Pick<CityBuilding, "x" | "y" | "w" | "h" | "poi">,
): BuildingProjection {
  const hash = Math.abs(Math.floor(b.x / 40) * 7 + Math.floor(b.y / 40) * 13);
  const height = (b.poi ? 20 : 10) + (hash % (b.poi ? 5 : 9));
  return {
    height,
    roof: { x: b.x, y: b.y - height, w: b.w, h: b.h },
    facade: { x: b.x, y: b.y + b.h - height, w: b.w, h: height },
    depth: b.y + b.h,
  };
}

/* ------------------------------------------------------------------ */
/* Character-grid canvas                                               */
/* ------------------------------------------------------------------ */

class Grid {
  readonly w: number;
  readonly h: number;
  private readonly cells: string[][];

  constructor(w: number, h: number) {
    this.w = Math.max(1, Math.round(w));
    this.h = Math.max(1, Math.round(h));
    this.cells = Array.from({ length: this.h }, () =>
      Array.from({ length: this.w }, () => "."),
    );
  }

  set(x: number, y: number, ch: string): void {
    const px = Math.round(x);
    const py = Math.round(y);
    if (px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    const row = this.cells[py];
    if (row) row[px] = ch;
  }

  get(x: number, y: number): string {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return ".";
    return this.cells[y]?.[x] ?? ".";
  }

  rect(x: number, y: number, w: number, h: number, ch: string): void {
    for (let yy = 0; yy < Math.round(h); yy += 1) {
      for (let xx = 0; xx < Math.round(w); xx += 1) this.set(x + xx, y + yy, ch);
    }
  }

  /** Symmetric trapezoid: half-width interpolates from top to bottom. */
  trapezoid(
    cx: number,
    y0: number,
    y1: number,
    halfTop: number,
    halfBottom: number,
    ch: string,
  ): void {
    const span = Math.max(1, y1 - y0);
    for (let y = Math.round(y0); y <= Math.round(y1); y += 1) {
      const t = (y - y0) / span;
      const half = Math.max(1, Math.round(halfTop + (halfBottom - halfTop) * t));
      this.rect(Math.round(cx - half), y, half * 2 + 1, 1, ch);
    }
  }

  rows(): string[] {
    return this.cells.map((row) => row.join(""));
  }
}

function mirrorRows(rows: readonly string[]): string[] {
  return rows.map((row) => Array.from(row).reverse().join(""));
}

/** Per-column top/bottom light: the cheapest honest pseudo-3D shading. */
function shadeColumns(g: Grid): void {
  for (let x = 0; x < g.w; x += 1) {
    let top = -1;
    let bottom = -1;
    for (let y = 0; y < g.h; y += 1) {
      if (g.get(x, y) === ".") continue;
      if (top < 0) top = y;
      bottom = y;
    }
    if (top < 0) continue;
    g.set(x, top, "L");
    if (bottom !== top) g.set(x, bottom, "D");
  }
}

/** Writes a 1px outline into `detail` on empty cells around `body`. */
function outline(body: Grid, detail: Grid, ch: string): void {
  for (let y = 0; y < body.h; y += 1) {
    for (let x = 0; x < body.w; x += 1) {
      if (body.get(x, y) !== ".") continue;
      const near =
        body.get(x - 1, y) !== "." ||
        body.get(x + 1, y) !== "." ||
        body.get(x, y - 1) !== "." ||
        body.get(x, y + 1) !== ".";
      if (near) detail.set(x, y, ch);
    }
  }
}

/** Drops detail pixels of the given chars that fall outside the body mask. */
function pruneTo(detail: Grid, body: Grid, chars: string): void {
  for (let y = 0; y < detail.h; y += 1) {
    for (let x = 0; x < detail.w; x += 1) {
      if (chars.includes(detail.get(x, y)) && body.get(x, y) === ".") detail.set(x, y, ".");
    }
  }
}

/* ------------------------------------------------------------------ */
/* Cars                                                                */
/* ------------------------------------------------------------------ */

export interface CarLayers {
  body: string[];
  detail: string[];
}

const CAR_BODY_PALETTE: Record<string, number> = {
  L: 0xffffff,
  B: 0xdfdfdf,
  D: 0x808080,
};

const CAR_DETAIL_PALETTE: Record<string, number> = {
  K: VGA.black,
  W: MIX.deepNavy,
  w: VGA.navy,
  H: VGA.yellow,
  R: VGA.red,
  G: MIX.inkMuted,
  T: VGA.black,
  t: VGA.gray,
  S: MIX.deepGray,
};

function carShadow(detail: Grid, w: number, bottom: number): void {
  detail.rect(8, bottom - 2, w - 16, 1, "S");
  detail.rect(5, bottom - 1, w - 10, 1, "S");
  detail.rect(7, bottom, w - 14, 1, "S");
}

function carSideGrids(spec: VehicleSpec, dir: "e" | "w"): CarLayers {
  const W = Math.round(spec.w) + 10;
  const H = Math.round(spec.h) + 12;
  const body = new Grid(W, H);
  const detail = new Grid(W, H);

  const tall = spec.id === "van" || spec.id === "truck" ? 4 : 0;
  const hullTop = H - 15;
  const hullH = 7;
  const cabinTop = Math.max(3, hullTop - 8 - tall);
  const cx = W / 2;

  // Hood and trunk ledges, then the hull.
  body.rect(4, hullTop - 2, Math.round(W * 0.2), 2, "B");
  body.rect(W - 4 - Math.round(W * 0.24), hullTop - 2, Math.round(W * 0.24), 2, "B");
  body.rect(3, hullTop, W - 6, hullH, "B");
  body.trapezoid(cx, cabinTop, hullTop, Math.round(W * 0.15), Math.round(W * 0.23), "B");
  if (spec.id === "truck") {
    body.rect(4, cabinTop + 2, Math.round(W * 0.42), hullTop - cabinTop - 2, "B");
  }

  shadeColumns(body);
  outline(body, detail, "K");

  // Glazing.
  detail.trapezoid(cx + W * 0.08, cabinTop + 2, hullTop - 1, W * 0.035, W * 0.06, "W");
  detail.rect(Math.round(cx - W * 0.13), cabinTop + 3, Math.round(W * 0.09), 4, "W");
  detail.rect(Math.round(cx - W * 0.02), cabinTop + 3, Math.round(W * 0.09), 4, "W");
  detail.trapezoid(cx - W * 0.18, cabinTop + 2, hullTop - 1, W * 0.025, W * 0.045, "W");
  pruneTo(detail, body, "W");

  // Wheels sit on the ground line, half outside the hull.
  const wheelY = H - 9;
  const rear = Math.round(W * 0.16);
  const front = W - rear - 7;
  detail.rect(rear, wheelY, 7, 5, "T");
  detail.rect(rear + 2, wheelY + 1, 3, 3, "t");
  detail.rect(front, wheelY, 7, 5, "T");
  detail.rect(front + 2, wheelY + 1, 3, 3, "t");

  // Bumpers and lamps.
  detail.rect(W - 3, hullTop + 2, 2, 4, "G");
  detail.rect(1, hullTop + 2, 2, 4, "G");
  detail.rect(W - 4, hullTop, 2, 3, "H");
  detail.rect(2, hullTop, 2, 3, "R");

  carShadow(detail, W, H - 1);

  const bodyRows = body.rows();
  const detailRows = detail.rows();
  return dir === "e"
    ? { body: bodyRows, detail: detailRows }
    : { body: mirrorRows(bodyRows), detail: mirrorRows(detailRows) };
}

function carFrontGrids(spec: VehicleSpec, dir: "n" | "s"): CarLayers {
  const W = Math.round(spec.h) + 14;
  const H = Math.round(spec.w * 0.62) + 8;
  const body = new Grid(W, H);
  const detail = new Grid(W, H);

  const tall = spec.id === "van" || spec.id === "truck" ? 4 : 0;
  const hullTop = H - 16;
  const hullH = 8;
  const cx = W / 2;
  const cabinTop = Math.max(2, hullTop - 9 - tall);

  body.rect(4, hullTop, W - 8, hullH, "B");
  body.rect(5, hullTop - 2, W - 10, 2, "B");
  body.trapezoid(cx, cabinTop, hullTop - 1, Math.round(W * 0.2), Math.round(W * 0.3), "B");
  body.rect(1, hullTop - 5, 2, 3, "B");
  body.rect(W - 3, hullTop - 5, 2, 3, "B");

  shadeColumns(body);
  outline(body, detail, "K");

  detail.rect(Math.round(W * 0.22), cabinTop + 3, Math.round(W * 0.56), 4, "W");
  pruneTo(detail, body, "W");

  if (dir === "s") {
    detail.rect(cx - 5, H - 9, 10, 3, "G");
    detail.rect(6, H - 10, 3, 2, "H");
    detail.rect(W - 9, H - 10, 3, 2, "H");
  } else {
    detail.rect(cx - 5, H - 9, 10, 2, "G");
    detail.rect(6, H - 10, 3, 2, "R");
    detail.rect(W - 9, H - 10, 3, 2, "R");
  }
  detail.rect(3, H - 8, 3, 4, "T");
  detail.rect(W - 6, H - 8, 3, 4, "T");

  carShadow(detail, W, H - 1);

  return { body: body.rows(), detail: detail.rows() };
}

function motoGrids(spec: VehicleSpec, dir: Dir4): CarLayers {
  const vertical = dir === "n" || dir === "s";
  const W = vertical ? 18 : Math.round(spec.w) + 10;
  const H = vertical ? 24 : 22;
  const body = new Grid(W, H);
  const detail = new Grid(W, H);
  const cx = W / 2;

  if (vertical) {
    body.rect(cx - 2, 10, 4, 8, "B");
    body.rect(cx - 3, 4, 6, 6, "B");
    detail.rect(cx - 1, 3, 3, 3, "H");
    detail.rect(cx - 2, 16, 4, 4, "T");
    detail.rect(cx - 2, 9, 4, 3, "T");
  } else {
    body.rect(6, 12, W - 12, 4, "B");
    body.rect(cx - 3, 6, 6, 6, "B");
    detail.rect(cx - 1, 5, 3, 3, "H");
    detail.rect(4, 13, 4, 4, "T");
    detail.rect(W - 8, 13, 4, 4, "T");
  }
  shadeColumns(body);
  outline(body, detail, "K");
  carShadow(detail, W, H - 1);
  const bodyRows = body.rows();
  const detailRows = detail.rows();
  return dir === "w"
    ? { body: mirrorRows(bodyRows), detail: mirrorRows(detailRows) }
    : { body: bodyRows, detail: detailRows };
}

/** 3/4-view layers for one vehicle type and facing. */
export function carGrids(spec: VehicleSpec, dir: Dir4): CarLayers {
  if (spec.id === "moto") return motoGrids(spec, dir);
  if (dir === "e" || dir === "w") return carSideGrids(spec, dir);
  return carFrontGrids(spec, dir);
}

/* ------------------------------------------------------------------ */
/* People                                                              */
/* ------------------------------------------------------------------ */

const PED_W = 12;
const PED_BODY_H = 12;
const PED_H = 19;

const PED_TORSO_FRONT: readonly string[] = [
  "....hhhh....",
  "...hhhhhh...",
  "...hffffh...",
  "...hffffh...",
  "....ffff....",
  "...jjjjjj...",
  "..jjjjjjjj..",
  "..jjjjjjjj..",
  "..j.jjjj.j..",
  "..s.jjjj.s..",
  "...jjjjjj...",
  "...jjjjjj...",
];

const PED_TORSO_BACK: readonly string[] = [
  "....hhhh....",
  "...hhhhhh...",
  "...hhhhhh...",
  "...hhhhhh...",
  "....hhhh....",
  "...jjjjjj...",
  "..jjjjjjjj..",
  "..jjjjjjjj..",
  "..j.jjjj.j..",
  "..s.jjjj.s..",
  "...jjjjjj...",
  "...jjjjjj...",
];

const PED_TORSO_SIDE: readonly string[] = [
  "....hhhh....",
  "...hhhhhh...",
  "...hhffff...",
  "....hffff...",
  ".....fff....",
  "....jjjjj...",
  "...jjjjjjj..",
  "...jjjjjjj..",
  "...jjjjjj...",
  "...s.jjjj...",
  "....jjjjj...",
  "....jjjjj...",
];

function drawLegs(g: Grid, facing: "e" | "s", frame: number): void {
  const y = PED_BODY_H;
  if (facing === "e") {
    const stride = frame === 1 ? 2 : frame === 2 ? -2 : 0;
    g.rect(4 - stride, y, 2, 4, "p");
    g.rect(4 - stride, y + 4, 2, 1, "b");
    g.rect(7 + stride, y, 2, 4, "p");
    g.rect(7 + stride, y + 4, 2, 1, "b");
    return;
  }
  const liftL = frame === 1 ? 1 : 0;
  const liftR = frame === 2 ? 1 : 0;
  g.rect(4, y, 2, 4 - liftL, "p");
  g.rect(4, y + 4 - liftL, 2, 1, "b");
  g.rect(7, y, 2, 4 - liftR, "p");
  g.rect(7, y + 4 - liftR, 2, 1, "b");
}

/** Wraps the figure in a 1px dark outline so it reads on any ground. */
function outlinePed(g: Grid, ch: string): void {
  const filled = (x: number, y: number): boolean => g.get(x, y) !== ".";
  const marks: Array<[number, number]> = [];
  for (let y = 0; y < g.h; y += 1) {
    for (let x = 0; x < g.w; x += 1) {
      if (g.get(x, y) !== ".") continue;
      if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) {
        marks.push([x, y]);
      }
    }
  }
  for (const [x, y] of marks) g.set(x, y, ch);
}

interface PedPose {
  torso: readonly string[];
  facing: "e" | "s";
  shift: number;
  mirror: boolean;
}

/**
 * Eight facings from three torsos: diagonals are the cardinal pose nudged a
 * pixel sideways, and the west half mirrors the east half.
 */
function pedPose(dir: Dir8): PedPose {
  switch (dir) {
    case "n":
      return { torso: PED_TORSO_BACK, facing: "s", shift: 0, mirror: false };
    case "ne":
      return { torso: PED_TORSO_BACK, facing: "s", shift: 1, mirror: false };
    case "e":
      return { torso: PED_TORSO_SIDE, facing: "e", shift: 0, mirror: false };
    case "se":
      return { torso: PED_TORSO_FRONT, facing: "s", shift: 1, mirror: false };
    case "s":
      return { torso: PED_TORSO_FRONT, facing: "s", shift: 0, mirror: false };
    case "sw":
      return { torso: PED_TORSO_FRONT, facing: "s", shift: 1, mirror: true };
    case "w":
      return { torso: PED_TORSO_SIDE, facing: "e", shift: 0, mirror: true };
    case "nw":
      return { torso: PED_TORSO_BACK, facing: "s", shift: 1, mirror: true };
  }
}

/** Billboard rows for a person facing `dir` at walk `frame` (0 = idle). */
export function pedGrids(dir: Dir8, frame: number): string[] {
  const pose = pedPose(dir);
  const grid = new Grid(PED_W, PED_H);
  pose.torso.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x] ?? ".";
      if (ch !== ".") grid.set(x + pose.shift, y, ch);
    }
  });
  drawLegs(grid, pose.facing, frame);
  outlinePed(grid, "o");
  grid.rect(2, PED_H - 2, 8, 1, "d");
  grid.rect(1, PED_H - 1, 10, 1, "d");
  const rows = grid.rows();
  return pose.mirror ? mirrorRows(rows) : rows;
}

const CIV_JACKETS = [VGA.teal, VGA.yellow, VGA.silver] as const;
const CIV_PANTS = [VGA.navy, MIX.inkMuted, VGA.maroon] as const;

export function pedPalette(kind: PedKind, variant: number): Record<string, number> {
  const skin = MIX.brownLight;
  const base: Record<string, number> = {
    f: skin,
    s: skin,
    b: VGA.black,
    d: MIX.deepGray,
    o: VGA.black,
  };
  switch (kind) {
    case "cop":
      return { ...base, h: VGA.navy, j: VGA.blue, p: VGA.navy };
    case "gang":
      return { ...base, h: VGA.red, j: MIX.brown, p: VGA.black };
    case "player":
      return { ...base, h: MIX.brown, j: VGA.cyan, p: VGA.navy };
    default: {
      const index = variant % CIV_VARIANTS;
      return {
        ...base,
        h: MIX.brown,
        j: CIV_JACKETS[index] ?? VGA.silver,
        p: CIV_PANTS[index] ?? VGA.navy,
      };
    }
  }
}

/** Checker silhouette used when a building hides the player. */
export const PLAYER_GHOST_PALETTE: Record<string, number> = {
  h: VGA.white,
  f: VGA.white,
  j: VGA.cyan,
  s: VGA.white,
  p: VGA.cyan,
  b: VGA.white,
};

/* ------------------------------------------------------------------ */
/* Trees                                                               */
/* ------------------------------------------------------------------ */

const TREE_ROWS: readonly (readonly string[])[] = [
  [
    "....gggg....",
    "...gggggg...",
    "..gggGGggg..",
    "..ggGGGGgg..",
    "..gggGGggg..",
    "..gggggggg..",
    "...gggggg...",
    "....tttt....",
    "....tttt....",
    "....tttt....",
    "...dddddd...",
    "..dddddddd..",
  ],
  [
    ".....gg.....",
    "....gggg....",
    "...ggGGgg...",
    "..gggGGggg..",
    "..ggGGGGgg..",
    "...ggGGgg...",
    "....gggg....",
    ".....tt.....",
    ".....tt.....",
    ".....tt.....",
    "....dddd....",
    "...dddddd...",
  ],
];

const TREE_PALETTE: Record<string, number> = {
  g: MIX.deepGreen,
  G: VGA.green,
  t: MIX.brown,
  d: MIX.deepGray,
};

/* ------------------------------------------------------------------ */
/* Traffic lights                                                      */
/* ------------------------------------------------------------------ */

const LIGHT_PALETTE: Record<string, number> = {
  k: VGA.black,
  R: VGA.red,
  r: MIX.deepMaroon,
  G: VGA.lime,
  g: MIX.deepGreen,
  y: MIX.deepOlive,
  p: VGA.gray,
};

function lightRows(nsGreen: boolean): string[] {
  return [
    "......",
    ".kkkk.",
    nsGreen ? ".krrk." : ".kRRk.",
    ".kyyk.",
    nsGreen ? ".kGGk." : ".kggk.",
    ".kkkk.",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
  ];
}

export function lightTextureKey(phase: "ns" | "ew"): string {
  return `gta:light:${phase}`;
}

/* ------------------------------------------------------------------ */
/* Street props                                                        */
/* ------------------------------------------------------------------ */

const PROP_ROWS: Record<PropKind, readonly string[]> = {
  lamp: [
    "..LL..",
    "..LL..",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
    "..pp..",
  ],
  hydrant: ["..rr..", ".rrrr.", "..rr..", ".rrrr.", "..rr..", ".rrrr.", "...d.."],
  bin: [".gggg.", ".gggg.", ".gGGg.", ".gGGg.", ".gggg.", ".dddd."],
  booth: [
    "..bbbb..",
    "..bwwb..",
    "..bwwb..",
    "..bwwb..",
    "..bbbb..",
    "..bbbb..",
    "..bbbb..",
    "..bbbb..",
  ],
  news: [".yyyyyy.", ".ywwwwy.", ".ywyywy.", ".ywwwwy.", ".yyyyyy.", "..dddd.."],
  fountain: ["....wwwwww....", "..wwCCCCCCww..", ".wCCCCWCCCCCw.", ".wCCCCCCCCCCw.", "..wwCCCCCCww..", "....wwwwww...."],
};

const PROP_PALETTES: Record<PropKind, Record<string, number>> = {
  lamp: { L: VGA.yellow, p: VGA.gray },
  hydrant: { r: VGA.red, d: MIX.deepGray },
  bin: { g: MIX.deepGreen, G: VGA.green, d: MIX.deepGray },
  booth: { b: VGA.navy, w: VGA.cyan },
  news: { y: VGA.yellow, w: VGA.white, d: MIX.deepGray },
  fountain: { w: VGA.silver, C: VGA.cyan, W: VGA.white },
};

export const PROP_KINDS: readonly PropKind[] = ["lamp", "hydrant", "bin", "booth", "news", "fountain"];

export function propTextureKey(kind: PropKind): string {
  return `gta:prop:${kind}`;
}

/* ------------------------------------------------------------------ */
/* Texture keys and baking                                             */
/* ------------------------------------------------------------------ */

export function carTextureKey(id: string, dir: Dir4, layer: "body" | "detail"): string {
  return `gta:car:${id}:${dir}:${layer}`;
}

export function pedTextureKey(kind: PedKind, variant: number, dir: Dir8, frame: number): string {
  return `gta:ped:${kind}:${variant}:${dir}:${frame}`;
}

export function treeTextureKey(variant: number): string {
  return `gta:tree:${variant}`;
}

const PED_KINDS: readonly PedKind[] = ["civ", "gang", "cop", "player"];

function variantsFor(kind: PedKind): number {
  return kind === "civ" ? CIV_VARIANTS : 1;
}

/** Bakes every sprite texture once; safe to call on every scene create. */
export function bakeGtaTextures(scene: Phaser.Scene): void {
  for (const spec of VEHICLES) {
    for (const dir of DIRS) {
      const layers = carGrids(spec, dir);
      bitmapTexture(scene, carTextureKey(spec.id, dir, "body"), {
        palette: CAR_BODY_PALETTE,
        rows: layers.body,
      });
      bitmapTexture(scene, carTextureKey(spec.id, dir, "detail"), {
        palette: CAR_DETAIL_PALETTE,
        rows: layers.detail,
      });
    }
  }
  for (const kind of PED_KINDS) {
    for (let variant = 0; variant < variantsFor(kind); variant += 1) {
      for (const dir of DIRS8) {
        for (let frame = 0; frame < 3; frame += 1) {
          bitmapTexture(scene, pedTextureKey(kind, variant, dir, frame), {
            palette: pedPalette(kind, variant),
            rows: pedGrids(dir, frame),
          });
        }
      }
    }
  }
  TREE_ROWS.forEach((rows, variant) => {
    bitmapTexture(scene, treeTextureKey(variant), { palette: TREE_PALETTE, rows });
  });
  for (const phase of ["ns", "ew"] as const) {
    bitmapTexture(scene, lightTextureKey(phase), {
      palette: LIGHT_PALETTE,
      rows: lightRows(phase === "ns"),
    });
  }
  for (const kind of PROP_KINDS) {
    bitmapTexture(scene, propTextureKey(kind), {
      palette: PROP_PALETTES[kind],
      rows: PROP_ROWS[kind],
    });
  }
}

/* ------------------------------------------------------------------ */
/* Stamping                                                            */
/* ------------------------------------------------------------------ */

/**
 * Draws a character-grid sprite as a checkerboard silhouette, bottom-anchored
 * at `x`/`y`. Used for the player ghost when a roof covers them.
 */
export function stampDither(
  g: Phaser.GameObjects.Graphics,
  rows: readonly string[],
  palette: Record<string, number>,
  x: number,
  y: number,
): void {
  const height = rows.length;
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (width === 0 || height === 0) return;
  const ox = Math.round(x - width / 2);
  const oy = Math.round(y - height);
  for (let ry = 0; ry < height; ry += 1) {
    const row = rows[ry] ?? "";
    for (let rx = 0; rx < row.length; rx += 1) {
      if ((rx + ry) % 2 !== 0) continue;
      const color = palette[row[rx] ?? ""];
      if (color === undefined) continue;
      g.fillStyle(color, 1);
      g.fillRect(ox + rx, oy + ry, 1, 1);
    }
  }
}
