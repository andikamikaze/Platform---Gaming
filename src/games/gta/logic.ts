/**
 * GTA - pure rules, city generation and mission simulation.
 *
 * Ported from the legacy `Gaming/mini-gta.js` (MGP registrar build). This file
 * is headless: no Phaser, no DOM, no storage. Everything the scene needs lives
 * on `GtaState` as plain serialisable data, and every random choice goes through
 * the seeded mulberry32 cursor so a run is deterministic for a given seed.
 */

import { MAP_RLE, MAP_VISUAL } from "./map-visual";

/* ------------------------------------------------------------------ */
/* Map constants                                                      */
/* ------------------------------------------------------------------ */

export const T = 40;
export const MW = 960;
export const MH = 672;
export const WW = MW * T;
export const WH = MH * T;
export const CAMW = 480;
export const CAMH = 280;
export const CAMPAIGN_TOTAL = 100;

/**
 * Zoom step for the camera: nearest whole step, with hysteresis so small
 * layout changes (HUD drawer, touch pad) never flip the view back and forth.
 */
export function pickZoom(raw: number, current: number | null): number {
  const target = clamp(Math.round(raw), 1, 2);
  if (current === null) return target;
  const now = clamp(Math.round(current), 1, 2);
  if (now === target) return now;
  const mid = (now + target) / 2;
  return target > now ? (raw >= mid + 0.08 ? target : now) : raw <= mid - 0.08 ? target : now;
}

/** Ground/collision raster resolution: 10 world px per cell (240 x 168). */
export const CELL = 10;
export const CW = WW / CELL;
export const CH = WH / CELL;

/** Raster cell kinds. Values match the legacy tileAt() codes (water = 4). */
const C_ROAD = 0;
const C_OPEN = 1;
const C_BUILDING = 2;
const C_PARK = 3;
const C_WATER = 4;

/** Public names for the raster cell kinds stored in `City.cells`. */
export const CITY_CELL = {
  road: C_ROAD,
  open: C_OPEN,
  building: C_BUILDING,
  park: C_PARK,
  water: C_WATER,
} as const;

export interface DistrictStyle {
  readonly name: string;
  readonly g: string;
  readonly bc: string;
  readonly bo: string;
}

export const DISTRICTS: readonly DistrictStyle[] = [
  { name: "Industrial", g: "#4a4a41", bc: "#57534e", bo: "#8a7d70" },
  { name: "Downtown", g: "#46474f", bc: "#3b4a63", bo: "#66779a" },
  { name: "Residential", g: "#43503f", bc: "#6b4f3a", bo: "#9c7a5b" },
];

/* ------------------------------------------------------------------ */
/* Small math helpers                                                 */
/* ------------------------------------------------------------------ */

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

export function districtOf(y: number): number {
  return y < WH * 0.31 ? 0 : y < WH * 0.6 ? 1 : 2;
}

export function copCount(wanted: number): number {
  return COPS_PER[clamp(wanted, 0, 5)] ?? 0;
}

export function fareCalc(distance: number): number {
  return clamp(40 + Math.floor(distance / 25), 40, 220);
}

export function raceReward(place: number): number {
  return [0, 450, 150, 60][place] || 60;
}

export function wantedFromHeat(heat: number): number {
  return heat >= 100 ? 5 : heat >= 75 ? 4 : heat >= 50 ? 3 : heat >= 25 ? 2 : heat >= 10 ? 1 : 0;
}

/* ------------------------------------------------------------------ */
/* Seeded RNG (mulberry32, same sequence as the legacy `rng`)          */
/* ------------------------------------------------------------------ */

export interface RandomSource {
  rs: number;
}

/** One deterministic mulberry32 step; mutates the cursor like the legacy `rand`. */
export function rand(source: RandomSource): number {
  source.rs = (source.rs + 0x6d2b79f5) >>> 0;
  let t = source.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Standalone seeded RNG (used by the city and by level generation). */
export function mulberry32(seed: number): () => number {
  const source: RandomSource = { rs: seed >>> 0 };
  return () => rand(source);
}

/* ------------------------------------------------------------------ */
/* City                                                               */
/* ------------------------------------------------------------------ */

/** Static shop identity. Position is chosen per generated city. */
export interface PoiDef {
  readonly label: string;
  readonly c: string;
  /** District preference: 0 industrial, 1 downtown, 2 residential. */
  readonly zone: 0 | 1 | 2;
}

/** A placed point of interest: shop identity plus its building and door. */
export interface Poi extends PoiDef {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly door: readonly [number, number];
  readonly dx: number;
  readonly dy: number;
  readonly cx: number;
  readonly cy: number;
}

export const POI_DEFS = {
  bar: { label: "VINNIE'S BAR", c: "#a16207", zone: 1 },
  bank: { label: "GRAND BANK", c: "#0e7490", zone: 1 },
  pd: { label: "POLICE", c: "#1d4ed8", zone: 1 },
  ammo: { label: "AMMO DEPOT", c: "#b45309", zone: 0 },
  wheels: { label: "WHEELS", c: "#7c3aed", zone: 0 },
  ware: { label: "WAREHOUSE", c: "#9a3412", zone: 0 },
  docks: { label: "DOCKS", c: "#155e75", zone: 0 },
  garage: { label: "GARAGE", c: "#4d7c0f", zone: 2 },
  mart: { label: "24-7 MART", c: "#be185d", zone: 2 },
  safe: { label: "SAFEHOUSE", c: "#334155", zone: 2 },
  depot: { label: "DEPOT", c: "#0f766e", zone: 2 },
} as const satisfies Record<string, PoiDef>;

export type PoiId = keyof typeof POI_DEFS;

export interface CityBuilding {
  x: number;
  y: number;
  w: number;
  h: number;
  c: string;
  bo?: string;
  label?: string;
  park?: boolean;
  poi?: string;
}

export interface StreetNode {
  readonly x: number;
  readonly y: number;
}

/** A road centreline between two nodes. */
export interface RoadEdge {
  readonly a: number;
  readonly b: number;
  readonly width: number;
  readonly arterial: boolean;
}

export interface ParkedCar {
  readonly x: number;
  readonly y: number;
  readonly ang: number;
}

/** A road span over water, rendered with railings and pillars. */
export interface Bridge {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly width: number;
}

export interface CityTree {
  readonly x: number;
  readonly y: number;
  readonly variant: number;
}

export type PropKind = "lamp" | "hydrant" | "bin" | "booth" | "news" | "fountain";

/** Street furniture standing on the sidewalk. */
export interface CityProp {
  readonly x: number;
  readonly y: number;
  readonly kind: PropKind;
}

export interface City {
  /** 10px raster: 0 road, 1 open/sidewalk, 2 building, 3 park, 4 water. */
  readonly cells: Uint8Array;
  readonly nodes: StreetNode[];
  readonly roads: RoadEdge[];
  /** Road edge indices touching each node. */
  readonly nodeRoads: number[][];
  readonly buildings: CityBuilding[];
  readonly pois: Record<string, Poi>;
  /** Node indices that carry a traffic light. */
  readonly lights: number[];
  readonly trees: CityTree[];
  readonly props: CityProp[];
  /** Road spans over water between islands. */
  readonly bridges: Bridge[];
  /** Airport apron centre, where the player arrives in the city. */
  readonly airport: { x: number; y: number };
  /** Surfaced parking lots inside blocks. */
  readonly lots: Array<{ x: number; y: number; w: number; h: number }>;
  readonly parking: ParkedCar[];
  readonly cash: Array<{ x: number; y: number }>;
}

export function poiOf(city: City, id: string): Poi | null {
  return city.pois[id] ?? null;
}

/**
 * Which layers the city generator builds. Flip these while rebuilding the map
 * from a blank canvas; tests and gameplay always use FULL_CITY.
 */
export interface CityLayers {
  roads: boolean;
  buildings: boolean;
  vehicles: boolean;
  props: boolean;
}

export const FULL_CITY: CityLayers = { roads: true, buildings: true, vehicles: true, props: true };
export const EMPTY_CITY: CityLayers = { roads: false, buildings: false, vehicles: false, props: false };

/** Current stage: roads, vehicles and the building design. */
export const CITY_LAYERS: CityLayers = { roads: true, buildings: true, vehicles: true, props: false };

/** Ground kind at a world point: 0 road, 1 open, 2 building, 3 park, 4 water. */
export function cellAt(city: City, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= WW || y >= WH) return C_BUILDING;
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  return city.cells[cy * CW + cx] ?? C_BUILDING;
}

/** Legacy tile probe (40px cells), kept for spawn code and tests. */
export function tileAt(city: City, c: number, r: number): number {
  const value = cellAt(city, c * T + T / 2, r * T + T / 2);
  return value === C_WATER ? C_BUILDING : value;
}

export function solid(city: City, x: number, y: number): boolean {
  const value = cellAt(city, x, y);
  return value === C_BUILDING || value === C_WATER;
}

function rawCell(cells: Uint8Array, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= WW || y >= WH) return C_BUILDING;
  return cells[Math.floor(y / CELL) * CW + Math.floor(x / CELL)] ?? C_BUILDING;
}

/** Nearest non-solid point with the requested clearance, spiralling outwards. */
export function openSpot(city: City, x: number, y: number, clearance = 0): Vec {
  const clear = (px: number, py: number): boolean => {
    if (solid(city, px, py)) return false;
    if (clearance <= 0) return true;
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      if (solid(city, px + Math.cos(angle) * clearance, py + Math.sin(angle) * clearance)) return false;
    }
    return true;
  };
  if (clear(x, y)) return { x, y };
  for (let ring = 1; ring <= 24; ring += 1) {
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const nx = clamp(x + Math.cos(angle) * ring * 16, 16, WW - 16);
      const ny = clamp(y + Math.sin(angle) * ring * 16, 16, WH - 16);
      if (clear(nx, ny)) return { x: nx, y: ny };
    }
  }
  return { x: WW / 2, y: WH / 2 };
}

/** Decodes the converted reference map into palette indices (480 x 336). */
export function decodeMapVisual(): { indices: Uint8Array; width: number; height: number } {
  const width = MAP_VISUAL.width;
  const height = MAP_VISUAL.height;
  const indices = new Uint8Array(width * height);
  let index = 0;
  let count = "";
  for (const ch of MAP_RLE) {
    if (ch >= "0" && ch <= "9") {
      count += ch;
      continue;
    }
    const run = Number(count || "1");
    count = "";
    const value = ch.charCodeAt(0) - 97;
    for (let i = 0; i < run && index < indices.length; i += 1) indices[index++] = value;
  }
  return { indices, width, height };
}

/**
 * Derives a drivable street graph from a road mask: maximal road runs are
 * split at the centre of each crossing so junctions become shared nodes.
 */
function graphFromCells(
  mask: Uint8Array,
  width: number,
  height: number,
  cellPx: number,
): {
  nodes: StreetNode[];
  roads: RoadEdge[];
  nodeRoads: number[][];
} {
  const nodes: StreetNode[] = [];
  const roads: RoadEdge[] = [];
  const nodeRoads: number[][] = [];
  const buckets = new Map<string, number[]>();

  const nodeAt = (wx: number, wy: number): number => {
    const bx = Math.floor(wx / 25);
    const by = Math.floor(wy / 25);
    for (let oy = -1; oy <= 1; oy += 1) {
      for (let ox = -1; ox <= 1; ox += 1) {
        const bucket = buckets.get(`${bx + ox}:${by + oy}`);
        if (!bucket) continue;
        for (const id of bucket) {
          const n = nodes[id];
          if (n && Math.hypot(n.x - wx, n.y - wy) <= 25) return id;
        }
      }
    }
    const id = nodes.length;
    nodes.push({ x: wx, y: wy });
    nodeRoads.push([]);
    const key = `${bx}:${by}`;
    const bucket = buckets.get(key) ?? [];
    bucket.push(id);
    buckets.set(key, bucket);
    return id;
  };

  const isRoad = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < width && y < height && mask[y * width + x] === 1;

  const addRun = (x0: number, y0: number, x1: number, y1: number): void => {
    if (Math.abs(x1 - x0) + Math.abs(y1 - y0) < cellPx) return;
    const a = nodeAt(x0, y0);
    const b = nodeAt(x1, y1);
    if (a === b) return;
    const id = roads.length;
    roads.push({ a, b, width: cellPx, arterial: false });
    nodeRoads[a]?.push(id);
    nodeRoads[b]?.push(id);
  };

  const emit = (from: number, to: number, fixed: number, horizontal: boolean): void => {
    const crossingAt = (i: number): boolean =>
      horizontal
        ? isRoad(i, fixed - 1) || isRoad(i, fixed + 1)
        : isRoad(fixed - 1, i) || isRoad(fixed + 1, i);
    const point = (i: number, j: number): [number, number] =>
      horizontal ? [i * cellPx, j * cellPx] : [j * cellPx, i * cellPx];
    let start = from;
    let i = from;
    while (i < to) {
      if (!crossingAt(i)) {
        i += 1;
        continue;
      }
      let end = i;
      while (end < to && crossingAt(end)) end += 1;
      const mid = (i + end) >> 1;
      const [ax, ay] = point(start, fixed);
      const [bx2, by2] = point(mid, fixed);
      addRun(ax, ay, bx2, by2);
      start = mid;
      i = end;
    }
    const [cx2, cy2] = point(start, fixed);
    const [dx2, dy2] = point(to, fixed);
    addRun(cx2, cy2, dx2, dy2);
  };

  for (let y = 0; y < height; y += 1) {
    let start = -1;
    for (let x = 0; x <= width; x += 1) {
      const road = x < width && isRoad(x, y);
      if (road && start < 0) start = x;
      if (road) continue;
      if (start >= 0) emit(start, x, y, true);
      start = -1;
    }
  }
  for (let x = 0; x < width; x += 1) {
    let start = -1;
    for (let y = 0; y <= height; y += 1) {
      const road = y < height && isRoad(x, y);
      if (road && start < 0) start = y;
      if (road) continue;
      if (start >= 0) emit(start, y, x, false);
      start = -1;
    }
  }
  return { nodes, roads, nodeRoads };
}

/** Zhang-Suen thinning: reduces a binary mask to 1-cell centre lines. */
function thinMask(mask: Uint8Array, width: number, height: number): Uint8Array {
  const grid = Uint8Array.from(mask);
  const at = (x: number, y: number): number =>
    x >= 0 && y >= 0 && x < width && y < height ? (grid[y * width + x] ?? 0) : 0;
  let changed = true;
  let pass = 0;
  while (changed && pass < 60) {
    changed = false;
    for (let step = 0; step < 2; step += 1) {
      const remove: number[] = [];
      for (let y = 1; y < height - 1; y += 1) {
        for (let x = 1; x < width - 1; x += 1) {
          if (!grid[y * width + x]) continue;
          const p2 = at(x, y - 1);
          const p3 = at(x + 1, y - 1);
          const p4 = at(x + 1, y);
          const p5 = at(x + 1, y + 1);
          const p6 = at(x, y + 1);
          const p7 = at(x - 1, y + 1);
          const p8 = at(x - 1, y);
          const p9 = at(x - 1, y - 1);
          const seq = [p2, p3, p4, p5, p6, p7, p8, p9, p2];
          const neighbours = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          let transitions = 0;
          for (let k = 0; k < 8; k += 1) {
            if ((seq[k] ?? 0) === 0 && (seq[k + 1] ?? 0) === 1) transitions += 1;
          }
          if (neighbours < 2 || neighbours > 6 || transitions !== 1) continue;
          if (step === 0) {
            if (p2 * p4 * p6 !== 0 || p4 * p6 * p8 !== 0) continue;
          } else if (p2 * p4 * p8 !== 0 || p2 * p6 * p8 !== 0) {
            continue;
          }
          remove.push(y * width + x);
        }
      }
      for (const index of remove) {
        grid[index] = 0;
        changed = true;
      }
    }
    pass += 1;
  }
  return grid;
}

/** Trims dangling skeleton ends so thinning spurs do not become streets. */
function pruneMask(mask: Uint8Array, width: number, height: number, rounds: number): void {
  for (let round = 0; round < rounds; round += 1) {
    const remove: number[] = [];
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        if (!mask[y * width + x]) continue;
        let neighbours = 0;
        for (let oy = -1; oy <= 1; oy += 1) {
          for (let ox = -1; ox <= 1; ox += 1) {
            if (ox === 0 && oy === 0) continue;
            if (mask[(y + oy) * width + x + ox]) neighbours += 1;
          }
        }
        if (neighbours <= 1) remove.push(y * width + x);
      }
    }
    for (const index of remove) mask[index] = 0;
  }
}

let cachedStreetMask: Uint8Array | null = null;

/**
 * Street centre lines from the reference map's road pattern: thin the road
 * mask to one cell and trim spurs. Cached because the map is constant.
 */
function streetMask(): Uint8Array {
  if (cachedStreetMask) return cachedStreetMask;
  const visual = decodeMapVisual();
  const roadSet = new Set<number>(MAP_VISUAL.roads);
  const mask = new Uint8Array(visual.width * visual.height);
  for (let i = 0; i < mask.length; i += 1) {
    mask[i] = roadSet.has(visual.indices[i] ?? 0) ? 1 : 0;
  }
  const thinned = thinMask(mask, visual.width, visual.height);
  pruneMask(thinned, visual.width, visual.height, 3);
  cachedStreetMask = thinned;
  return thinned;
}

let cachedAirport: { x: number; y: number } | null = null;

/**
 * Airport apron centre: centroid of the largest runway-coloured region.
 * Cached because the reference map is constant.
 */
function findAirport(): { x: number; y: number } {
  if (cachedAirport) return cachedAirport;
  const visual = decodeMapVisual();
  const sand = new Set<number>();
  MAP_VISUAL.palette.forEach((hexColor, index) => {
    if (hexColor === "#bbaa88") sand.add(index);
  });
  const seen = new Uint8Array(visual.width * visual.height);
  let best = { area: 0, x: WW / 2, y: WH / 2 };
  for (let start = 0; start < seen.length; start += 1) {
    if (seen[start] || !sand.has(visual.indices[start] ?? 0)) continue;
    const stack = [start];
    seen[start] = 1;
    let area = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = visual.width;
    let maxX = 0;
    while (stack.length) {
      const cell = stack.pop()!;
      const x = cell % visual.width;
      const y = (cell / visual.width) | 0;
      area += 1;
      sumX += x;
      sumY += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      const visit = (n: number): void => {
        if (n < 0 || n >= seen.length || seen[n] || !sand.has(visual.indices[n] ?? 0)) return;
        seen[n] = 1;
        stack.push(n);
      };
      if (x > 0) visit(cell - 1);
      if (x < visual.width - 1) visit(cell + 1);
      if (y > 0) visit(cell - visual.width);
      if (y < visual.height - 1) visit(cell + visual.width);
    }
    // Only wide aprons count as the airport, not beach strips.
    if (maxX - minX > 50 && area > best.area) {
      const scale = WW / visual.width;
      best = { area, x: (sumX / area) * scale, y: (sumY / area) * scale };
    }
  }
  cachedAirport = { x: Math.round(best.x), y: Math.round(best.y) };
  return cachedAirport;
}

/**
 * Builds the city: the Liberty City ground art converted from the reference
 * map, a street graph derived from its roads, parks and placed POIs.
 * Deterministic for a fixed seed; gameplay coordinates stay in world pixels.
 */
export function genCity(layers: CityLayers = CITY_LAYERS): City {
  const rng = mulberry32(7);
  const visual = decodeMapVisual();
  const waterSet = new Set<number>(MAP_VISUAL.water);
  const roadSet = new Set<number>(MAP_VISUAL.roads);
  const greenSet = new Set<number>();
  MAP_VISUAL.palette.forEach((hexColor, index) => {
    const r = Number.parseInt(hexColor.slice(1, 3), 16);
    const g = Number.parseInt(hexColor.slice(3, 5), 16);
    const b = Number.parseInt(hexColor.slice(5, 7), 16);
    if (g > r + 12 && g > b + 12) greenSet.add(index);
  });

  const cells = new Uint8Array(CW * CH);
  // The converted art is coarser than the collision resolution: each art cell
  // is a square world block, so art and collision stay aligned at any scale.
  const artScale = CW / MAP_VISUAL.width;
  for (let cy = 0; cy < CH; cy += 1) {
    for (let cx = 0; cx < CW; cx += 1) {
      const index = cy * CW + cx;
      const value =
        visual.indices[
          Math.floor(cy / artScale) * visual.width + Math.floor(cx / artScale)
        ] ?? 0;
      const isRoadCell = roadSet.has(value);
      cells[index] = waterSet.has(value)
        ? C_WATER
        : isRoadCell
          ? C_ROAD
          : greenSet.has(value)
            ? C_PARK
            : C_OPEN;
    }
  }

  // Navigate on the thinned street pattern, not the 10px collision grid.
  let graph: ReturnType<typeof graphFromCells> | null = null;
  if (layers.roads) {
    graph = graphFromCells(streetMask(), visual.width, visual.height, CELL * artScale);
  }
  const nodes: StreetNode[] = graph ? graph.nodes : [];
  const roads: RoadEdge[] = graph ? graph.roads : [];
  const nodeRoads: number[][] = graph ? graph.nodeRoads : [];

  const isWater = (x: number, y: number): boolean => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    if (cx < 0 || cy < 0 || cx >= CW || cy >= CH) return true;
    return cells[cy * CW + cx] === C_WATER;
  };

  // Bridges are road spans that run over water on both sides.
  const bridges: Bridge[] = [];
  for (const road of roads) {
    const a = nodes[road.a];
    const b = nodes[road.b];
    if (!a || !b) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 40) continue;
    const nx = (b.x - a.x) / len;
    const ny = (b.y - a.y) / len;
    const sx = -ny;
    const sy = nx;
    let samples = 0;
    let overWater = 0;
    for (let d = 0; d <= len; d += 20) {
      const x = a.x + nx * d;
      const y = a.y + ny * d;
      samples += 1;
      if (isWater(x + sx * 16, y + sy * 16) && isWater(x - sx * 16, y - sy * 16)) overWater += 1;
    }
    if (overWater >= samples * 0.7) bridges.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, width: 24 });
  }

  // Distance to the nearest road cell (in cells).
  const distToRoad = new Int16Array(CW * CH).fill(9999);
  const queue: number[] = [];
  for (let i = 0; i < cells.length; i += 1) {
    if (cells[i] === C_ROAD) {
      distToRoad[i] = 0;
      queue.push(i);
    }
  }
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head]!;
    const x = cell % CW;
    const y = (cell / CW) | 0;
    const next = (distToRoad[cell] ?? 0) + 1;
    const visit = (n: number): void => {
      if (next < (distToRoad[n] ?? 9999)) {
        distToRoad[n] = next;
        queue.push(n);
      }
    };
    if (x > 0) visit(cell - 1);
    if (x < CW - 1) visit(cell + 1);
    if (y > 0) visit(cell - CW);
    if (y < CH - 1) visit(cell + CW);
  }

  // Open regions between roads are city blocks.
  const blockOf = new Int16Array(CW * CH).fill(-1);
  const blocks: Array<{ cells: number[]; x0: number; y0: number; x1: number; y1: number }> = [];
  for (let start = 0; start < cells.length; start += 1) {
    if (blockOf[start] !== -1 || cells[start] === C_ROAD || cells[start] === C_WATER) continue;
    const id = blocks.length;
    const sx = start % CW;
    const sy = (start / CW) | 0;
    const block = { cells: [] as number[], x0: sx, y0: sy, x1: sx, y1: sy };
    const stack = [start];
    blockOf[start] = id;
    while (stack.length) {
      const cell = stack.pop()!;
      block.cells.push(cell);
      const x = cell % CW;
      const y = (cell / CW) | 0;
      if (x < block.x0) block.x0 = x;
      if (x > block.x1) block.x1 = x;
      if (y < block.y0) block.y0 = y;
      if (y > block.y1) block.y1 = y;
      const visit = (n: number): void => {
        if (blockOf[n] !== -1 || cells[n] === C_ROAD || cells[n] === C_WATER) return;
        blockOf[n] = id;
        stack.push(n);
      };
      if (x > 0) visit(cell - 1);
      if (x < CW - 1) visit(cell + 1);
      if (y > 0) visit(cell - CW);
      if (y < CH - 1) visit(cell + CW);
    }
    blocks.push(block);
  }

  const buildings: CityBuilding[] = [];
  const trees: CityTree[] = [];
  const props: CityProp[] = [];
  const lots: Array<{ x: number; y: number; w: number; h: number }> = [];

  const interiorOk = (blockId: number, x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < CW && y < CH &&
    blockOf[y * CW + x] === blockId &&
    (distToRoad[y * CW + x] ?? 0) >= 1 &&
    cells[y * CW + x] !== C_PARK;

  const claimed = new Uint8Array(CW * CH);

  blocks.forEach((block, blockId) => {
    if (!layers.buildings) return;
    // Hard cap keeps the full-city stage light; the shipped stage has none.
    if (buildings.length >= 600) return;
    const area = block.cells.length;
    if (area < 24) return;

    // Blocks that are already green on the reference map stay parks.
    const green = block.cells.filter((cell) => cells[cell] === C_PARK).length;
    if (green > area * 0.35) {
      for (const cell of block.cells) {
        const x = cell % CW;
        const y = (cell / CW) | 0;
        if (x % 4 === 2 && y % 4 === 2 && (distToRoad[cell] ?? 0) >= 1 && trees.length < 260) {
          trees.push({ x: x * CELL + CELL / 2, y: y * CELL + CELL / 2, variant: (x + y) % 2 });
        }
      }
      return;
    }

    // Some blocks stay green: parks with trees, or small plazas.
    if (area > 240 && blockId % 11 === 5) {
      for (const cell of block.cells) {
        const x = cell % CW;
        const y = (cell / CW) | 0;
        if ((distToRoad[cell] ?? 0) >= 2) cells[cell] = C_PARK;
        if ((distToRoad[cell] ?? 0) >= 3 && x % 5 === 2 && y % 5 === 2) {
          trees.push({ x: x * CELL + CELL / 2, y: y * CELL + CELL / 2, variant: (x + y) % 2 });
        }
      }
      return;
    }

    const bx = block.x0 * CELL;
    const by = block.y0 * CELL;
    const bw = (block.x1 - block.x0 + 1) * CELL;
    const bh = (block.y1 - block.y0 + 1) * CELL;

    if (area < 36) {
      // Tiny leftover space becomes a plaza with a fountain.
      if (blockId % 3 === 0) props.push({ x: bx + bw / 2, y: by + bh / 2, kind: "fountain" });
      return;
    }

    if (blockId % 19 === 5 && area >= 250) {
      // A surfaced parking lot instead of buildings.
      lots.push({ x: bx, y: by, w: bw, h: bh });
      for (const cell of block.cells) {
        if ((distToRoad[cell] ?? 0) >= 2) cells[cell] = C_ROAD;
      }
      return;
    }

    // Fill the block interior with building lots: grow a rect from each free
    // interior cell, keep a 1-cell gap, and leave the rest as courtyard.
    const ordered = [...block.cells].sort((l, r) => l - r);
    for (const cell of ordered) {
      if (buildings.length >= 600) break;
      const x = cell % CW;
      const y = (cell / CW) | 0;
      if ((distToRoad[cell] ?? 0) < 1) continue;
      if (claimed[cell]) continue;

      let maxW = 1;
      while (maxW < 20 && interiorOk(blockId, x + maxW, y) && !claimed[y * CW + x + maxW]) maxW += 1;
      let maxH = 1;
      while (maxH < 18 && interiorOk(blockId, x, y + maxH) && !claimed[(y + maxH) * CW + x]) maxH += 1;
      if (maxW < 2 || maxH < 2) {
        continue;
      }

      const w = Math.max(2, Math.round(maxW * (0.7 + rng() * 0.3)));
      const h = Math.max(2, Math.round(maxH * (0.7 + rng() * 0.3)));
      let ok = true;
      for (let yy = 0; yy < h && ok; yy += 1) {
        for (let xx = 0; xx < w && ok; xx += 1) {
          if (!interiorOk(blockId, x + xx, y + yy) || claimed[(y + yy) * CW + x + xx]) ok = false;
        }
      }
      if (!ok) continue;

      for (let yy = -1; yy <= h; yy += 1) {
        for (let xx = -1; xx <= w; xx += 1) {
          const nx = x + xx;
          const ny = y + yy;
          if (nx >= 0 && ny >= 0 && nx < CW && ny < CH) claimed[ny * CW + nx] = 1;
        }
      }

      const district = districtOf(y * CELL);
      const style = DISTRICTS[district] ?? DISTRICTS[0];
      if (!style) continue;
      buildings.push({ x: x * CELL, y: y * CELL, w: w * CELL, h: h * CELL, c: style.bc, bo: style.bo });
      for (let yy = 0; yy < h; yy += 1) {
        for (let xx = 0; xx < w; xx += 1) cells[(y + yy) * CW + x + xx] = C_BUILDING;
      }
    }
  });

  // Place the shops on real buildings with a walkable doorstep.
  const doorFor = (b: CityBuilding): { dx: number; dy: number } | null => {
    const cx = Math.round(b.x + b.w / 2);
    const cy = Math.round(b.y + b.h / 2);
    const spots = [
      { dx: cx, dy: b.y + b.h + 10 },
      { dx: cx, dy: b.y - 10 },
      { dx: b.x - 10, dy: cy },
      { dx: b.x + b.w + 10, dy: cy },
      { dx: cx, dy: b.y + b.h + 26 },
      { dx: cx, dy: b.y - 26 },
      { dx: b.x - 26, dy: cy },
      { dx: b.x + b.w + 26, dy: cy },
    ];
    for (const spot of spots) {
      if (rawCell(cells, spot.dx, spot.dy) === C_OPEN) return spot;
    }
    return null;
  };
  const inZone = (b: CityBuilding, zone: 0 | 1 | 2): boolean => {
    const y0 = zone === 0 ? 0 : zone === 1 ? WH * 0.25 : WH * 0.55;
    const y1 = zone === 0 ? WH * 0.38 : zone === 1 ? WH * 0.68 : WH;
    const cy = b.y + b.h / 2;
    return cy >= y0 && cy < y1;
  };

  const pois: Record<string, Poi> = {};
  const used = new Set<CityBuilding>();
  const place = (id: PoiId, strict: boolean): boolean => {
    const def = POI_DEFS[id];
    const pool = buildings.filter(
      (b) =>
        !used.has(b) &&
        doorFor(b) !== null &&
        (strict ? b.w >= 60 && b.h >= 60 && inZone(b, def.zone) : b.w >= 30 && b.h >= 30),
    );
    const pick = pool[Math.floor(rng() * pool.length)];
    if (!pick) return false;
    const door = doorFor(pick);
    if (!door) return false;
    used.add(pick);
    pick.poi = id;
    pick.label = def.label;
    pick.c = def.c;
    pois[id] = {
      ...def,
      x: pick.x / T,
      y: pick.y / T,
      w: pick.w / T,
      h: pick.h / T,
      door: [door.dx / T, door.dy / T],
      dx: door.dx,
      dy: door.dy,
      cx: pick.x + pick.w / 2,
      cy: pick.y + pick.h / 2,
    };
    return true;
  };
  const poiIds: PoiId[] = layers.buildings ? (Object.keys(POI_DEFS) as PoiId[]) : [];
  const deferred: PoiId[] = [];
  for (const id of poiIds) {
    if (!place(id, true)) deferred.push(id);
  }
  for (const id of deferred) place(id, false);

  // Last resort: carve a small shop into any free open lot so every POI
  // exists even when the reference blocks are tighter than a building.
  for (const id of poiIds) {
    if (pois[id]) continue;
    const def = POI_DEFS[id];
    for (const [sw, sh] of [[4, 3], [3, 3], [3, 2], [2, 2]] as Array<[number, number]>) {
      if (pois[id]) break;
      for (let attempt = 0; attempt < 200 && !pois[id]; attempt += 1) {
        const cx = 2 + Math.floor(rng() * (CW - sw - 4));
        const cy = 2 + Math.floor(rng() * (CH - sh - 4));
        let ok = true;
        for (let oy = 0; oy < sh && ok; oy += 1) {
          for (let ox = 0; ox < sw && ok; ox += 1) {
            if ((cells[(cy + oy) * CW + cx + ox] ?? C_WATER) !== C_OPEN) ok = false;
          }
        }
        if (!ok) continue;
        buildings.push({
          x: cx * CELL,
          y: cy * CELL,
          w: sw * CELL,
          h: sh * CELL,
          c: def.c,
          label: def.label,
          poi: id,
        });
        for (let oy = 0; oy < sh; oy += 1) {
          for (let ox = 0; ox < sw; ox += 1) cells[(cy + oy) * CW + cx + ox] = C_BUILDING;
        }
        const dx = cx * CELL + (sw * CELL) / 2;
        const dy = (cy + sh) * CELL + 6;
        pois[id] = {
          ...def,
          x: (cx * CELL) / T,
          y: (cy * CELL) / T,
          w: (sw * CELL) / T,
          h: (sh * CELL) / T,
          door: [dx / T, dy / T],
          dx,
          dy,
          cx: cx * CELL + (sw * CELL) / 2,
          cy: cy * CELL + (sh * CELL) / 2,
        };
      }
    }
  }

  // Curb parking and cash spots follow the streets.
  const parking: ParkedCar[] = [];
  const cash: Array<{ x: number; y: number }> = [];
  for (const road of roads) {
    const a = nodes[road.a]!;
    const b = nodes[road.b]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 140) continue;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const offset = road.width / 2 - 6;
    for (let d = 90; d < len - 90; d += 190) {
      const t = d / len;
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      const sideX = -Math.sin(ang);
      const sideY = Math.cos(ang);
      if (parking.length < 36 && rawCell(cells, px + sideX * offset, py + sideY * offset) === C_ROAD) {
        if (rng() >= 0.42) parking.push({ x: px + sideX * offset, y: py + sideY * offset, ang });
      }
      if (cash.length < 10 && rawCell(cells, px + sideX * (offset + 14), py + sideY * (offset + 14)) === C_OPEN) {
        cash.push({ x: px + sideX * (offset + 14), y: py + sideY * (offset + 14) });
      }
    }
  }

  // Lot parking: cars nose-in along painted stalls, capped like curb parking.
  for (const lot of lots) {
    if (parking.length >= 44) break;
    for (let x = lot.x + 30; x < lot.x + lot.w - 24; x += 64) {
      if (parking.length >= 44) break;
      for (let y = lot.y + 30; y < lot.y + lot.h - 24; y += 52) {
        if (parking.length >= 44) break;
        if (rng() < 0.55) parking.push({ x, y, ang: Math.PI / 2 });
      }
    }
  }

  // Street furniture and street trees along the sidewalks.
  const propKinds: PropKind[] = ["lamp", "hydrant", "bin", "booth", "news"];
  let streetTrees = 0;
  for (const road of roads) {
    const a = nodes[road.a]!;
    const b = nodes[road.b]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 140) continue;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const offset = road.width / 2 + 8;
    for (let d = 60; d < len - 60; d += 170) {
      const t = d / len;
      const px = a.x + (b.x - a.x) * t;
      const py = a.y + (b.y - a.y) * t;
      const sideX = -Math.sin(ang);
      const sideY = Math.cos(ang);
      for (const side of [-1, 1]) {
        const x = px + sideX * offset * side;
        const y = py + sideY * offset * side;
        if (rawCell(cells, x, y) !== C_OPEN) continue;
        if (Object.values(pois).some((poi) => Math.hypot(poi.dx - x, poi.dy - y) < 40)) continue;
        const roll = rng();
        if (roll < 0.3) continue;
        if (roll < 0.62) {
          if (streetTrees >= 120) continue;
          streetTrees += 1;
          trees.push({ x, y, variant: Math.abs((x + y) >> 4) % 2 });
        } else {
          if (props.length >= 90) continue;
          props.push({ x, y, kind: propKinds[(rng() * propKinds.length) | 0] ?? "lamp" });
        }
      }
    }
  }

  // Green rim along the shoreline, like the reference map.
  for (let cy = 2; cy < CH - 2; cy += 2) {
    for (let cx = 2; cx < CW - 2; cx += 2) {
      const cell = cy * CW + cx;
      if (cells[cell] !== C_OPEN || (distToRoad[cell] ?? 0) < 3) continue;
      const nearWater =
        cells[cell - 1] === C_WATER ||
        cells[cell + 1] === C_WATER ||
        cells[cell - CW] === C_WATER ||
        cells[cell + CW] === C_WATER;
      if (!nearWater) continue;
      if ((cx * 7 + cy * 3) % 9 !== 0) continue;
      trees.push({ x: cx * CELL + CELL / 2, y: cy * CELL + CELL / 2, variant: (cx + cy) % 2 });
    }
  }

  const lights = nodes
    .map((_, i) => i)
    .filter((i) => {
      const n = nodes[i];
      return n ? (nodeRoads[i]?.length ?? 0) >= 3 && !isWater(n.x, n.y) : false;
    });
  const lightStep = Math.max(1, Math.ceil(lights.length / 60));
  const lit = lights.filter((_, i) => i % lightStep === 0);

  return {
    cells,
    nodes: layers.roads ? nodes : [],
    roads: layers.roads ? roads : [],
    nodeRoads: layers.roads ? nodeRoads : [],
    buildings,
    pois,
    airport: findAirport(),
    lights: layers.roads ? lit : [],
    trees: layers.props ? trees : [],
    props: layers.props ? props : [],
    bridges,
    lots,
    parking: layers.vehicles ? parking : [],
    cash: layers.vehicles ? cash : [],
  };
}

/* ------------------------------------------------------------------ */
/* Weapons, vehicles, heat                                            */
/* ------------------------------------------------------------------ */

export interface WeaponSpec {
  readonly id: string;
  readonly label: string;
  readonly dmg: number;
  readonly cd: number;
  readonly rng: number;
  readonly pel: number;
}

export const WEAPONS: readonly WeaponSpec[] = [
  { id: "fist", label: "Fists", dmg: 14, cd: 0.42, rng: 36, pel: 0 },
  { id: "pistol", label: "Pistol", dmg: 11, cd: 0.34, rng: 280, pel: 1 },
  { id: "shotgun", label: "Shotgun", dmg: 9, cd: 0.85, rng: 200, pel: 4 },
  { id: "smg", label: "SMG", dmg: 7, cd: 0.11, rng: 250, pel: 1 },
];

export interface VehicleSpec {
  readonly id: string;
  readonly label: string;
  readonly max: number;
  readonly acc: number;
  readonly turn: number;
  readonly hp: number;
  readonly w: number;
  readonly h: number;
  readonly price: number;
  readonly col: string;
}

export const VEHICLES: readonly VehicleSpec[] = [
  { id: "sedan", label: "Sedan", max: 260, acc: 180, turn: 2.4, hp: 90, w: 40, h: 20, price: 800, col: "#94a3b8" },
  { id: "sports", label: "Sports Car", max: 360, acc: 270, turn: 2.8, hp: 70, w: 40, h: 18, price: 2500, col: "#ef4444" },
  { id: "moto", label: "Motorcycle", max: 310, acc: 250, turn: 3.5, hp: 45, w: 26, h: 12, price: 900, col: "#22d3ee" },
  { id: "van", label: "Van", max: 220, acc: 150, turn: 2.0, hp: 130, w: 44, h: 24, price: 1500, col: "#f59e0b" },
  { id: "truck", label: "Truck", max: 180, acc: 110, turn: 1.6, hp: 220, w: 54, h: 26, price: 1800, col: "#84cc16" },
];

export const HEAT = {
  shot: 4,
  jack: 6,
  jackcar: 15,
  hitciv: 6,
  killciv: 22,
  hitgang: 2,
  killgang: 4,
  hitcop: 12,
  killcop: 35,
  rob: 70,
} as const;

export const COPS_PER: readonly number[] = [0, 1, 2, 4, 6, 8];

export interface Vec {
  x: number;
  y: number;
}

/* ------------------------------------------------------------------ */
/* Mission templates (legacy MISSIONS)                                */
/* ------------------------------------------------------------------ */

export type StepKind = "goto" | "car" | "drive" | "kill" | "evade" | "rob" | "hold";

export interface MissionStep {
  k: StepKind;
  poi?: string;
  r?: number;
  t: string;
  n?: number;
  sec?: number;
}

export interface MissionDef {
  name: string;
  brief: string;
  reward: number;
  time?: number;
  car?: readonly [string, number, number];
  protect?: boolean;
  failBust?: boolean;
  heat?: number;
  ambush?: number;
  steps: MissionStep[];
  levelNum?: number;
}

export const MISSIONS: readonly MissionDef[] = [
  {
    name: "First Contact",
    brief: "Vinnie has work for a newcomer. Meet him at the bar in Downtown.",
    reward: 200,
    steps: [{ k: "goto", poi: "bar", r: 60, t: "Meet Vinnie at the bar" }],
  },
  {
    name: "Vehicle Theft",
    brief: "A client wants a clean sedan. Steal the marked car and drop it at the garage.",
    reward: 350,
    car: ["sedan", 22.5, 34],
    protect: true,
    steps: [
      { k: "car", t: "Steal the marked sedan" },
      { k: "drive", poi: "garage", r: 65, t: "Deliver the sedan to the garage" },
    ],
  },
  {
    name: "Package Delivery",
    brief: "Grab Vinnie's package and make two drops before the clock runs out.",
    reward: 400,
    time: 100,
    steps: [
      { k: "goto", poi: "ware", r: 60, t: "Pick up the package at the warehouse" },
      { k: "goto", poi: "docks", r: 60, t: "Drop one at the docks" },
      { k: "goto", poi: "bank", r: 60, t: "Drop two at the bank" },
    ],
  },
  {
    name: "Street Trouble",
    brief: "A crew is muscling in on Vinnie's turf. Clear the industrial lot.",
    reward: 500,
    steps: [{ k: "kill", n: 4, t: "Take out the crew" }],
  },
  {
    name: "Getaway Driver",
    brief: "Vinnie needs a ride out, fast. Get the van to the docks before the heat lands.",
    reward: 600,
    time: 110,
    car: ["van", 26, 24.5],
    heat: 20,
    protect: true,
    failBust: true,
    steps: [
      { k: "car", t: "Get into Vinnie's van" },
      { k: "drive", poi: "docks", r: 65, t: "Drive the van to the docks" },
    ],
  },
  {
    name: "Bank Robbery",
    brief: "Crack the vault at Grand Bank, then disappear before the city closes in.",
    reward: 1000,
    failBust: true,
    steps: [
      { k: "rob", poi: "bank", r: 80, sec: 5, t: "Crack the vault - stay close" },
      { k: "evade", t: "Lose the cops" },
    ],
  },
  {
    name: "Police Chase",
    brief: "A marked unit made your face. Shake the entire force.",
    reward: 700,
    heat: 60,
    failBust: true,
    steps: [{ k: "evade", t: "Lose the cops" }],
  },
  {
    name: "Gang Territory",
    brief: "Take the warehouse block for Vinnie and hold it.",
    reward: 800,
    steps: [
      { k: "kill", n: 6, t: "Wipe out the gang" },
      { k: "hold", poi: "ware", r: 85, sec: 8, t: "Hold the block" },
    ],
  },
  {
    name: "High Value Target",
    brief: "An armored truck sits at the warehouse. Bring it to the safehouse in one piece.",
    reward: 900,
    car: ["truck", 18, 10.5],
    protect: true,
    failBust: true,
    ambush: 5,
    steps: [
      { k: "car", t: "Steal the armored truck" },
      { k: "drive", poi: "safe", r: 65, t: "Deliver the truck to the safehouse" },
    ],
  },
  {
    name: "Final Job",
    brief: "Hit the warehouse crew, jack their truck and dump it at the docks. Last job.",
    reward: 2000,
    time: 180,
    car: ["truck", 18, 10.5],
    protect: true,
    failBust: true,
    heat: 40,
    steps: [
      { k: "kill", n: 8, t: "Clear the warehouse crew" },
      { k: "car", t: "Steal the crew's truck" },
      { k: "drive", poi: "docks", r: 65, t: "Dump the truck at the docks" },
    ],
  },
];

/* ------------------------------------------------------------------ */
/* Level payload + mission expansion                                  */
/* ------------------------------------------------------------------ */

/**
 * Plain level payload. Levels 1-100 come from the legacy campaign formula
 * (10 mission templates x 10 tiers); 101+ come from the endless generator.
 */
export interface MiniGtaLevelData {
  readonly id: number;
  readonly name: string;
  readonly base: number;
  readonly rewardMul: number;
  readonly timeMul: number;
  readonly heatAdd: number;
  readonly enemyMul: number;
  readonly endless?: boolean;
}

/** Ported legacy `missionForLevel`: expands a template with tier multipliers. */
export function missionForLevel(def: MiniGtaLevelData): MissionDef {
  const src = MISSIONS[def.base] ?? MISSIONS[0];
  if (!src) throw new Error("GTA has no mission templates");
  const mission: MissionDef = {
    ...src,
    name: def.name,
    levelNum: def.id,
    reward: Math.round(src.reward * def.rewardMul),
    steps: src.steps.map((step) => ({ ...step })),
  };
  if (src.time) mission.time = Math.max(30, Math.round(src.time * def.timeMul));
  mission.heat = (src.heat ?? 0) + def.heatAdd;
  if (src.ambush) mission.ambush = Math.max(1, Math.round(src.ambush * def.enemyMul));
  for (const step of mission.steps) {
    if (step.n) step.n = Math.max(1, Math.round(step.n * def.enemyMul));
    if (step.sec) step.sec = Math.round(step.sec * Math.min(2, def.enemyMul));
  }
  return mission;
}

/* ------------------------------------------------------------------ */
/* Runtime entities                                                   */
/* ------------------------------------------------------------------ */

export interface Vehicle {
  id: number;
  x: number;
  y: number;
  ang: number;
  spd: number;
  hp: number;
  spec: VehicleSpec;
  ai: "traffic" | "race" | null;
  owned: boolean;
  mission: boolean;
  axis: "x" | "y";
  dir: number;
  rcp: number;
  done: boolean;
  dead?: boolean;
  stuck?: number;
  /** Traffic lane state: current road edge and travel direction. */
  road?: number;
  roadDir?: 1 | -1;
  roadCool?: number;
}

export type NpcKind = "civ" | "gang" | "cop";

export interface Npc {
  kind: NpcKind;
  x: number;
  y: number;
  hp: number;
  tx: number;
  ty: number;
  cd: number;
  flee: number;
  col?: string;
  aggro?: boolean;
  gun?: boolean;
  m?: boolean;
  dead?: boolean;
  blocked?: boolean;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  life: number;
  who: "p" | "e";
  dead?: boolean;
}

export interface Fx {
  x: number;
  y: number;
  t: number;
  dur: number;
  c: string;
  r: number;
}

export interface Pickup {
  x: number;
  y: number;
  v: number;
  on: boolean;
  t: number;
  temp: boolean;
}

export interface MissionState {
  d: MissionDef;
  si: number;
  killed: number;
  prog: number;
  t: number;
  car: Vehicle | null;
  next: boolean;
  startT: number;
}

export type SideState =
  | { kind: "race"; cp: number }
  | { kind: "taxi"; fare: number; phase: number; wait: number; taxi: Vehicle }
  | { kind: "deliv"; drop: number; phase: number; t: number };

export interface CheatFlags {
  god: boolean;
  noHeat: boolean;
  noCops: boolean;
  infiniteAmmo: boolean;
}

export type SfxName = "shot" | "shotgun" | "hit" | "boom" | "cash" | "job" | "siren" | "door";

export type GtaEvent =
  | { type: "sfx"; name: SfxName }
  | { type: "toast"; text: string }
  | { type: "at-bar" }
  | { type: "mission-complete"; level: number; name: string; reward: number; seconds: number }
  | { type: "mission-failed"; reason: string }
  | { type: "dead" }
  | { type: "busted"; fine: number }
  | { type: "campaign-complete" };

export interface GtaState extends RandomSource {
  seed: number;
  city: City;
  time: number;

  money: number;
  hp: number;
  armor: number;
  medkits: number;
  weapons: string[];
  cur: number;
  ammo: Record<string, number>;
  done: number;
  ownedCars: string[];
  kills: number;
  earned: number;

  px: number;
  py: number;
  /** On-foot velocity, for acceleration and 8-way facing. */
  pvx: number;
  pvy: number;
  dirX: number;
  dirY: number;
  heat: number;
  lastCrime: number;
  arrest: number;
  car: Vehicle | null;
  fireCd: number;
  hitCd: number;

  vehs: Vehicle[];
  npcs: Npc[];
  bullets: Bullet[];
  fxs: Fx[];
  pickups: Pickup[];

  mission: MissionState | null;
  side: SideState | null;

  offerCd: number;
  copCd: number;
  civCd: number;
  shotHeatAt: number;
  sideCd: number;

  cheats: CheatFlags;
  down: boolean;
  cheatUsed: boolean;
  hintUntil: number;
  nextVehicleId: number;
  events: GtaEvent[];
}

export interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  fire: boolean;
}

export const EMPTY_INPUT: InputState = {
  up: false,
  down: false,
  left: false,
  right: false,
  fire: false,
};

/* ------------------------------------------------------------------ */
/* Events                                                             */
/* ------------------------------------------------------------------ */

export function emit(st: GtaState, event: GtaEvent): void {
  st.events.push(event);
}

export function sfx(st: GtaState, name: SfxName): void {
  emit(st, { type: "sfx", name });
}

export function toast(st: GtaState, text: string): void {
  emit(st, { type: "toast", text });
}

export function pushFx(st: GtaState, x: number, y: number, c: string, r: number, dur: number): void {
  st.fxs.push({ x, y, t: 0, dur, c, r });
}

/* ------------------------------------------------------------------ */
/* Vehicle helpers                                                    */
/* ------------------------------------------------------------------ */

export function makeVehicle(
  st: GtaState,
  spec: VehicleSpec,
  x: number,
  y: number,
  ang: number,
  options: { ai?: "traffic" | "race" | null; owned?: boolean; mission?: boolean } = {},
): Vehicle {
  const vehicle: Vehicle = {
    id: st.nextVehicleId++,
    x,
    y,
    ang,
    spd: 0,
    hp: spec.hp,
    spec,
    ai: options.ai ?? null,
    owned: options.owned ?? false,
    mission: options.mission ?? false,
    axis: "x",
    dir: 1,
    rcp: 0,
    done: false,
  };
  return vehicle;
}

export function steerSign(x: number, y: number, ang: number, tx: number, ty: number): number {
  let d = Math.atan2(ty - y, tx - x) - ang;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d > 0.12 ? 1 : d < -0.12 ? -1 : 0;
}

export function vehStep(v: Vehicle, throttle: number, steer: number, dt: number): Vehicle {
  const s = v.spec;
  v.spd = clamp(v.spd + throttle * s.acc * dt, -s.max * 0.45, s.max);
  if (!throttle) v.spd *= Math.max(0, 1 - 1.8 * dt);
  v.ang += steer * s.turn * dt * Math.min(1, Math.abs(v.spd) / 110) * (v.spd < 0 ? -1 : 1);
  v.x += Math.cos(v.ang) * v.spd * dt;
  v.y += Math.sin(v.ang) * v.spd * dt;
  return v;
}

/**
 * Moves a vehicle one step and resolves wall contact on the body corners:
 * the car never ends up inside a building or the water, and it bounces back
 * instead of sticking to invisible edges.
 */
export function driveVehicle(st: GtaState, v: Vehicle, throttle: number, steer: number, dt: number): void {
  const prevX = v.x;
  const prevY = v.y;
  const prevAng = v.ang;
  const prevSpd = v.spd;
  vehStep(v, throttle, steer, dt);

  const cos = Math.cos(v.ang);
  const sin = Math.sin(v.ang);
  const halfW = v.spec.w / 2 - 2;
  const halfH = v.spec.h / 2 + 1;
  let hit = false;
  for (const [ox, oy] of [
    [halfW, halfH],
    [halfW, -halfH],
    [-halfW, halfH],
    [-halfW, -halfH],
  ] as Array<[number, number]>) {
    if (solid(st.city, v.x + ox * cos - oy * sin, v.y + ox * sin + oy * cos)) {
      hit = true;
      break;
    }
  }
  if (!hit) return;

  const impact = Math.abs(prevSpd);
  v.x = prevX;
  v.y = prevY;
  v.ang = prevAng;
  v.spd = -prevSpd * 0.25;
  if (impact > 40) {
    st.fxs.push({ x: v.x + cos * halfW, y: v.y + sin * halfW, t: 0, dur: 0.25, c: "#e2e8f0", r: 10 });
  }
  if (impact > 120) v.hp -= impact * 0.06;
  if (impact > 170) {
    sfx(st, "hit");
    if (v === st.car) damagePlayer(st, impact * 0.03);
  }
}

/* ------------------------------------------------------------------ */
/* Spawning                                                           */
/* ------------------------------------------------------------------ */

export function walkTile(st: GtaState, x: number, y: number, rMin: number, rMax: number): Vec | null {
  for (let i = 0; i < 60; i += 1) {
    const a = rand(st) * Math.PI * 2;
    const r = rMin + rand(st) * (rMax - rMin);
    const x2 = clamp(x + Math.cos(a) * r, 30, WW - 30);
    const y2 = clamp(y + Math.sin(a) * r, 30, WH - 30);
    const value = cellAt(st.city, x2, y2);
    // Prefer sidewalks and parks; roads are acceptable after a few passes.
    if (value === CITY_CELL.open || value === CITY_CELL.park) return { x: x2, y: y2 };
    if (i > 30 && value === CITY_CELL.road) return { x: x2, y: y2 };
  }
  return null;
}

export function roadPoint(
  st: GtaState,
  x: number,
  y: number,
  rMin: number,
  rMax: number,
): { x: number; y: number; ang: number } | null {
  // The world is huge: collect the roads that actually pass near the target
  // instead of sampling uniformly across the whole map.
  const candidates: number[] = [];
  st.city.roads.forEach((road, index) => {
    const a = st.city.nodes[road.a];
    const b = st.city.nodes[road.b];
    if (!a || !b) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = Math.max(1, dx * dx + dy * dy);
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2));
    const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
    if (d >= rMin && d <= rMax) candidates.push(index);
  });
  if (candidates.length === 0) return null;
  const road = st.city.roads[candidates[(rand(st) * candidates.length) | 0] ?? 0];
  if (!road) return null;
  const a = st.city.nodes[road.a];
  const b = st.city.nodes[road.b];
  if (!a || !b) return null;
  const t = rand(st);
  const px = a.x + (b.x - a.x) * t;
  const py = a.y + (b.y - a.y) * t;
  if (solid(st.city, px, py)) return null;
  const ang = Math.atan2(b.y - a.y, b.x - a.x) + (rand(st) < 0.5 ? 0 : Math.PI);
  return { x: px, y: py, ang };
}

export function spawnCiv(st: GtaState, nearPlayer: boolean): void {
  const p = walkTile(
    st,
    st.px,
    st.py,
    nearPlayer ? 320 : 60,
    nearPlayer ? 750 : WW * 0.7,
  );
  if (!p) return;
  const colors = ["#e2e8f0", "#fcd34d", "#a5b4fc", "#f9a8d4", "#86efac"];
  st.npcs.push({
    kind: "civ",
    x: p.x,
    y: p.y,
    hp: 30,
    tx: p.x,
    ty: p.y,
    cd: 0,
    flee: 0,
    col: colors[(rand(st) * colors.length) | 0] ?? "#e2e8f0",
  });
}

export function spawnGang(st: GtaState, m: boolean, at?: Vec): void {
  const ware = st.city.pois["ware"];
  const base = at ?? { x: ware?.dx ?? 0, y: ware?.dy ?? 0 };
  const p = walkTile(st, base.x, base.y, 40, 190) ?? base;
  st.npcs.push({
    kind: "gang",
    x: p.x,
    y: p.y,
    hp: 60,
    tx: p.x,
    ty: p.y,
    cd: 1,
    flee: 0,
    aggro: m,
    gun: rand(st) < 0.4,
    m,
  });
}

export function spawnCop(st: GtaState): void {
  const p = roadPoint(st, st.px, st.py, 380, 700);
  if (!p) return;
  st.npcs.push({
    kind: "cop",
    x: p.x,
    y: p.y,
    hp: 80,
    tx: p.x,
    ty: p.y,
    cd: 1.5,
    flee: 0,
  });
}

export function spawnTraffic(st: GtaState): void {
  const p = roadPoint(st, st.px, st.py, 480, 950);
  if (!p) return;
  const spec = VEHICLES[(rand(st) * 3) | 0] ?? VEHICLES[0];
  if (!spec) return;
  const v = makeVehicle(st, spec, p.x, p.y, p.ang, { ai: "traffic" });
  v.spd = 120;
  st.vehs.push(v);
}

/* ------------------------------------------------------------------ */
/* World creation                                                     */
/* ------------------------------------------------------------------ */

/**
 * Fresh run. `done` is the number of campaign levels already completed (the
 * progress file stores the next unlocked level as `done + 1`).
 */
export function newGame(seed: number, done = 0, city: City = genCity()): GtaState {
  // Arrive at the airport, facing the city.
  const spawn = openSpot(city, city.airport.x, city.airport.y, 24);
  const toCentreX = WW / 2 - spawn.x;
  const toCentreY = WH / 2 - spawn.y;
  const toCentre = Math.hypot(toCentreX, toCentreY) || 1;
  const st: GtaState = {
    seed: seed >>> 0,
    rs: seed >>> 0,
    city,
    time: 0,
    money: 300,
    hp: 100,
    armor: 0,
    medkits: 1,
    weapons: ["fist", "pistol"],
    cur: 1,
    ammo: { pistol: 48, shotgun: 0, smg: 0 },
    done: Math.max(0, Math.floor(done)),
    ownedCars: [],
    kills: 0,
    earned: 0,
    px: spawn.x,
    py: spawn.y,
    pvx: 0,
    pvy: 0,
    dirX: toCentreX / toCentre,
    dirY: toCentreY / toCentre,
    heat: 0,
    lastCrime: -99,
    arrest: 0,
    car: null,
    fireCd: 0,
    hitCd: 0,
    vehs: [],
    npcs: [],
    bullets: [],
    fxs: [],
    pickups: [],
    mission: null,
    side: null,
    offerCd: 0,
    copCd: 0,
    civCd: 0,
    shotHeatAt: 0,
    sideCd: 0,
    cheats: { god: false, noHeat: false, noCops: false, infiniteAmmo: false },
    down: false,
    cheatUsed: false,
    hintUntil: 0,
    nextVehicleId: 1,
    events: [],
  };

  city.parking.forEach((slot, i) => {
    const spec = VEHICLES[i % VEHICLES.length] ?? VEHICLES[0];
    if (!spec) return;
    st.vehs.push(makeVehicle(st, spec, slot.x, slot.y, slot.ang));
  });
  st.pickups = city.cash.map((c, i) => ({
    x: c.x,
    y: c.y,
    v: 15 + ((i * 7) % 26),
    on: true,
    t: 0,
    temp: false,
  }));
  for (let i = 0; i < 12; i += 1) spawnCiv(st, false);
  for (let i = 0; i < 5; i += 1) spawnGang(st, false);
  toast(st, "Welcome to Liberty City.");
  return st;
}

/* ------------------------------------------------------------------ */
/* Player actions                                                     */
/* ------------------------------------------------------------------ */

export function addHeat(st: GtaState, amount: number): void {
  if (st.cheats.noHeat) return;
  const before = wantedFromHeat(st.heat);
  st.heat = Math.min(130, st.heat + amount);
  st.lastCrime = st.time;
  if (wantedFromHeat(st.heat) > before) sfx(st, "siren");
}

export function enterCar(st: GtaState, v: Vehicle): void {
  if (v.ai === "traffic") {
    st.npcs.push({
      kind: "civ",
      x: v.x,
      y: v.y,
      hp: 30,
      tx: v.x,
      ty: v.y,
      cd: 0,
      flee: 3.5,
      col: "#e2e8f0",
    });
    addHeat(st, HEAT.jackcar);
  } else if (!v.owned) {
    addHeat(st, HEAT.jack);
  }
  v.ai = null;
  st.car = v;
  sfx(st, "door");
}

export function exitCar(st: GtaState): void {
  const v = st.car;
  if (!v) return;
  const a = v.ang + Math.PI / 2;
  let ex = v.x + Math.cos(a) * (v.spec.h / 2 + 16);
  let ey = v.y + Math.sin(a) * (v.spec.h / 2 + 16);
  if (solid(st.city, ex, ey)) {
    ex = v.x - Math.cos(a) * (v.spec.h / 2 + 16);
    ey = v.y - Math.sin(a) * (v.spec.h / 2 + 16);
  }
  if (solid(st.city, ex, ey)) {
    ex = v.x - Math.cos(v.ang) * (v.spec.w / 2 + 18);
    ey = v.y - Math.sin(v.ang) * (v.spec.w / 2 + 18);
  }
  st.px = ex;
  st.py = ey;
  st.dirX = Math.cos(v.ang);
  st.dirY = Math.sin(v.ang);
  st.car = null;
  v.spd = 0;
  sfx(st, "door");
}

export function swapWeapon(st: GtaState): void {
  for (let i = 1; i <= WEAPONS.length; i += 1) {
    const n = (st.cur + i) % WEAPONS.length;
    const w = WEAPONS[n];
    if (w && st.weapons.includes(w.id)) {
      st.cur = n;
      break;
    }
  }
  sfx(st, "door");
}

export function useMedkit(st: GtaState): boolean {
  if (st.medkits <= 0) {
    toast(st, "No medkits. Buy some at the 24-7 Mart.");
    return false;
  }
  if (st.hp >= 100) {
    toast(st, "Health is already full.");
    return false;
  }
  st.medkits -= 1;
  st.hp = Math.min(100, st.hp + 60);
  sfx(st, "cash");
  toast(st, "Medkit used.");
  return true;
}

export type ShopId = "ammo" | "wheels" | "mart";

export interface ShopItem {
  readonly id: string;
  readonly label: string;
  readonly price: number;
}

export interface ShopDef {
  readonly title: string;
  readonly items: readonly ShopItem[];
}

export const SHOPS: Record<ShopId, ShopDef> = {
  ammo: {
    title: "Ammo Depot - Weapon Shop",
    items: [
      { id: "shotgun", label: "Shotgun + 16 shells", price: 600 },
      { id: "smg", label: "SMG + 60 rounds", price: 1300 },
      { id: "a_pistol", label: "Pistol ammo x24", price: 60 },
      { id: "a_shotgun", label: "Shotgun shells x16", price: 90 },
      { id: "a_smg", label: "SMG ammo x60", price: 130 },
    ],
  },
  wheels: {
    title: "Wheels - Vehicle Shop",
    items: VEHICLES.map((v) => ({
      id: `v_${v.id}`,
      label: `${v.label}, delivered at the door`,
      price: v.price,
    })),
  },
  mart: {
    title: "24-7 Mart - General Shop",
    items: [
      { id: "medkit", label: "Medkit, heals 60 (key M)", price: 150 },
      { id: "armor", label: "Body armor, absorbs hits", price: 300 },
      { id: "plates", label: "Fake plates, clears heat", price: 400 },
    ],
  },
};

/** Shop whose door is within reach, or null. */
export function nearbyShop(st: GtaState): ShopId | null {
  for (const id of ["ammo", "wheels", "mart"] as const) {
    const p = st.city.pois[id];
    if (p && dist(st.px, st.py, p.dx, p.dy) < 55) return id;
  }
  return null;
}

/** Use key: leave the car, open a shop door, or enter the nearest car. */
export function doUse(st: GtaState): ShopId | null {
  if (st.car) {
    exitCar(st);
    return null;
  }
  const shop = nearbyShop(st);
  if (shop) {
    sfx(st, "door");
    return shop;
  }
  let best: Vehicle | null = null;
  let bestDistance = 62;
  for (const v of st.vehs) {
    const d = dist(st.px, st.py, v.x, v.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = v;
    }
  }
  if (best) enterCar(st, best);
  return null;
}

export interface BuyResult {
  ok: boolean;
  message: string;
}

export function buyItem(st: GtaState, shop: ShopId, id: string): BuyResult {
  const item = SHOPS[shop].items.find((entry) => entry.id === id);
  if (!item) return { ok: false, message: "Unknown item." };
  if (st.money < item.price) return { ok: false, message: "Not enough cash." };
  let message = "Purchased.";
  if (id === "shotgun" || id === "smg") {
    if (st.weapons.includes(id)) return { ok: false, message: "Already owned." };
    st.weapons.push(id);
    st.ammo[id] = (st.ammo[id] ?? 0) + (id === "shotgun" ? 16 : 60);
    message = "Weapon purchased.";
  } else if (id === "a_pistol") st.ammo["pistol"] = (st.ammo["pistol"] ?? 0) + 24;
  else if (id === "a_shotgun") st.ammo["shotgun"] = (st.ammo["shotgun"] ?? 0) + 16;
  else if (id === "a_smg") st.ammo["smg"] = (st.ammo["smg"] ?? 0) + 60;
  else if (id === "medkit") {
    if (st.medkits >= 5) return { ok: false, message: "You can carry five medkits." };
    st.medkits += 1;
  } else if (id === "armor") {
    st.armor = 120;
    message = "Armor equipped.";
  } else if (id === "plates") {
    st.heat = 0;
    message = "Plates swapped. Heat is off.";
  } else if (id.startsWith("v_")) {
    const spec = VEHICLES.find((v) => `v_${v.id}` === id);
    const wheels = st.city.pois["wheels"];
    if (!spec || !wheels) return { ok: false, message: "Vehicle unavailable." };
    st.vehs.push(makeVehicle(st, spec, wheels.dx, wheels.dy + 60, 0, { owned: true }));
    if (!st.ownedCars.includes(spec.id)) st.ownedCars.push(spec.id);
    message = `${spec.label} delivered at the door.`;
  }
  st.money -= item.price;
  sfx(st, "cash");
  return { ok: true, message };
}

/* ------------------------------------------------------------------ */
/* Combat                                                             */
/* ------------------------------------------------------------------ */

export function fire(st: GtaState): void {
  const w = WEAPONS[st.cur];
  if (!w) return;

  if (w.pel === 0) {
    st.fireCd = w.cd;
    let hitAny = false;
    for (const n of st.npcs) {
      const d = dist(st.px, st.py, n.x, n.y);
      if (d < w.rng && d > 0.01) {
        const dot = ((n.x - st.px) / d) * st.dirX + ((n.y - st.py) / d) * st.dirY;
        if (dot > 0.35) {
          hitNpc(st, n, w.dmg, true);
          hitAny = true;
          break;
        }
      }
    }
    if (!hitAny) {
      for (const v of st.vehs) {
        if (v !== st.car && !v.dead && dist(st.px, st.py, v.x, v.y) < w.rng) {
          damageVehicle(st, v, 6);
          break;
        }
      }
    }
    sfx(st, "hit");
    return;
  }

  if (!st.cheats.infiniteAmmo && (st.ammo[w.id] ?? 0) <= 0) {
    toast(st, `Out of ammo for the ${w.label}.`);
    st.fireCd = 0.4;
    return;
  }
  if (!st.cheats.infiniteAmmo) st.ammo[w.id] = (st.ammo[w.id] ?? 0) - 1;
  st.fireCd = w.cd;
  const base = Math.atan2(st.dirY, st.dirX);
  for (let i = 0; i < w.pel; i += 1) {
    const a = base + (i - (w.pel - 1) / 2) * 0.09 + (rand(st) - 0.5) * 0.05;
    st.bullets.push({
      x: st.px + Math.cos(a) * 12,
      y: st.py + Math.sin(a) * 12,
      vx: Math.cos(a) * 640,
      vy: Math.sin(a) * 640,
      dmg: w.dmg,
      life: w.rng / 640,
      who: "p",
    });
  }
  st.fxs.push({ x: st.px + st.dirX * 14, y: st.py + st.dirY * 14, t: 0, dur: 0.06, c: "#fde047", r: 5 });
  sfx(st, w.id === "shotgun" ? "shotgun" : "shot");
  for (const n of st.npcs) {
    if (n.kind === "civ" && dist(st.px, st.py, n.x, n.y) < 300) n.flee = 3;
  }
  if (st.time - st.shotHeatAt > 1.6) {
    st.shotHeatAt = st.time;
    addHeat(st, HEAT.shot);
  }
}

export function hitNpc(st: GtaState, n: Npc, dmg: number, byPlayer: boolean): void {
  n.hp -= dmg;
  if (n.kind === "civ") n.flee = 3.5;
  if (n.kind === "gang") n.aggro = true;
  if (n.hp <= 0) {
    n.dead = true;
    st.fxs.push({ x: n.x, y: n.y, t: 0, dur: 0.4, c: "#94a3b8", r: 14 });
    if (byPlayer) {
      st.kills += 1;
      if (n.kind === "civ") addHeat(st, HEAT.killciv);
      else if (n.kind === "cop") addHeat(st, HEAT.killcop);
      else if (n.kind === "gang") {
        addHeat(st, HEAT.killgang);
        st.pickups.push({
          x: n.x,
          y: n.y,
          v: 15 + ((rand(st) * 26) | 0),
          on: true,
          t: 0,
          temp: true,
        });
      }
    }
    if (st.mission && n.m) st.mission.killed += 1;
  } else if (byPlayer && n.kind === "cop") addHeat(st, HEAT.hitcop);
  else if (byPlayer && n.kind === "civ") addHeat(st, HEAT.hitciv);
}

export function damagePlayer(st: GtaState, dmg: number): void {
  if (st.cheats.god) return;
  let d = dmg;
  if (st.armor > 0) {
    const absorbed = Math.min(st.armor, d * 0.6);
    st.armor -= absorbed;
    d -= absorbed;
  }
  st.hp -= d;
  if (st.hp <= 0 && !st.down) {
    st.hp = 0;
    st.down = true;
    sfx(st, "boom");
    if (st.mission) failMission(st, "You got wasted.");
    else emit(st, { type: "dead" });
  }
}

export function damageVehicle(st: GtaState, v: Vehicle, dmg: number): void {
  v.hp -= dmg;
  if (v.hp > 0 || v.dead) return;
  v.dead = true;
  st.fxs.push({ x: v.x, y: v.y, t: 0, dur: 0.6, c: "#f97316", r: 46 });
  sfx(st, "boom");
  for (const n of st.npcs) {
    if (!n.dead && dist(v.x, v.y, n.x, n.y) < 70) hitNpc(st, n, 45, v === st.car);
  }
  if (v === st.car) {
    st.car = null;
    st.px = v.x + 24;
    st.py = v.y + 24;
    if (solid(st.city, st.px, st.py)) {
      st.px = v.x - 24;
      st.py = v.y - 24;
    }
    damagePlayer(st, 50);
  } else if (!st.car && dist(v.x, v.y, st.px, st.py) < 70) {
    damagePlayer(st, 30);
  }
}

/* ------------------------------------------------------------------ */
/* Simulation                                                         */
/* ------------------------------------------------------------------ */

export function updatePlayer(st: GtaState, dt: number, input: InputState): void {
  st.fireCd -= dt;
  st.hitCd -= dt;
  if (st.car) {
    const v = st.car;
    // Space is the handbrake while driving: hard braking with sharper steering.
    const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (input.fire) {
      v.spd *= Math.max(0, 1 - 3.2 * dt);
      driveVehicle(st, v, 0, steer * 1.7, dt);
    } else {
      driveVehicle(st, v, input.up ? 1 : input.down ? -1 : 0, steer, dt);
    }
    st.px = v.x;
    st.py = v.y;
    st.pvx = 0;
    st.pvy = 0;
    st.dirX = Math.cos(v.ang);
    st.dirY = Math.sin(v.ang);
  } else {
    let vx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let vy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (vx !== 0 || vy !== 0) {
      const length = Math.hypot(vx, vy);
      vx /= length;
      vy /= length;
    }
    // Accelerate toward the input vector: 8-way movement with weight.
    const accel = (vx !== 0 || vy !== 0 ? 1100 : 1500) * dt;
    st.pvx += clamp(vx * 172 - st.pvx, -accel, accel);
    st.pvy += clamp(vy * 172 - st.pvy, -accel, accel);
    if (vx === 0 && Math.abs(st.pvx) < 1) st.pvx = 0;
    if (vy === 0 && Math.abs(st.pvy) < 1) st.pvy = 0;

    const nx = st.px + st.pvx * dt;
    const ny = st.py + st.pvy * dt;
    if (!solid(st.city, nx + (st.pvx > 0 ? 8 : st.pvx < 0 ? -8 : 0), st.py)) st.px = nx;
    else st.pvx = 0;
    if (!solid(st.city, st.px, ny + (st.pvy > 0 ? 8 : st.pvy < 0 ? -8 : 0))) st.py = ny;
    else st.pvy = 0;

    if (st.pvx !== 0 || st.pvy !== 0) {
      const len = Math.hypot(st.pvx, st.pvy) || 1;
      st.dirX = st.pvx / len;
      st.dirY = st.pvy / len;
    }
    if (input.fire && st.fireCd <= 0) fire(st);
  }
  st.px = clamp(st.px, 12, WW - 12);
  st.py = clamp(st.py, 12, WH - 12);
}

/** Index of the road edge nearest to a world point, or -1. */
export function nearestRoad(city: City, x: number, y: number): number {
  let best = -1;
  let bestD = Infinity;
  city.roads.forEach((road, index) => {
    const a = city.nodes[road.a];
    const b = city.nodes[road.b];
    if (!a || !b) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = Math.max(1, dx * dx + dy * dy);
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2));
    const d = Math.hypot(x - (a.x + dx * t), y - (a.y + dy * t));
    if (d < bestD) {
      bestD = d;
      best = index;
    }
  });
  return best;
}

/** Which axis is green at a lighted junction: north-south or east-west. */
export function lightPhase(node: number, time: number): "ns" | "ew" {
  return Math.floor((time + node * 1.7) / 5) % 2 === 0 ? "ns" : "ew";
}

export function trafficAI(st: GtaState, v: Vehicle, dt: number): void {
  const city = st.city;
  if (v.road === undefined || !city.roads[v.road]) {
    const found = nearestRoad(city, v.x, v.y);
    if (found < 0) {
      driveVehicle(st, v, -1, 0, dt);
      return;
    }
    v.road = found;
  }
  const road = city.roads[v.road];
  if (!road) {
    vehStep(v, -1, 0, dt);
    return;
  }
  const a = city.nodes[road.a];
  const b = city.nodes[road.b];
  if (!a || !b) return;

  let ang = Math.atan2(b.y - a.y, b.x - a.x);
  if (v.roadDir === undefined) v.roadDir = Math.cos(v.ang - ang) >= 0 ? 1 : -1;
  if (v.roadDir < 0) ang += Math.PI;

  const toNode = v.roadDir > 0 ? road.b : road.a;
  const target = city.nodes[toNode];
  if (!target) return;
  const junction = Math.hypot(v.x - target.x, v.y - target.y);
  v.roadCool = (v.roadCool ?? 0) - dt;

  if (solid(city, target.x, target.y)) {
    // Shoreline or clipped street: turn around instead of driving into water.
    if ((v.roadCool ?? 0) <= 0) {
      v.roadDir = v.roadDir === 1 ? -1 : 1;
      v.roadCool = 1.2;
    }
  } else if (junction < 80 && (v.roadCool ?? 0) <= 0) {
    // Pick the next street when approaching a junction.
    const options = (city.nodeRoads[toNode] ?? []).filter((i) => {
      const opt = city.roads[i];
      const other = opt ? city.nodes[opt.a === toNode ? opt.b : opt.a] : undefined;
      return other ? !solid(city, other.x, other.y) : false;
    });
    if (options.length > 1) {
      const next = options[(rand(st) * options.length) | 0];
      if (next !== undefined && next !== v.road) {
        v.road = next;
        v.roadDir = city.roads[next]?.a === toNode ? 1 : -1;
      }
    } else if (options.length <= 1) {
      v.roadDir = v.roadDir === 1 ? -1 : 1;
    }
    v.roadCool = 1.2;
  }

  const steer = steerSign(v.x, v.y, v.ang, v.x + Math.cos(ang) * 70, v.y + Math.sin(ang) * 70);
  let throttle = Math.abs(steer) > 0 ? 0.3 : 0.55;

  // Stop at a red light before the junction.
  if (junction < 90 && city.lights.includes(toNode)) {
    const phase = lightPhase(toNode, st.time);
    const vertical = Math.abs(Math.sin(ang)) >= Math.abs(Math.cos(ang));
    if (phase !== (vertical ? "ns" : "ew")) throttle = -1;
  }

  // Brake for pedestrians in front instead of running them over.
  const frontX = v.x + Math.cos(v.ang) * 42;
  const frontY = v.y + Math.sin(v.ang) * 42;
  for (const n of st.npcs) {
    if (n.dead) continue;
    if (dist(frontX, frontY, n.x, n.y) < 20) {
      throttle = Math.min(throttle, -0.6);
      break;
    }
  }

  driveVehicle(st, v, throttle, steer, dt);
  if (Math.abs(v.spd) < 8) {
    v.stuck = (v.stuck ?? 0) + dt;
    if (v.stuck > 8) v.dead = true;
  } else {
    v.stuck = 0;
  }
}

export function updateVehicles(st: GtaState, dt: number): void {
  for (const v of st.vehs) {
    if (v.dead) continue;
    if (v !== st.car && v.ai === "traffic") trafficAI(st, v, dt);
    else if (v.ai === "race") {
      const route = raceRoute(st.city);
      const cp = route[Math.min(v.rcp, route.length - 1)];
      if (cp) {
        driveVehicle(st, v, 0.7, steerSign(v.x, v.y, v.ang, cp.x, cp.y), dt);
        if (dist(v.x, v.y, cp.x, cp.y) < 62) {
          v.rcp += 1;
          if (v.rcp >= route.length) v.done = true;
        }
      }
    }
    if (v.hp <= 0) damageVehicle(st, v, 0);
  }

  for (let i = 0; i < st.vehs.length; i += 1) {
    for (let j = i + 1; j < st.vehs.length; j += 1) {
      const a = st.vehs[i];
      const b = st.vehs[j];
      if (!a || !b || a.dead || b.dead || (a !== st.car && b !== st.car)) continue;
      const d = dist(a.x, a.y, b.x, b.y);
      if (d < 34 && d > 0.001) {
        const push = (34 - d) / 2;
        const nx2 = (b.x - a.x) / d;
        const ny2 = (b.y - a.y) / d;
        a.x -= nx2 * push;
        a.y -= ny2 * push;
        b.x += nx2 * push;
        b.y += ny2 * push;
        if (Math.abs(a.spd - b.spd) > 150) {
          a.hp -= 6;
          b.hp -= 6;
          sfx(st, "hit");
        }
        a.spd *= 0.55;
        b.spd *= 0.55;
      }
    }
  }

  for (const v of st.vehs) {
    if (v.dead || Math.abs(v.spd) < 95) continue;
    for (const n of st.npcs) {
      if (!n.dead && dist(v.x, v.y, n.x, n.y) < v.spec.h / 2 + 12) {
        hitNpc(st, n, 999, v === st.car);
      }
    }
    if (!st.car && st.hitCd <= 0 && dist(v.x, v.y, st.px, st.py) < v.spec.h / 2 + 12) {
      damagePlayer(st, Math.abs(v.spd) * 0.12);
      st.hitCd = 0.9;
    }
  }
  st.vehs = st.vehs.filter((v) => !v.dead);
}

export function moveNpc(st: GtaState, n: Npc, tx: number, ty: number, spd: number, dt: number): boolean {
  const dx = tx - n.x;
  const dy = ty - n.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return true;
  const nx = n.x + (dx / d) * spd * dt;
  const ny = n.y + (dy / d) * spd * dt;
  if (!solid(st.city, nx, n.y)) n.x = nx;
  else n.blocked = true;
  if (!solid(st.city, n.x, ny)) n.y = ny;
  else n.blocked = true;
  return false;
}

export function wanderNpc(st: GtaState, n: Npc, spd: number, dt: number): void {
  if (moveNpc(st, n, n.tx, n.ty, spd, dt) || n.blocked || n.cd <= 0) {
    const p = walkTile(st, n.x, n.y, 30, 180);
    if (p) {
      n.tx = p.x;
      n.ty = p.y;
    }
    n.cd = 3 + rand(st) * 4;
  }
}

export function updateNpcs(st: GtaState, dt: number): void {
  const wanted = wantedFromHeat(st.heat);
  for (const n of st.npcs) {
    if (n.dead) continue;
    n.cd -= dt;
    if (n.kind === "civ") {
      if (n.flee > 0) {
        n.flee -= dt;
        moveNpc(st, n, n.x * 2 - st.px, n.y * 2 - st.py, 185, dt);
      } else wanderNpc(st, n, 58, dt);
    } else if (n.kind === "gang") {
      const pd = dist(n.x, n.y, st.px, st.py);
      if (!n.aggro && pd < 250) n.aggro = true;
      if (n.aggro && pd < 480) {
        if (n.gun) {
          if (pd > 170) moveNpc(st, n, st.px, st.py, 128, dt);
          else if (pd < 90) moveNpc(st, n, n.x * 2 - st.px, n.y * 2 - st.py, 100, dt);
          if (n.cd <= 0 && pd < 230) {
            n.cd = 1.2 + rand(st) * 0.5;
            const a = Math.atan2(st.py - n.y, st.px - n.x) + (rand(st) - 0.5) * 0.15;
            st.bullets.push({
              x: n.x + Math.cos(a) * 10,
              y: n.y + Math.sin(a) * 10,
              vx: Math.cos(a) * 560,
              vy: Math.sin(a) * 560,
              dmg: 6,
              life: 0.5,
              who: "e",
            });
            sfx(st, "shot");
          }
        } else if (pd > 26) {
          moveNpc(st, n, st.px, st.py, 132, dt);
        } else if (n.cd <= 0) {
          n.cd = 0.85;
          damagePlayer(st, 9);
          sfx(st, "hit");
        }
      } else if (n.aggro && pd >= 480) n.aggro = false;
      else wanderNpc(st, n, 55, dt);
    } else {
      if (wanted === 0) {
        n.dead = true;
        continue;
      }
      const pd = dist(n.x, n.y, st.px, st.py);
      if (pd > 30) moveNpc(st, n, st.px, st.py, 172 + wanted * 5, dt);
      if (wanted >= 2 && n.cd <= 0 && pd < 260) {
        n.cd = 1.0 + rand(st) * 0.4;
        const a = Math.atan2(st.py - n.y, st.px - n.x) + (rand(st) - 0.5) * 0.12;
        st.bullets.push({
          x: n.x + Math.cos(a) * 10,
          y: n.y + Math.sin(a) * 10,
          vx: Math.cos(a) * 600,
          vy: Math.sin(a) * 600,
          dmg: 8,
          life: 0.48,
          who: "e",
        });
        sfx(st, "shot");
      }
    }
    n.blocked = false;
  }
  st.npcs = st.npcs.filter((n) => !n.dead);
}

export function updateBullets(st: GtaState, dt: number): void {
  for (const b of st.bullets) {
    b.life -= dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.life <= 0 || solid(st.city, b.x, b.y)) {
      b.dead = true;
      continue;
    }
    if (b.who === "p") {
      for (const n of st.npcs) {
        if (!n.dead && dist(b.x, b.y, n.x, n.y) < (n.kind === "civ" ? 9 : 11)) {
          hitNpc(st, n, b.dmg, true);
          b.dead = true;
          sfx(st, "hit");
          break;
        }
      }
      if (!b.dead) {
        for (const v of st.vehs) {
          if (!v.dead && v !== st.car && dist(b.x, b.y, v.x, v.y) < v.spec.w / 2) {
            damageVehicle(st, v, b.dmg);
            b.dead = true;
            break;
          }
        }
      }
    } else if (!st.car && dist(b.x, b.y, st.px, st.py) < 10) {
      damagePlayer(st, b.dmg);
      b.dead = true;
      sfx(st, "hit");
    }
  }
  st.bullets = st.bullets.filter((b) => !b.dead);
}

export function updatePickups(st: GtaState, dt: number): void {
  for (const p of st.pickups) {
    if (!p.on) {
      p.t -= dt;
      if (p.t <= 0 && !p.temp) p.on = true;
      continue;
    }
    if (dist(st.px, st.py, p.x, p.y) < 30) {
      p.on = false;
      p.t = 25;
      st.money += p.v;
      st.earned += p.v;
      toast(st, `Picked up $${p.v}.`);
    }
  }
  st.pickups = st.pickups.filter((p) => !p.temp || p.on);
}

export function busted(st: GtaState): void {
  st.arrest = 0;
  st.heat = 0;
  if (st.mission && st.mission.d.failBust) {
    failMission(st, "You got busted.");
    return;
  }
  const fine = Math.ceil(st.money * 0.15);
  st.money -= fine;
  st.car = null;
  const pd = st.city.pois["pd"];
  st.px = (pd?.dx ?? 0) + 50;
  st.py = (pd?.dy ?? 0) + 40;
  sfx(st, "siren");
  toast(st, `Busted! The cops took a $${fine} fine.`);
  emit(st, { type: "busted", fine });
}

export function updateWanted(st: GtaState, dt: number): void {
  const wanted = wantedFromHeat(st.heat);
  let cops = 0;
  let near = false;
  let close = false;
  for (const n of st.npcs) {
    if (n.kind !== "cop" || n.dead) continue;
    cops += 1;
    const d = dist(n.x, n.y, st.px, st.py);
    if (d < 460) near = true;
    if (d < 34 && !st.car) close = true;
  }
  st.copCd -= dt;
  if (!st.cheats.noCops && cops < copCount(wanted) && st.copCd <= 0) {
    spawnCop(st);
    st.copCd = 1.1;
  }
  if (!near && st.time - st.lastCrime > 3 && st.heat > 0) {
    st.heat = Math.max(0, st.heat - 10 * dt);
  }
  if (close) {
    st.arrest += dt;
    if (st.arrest >= 1.15) busted(st);
  } else {
    st.arrest = Math.max(0, st.arrest - dt * 1.6);
  }
}

/* ------------------------------------------------------------------ */
/* Missions                                                           */
/* ------------------------------------------------------------------ */

export function startMission(st: GtaState, d: MissionDef): void {
  st.mission = {
    d,
    si: 0,
    killed: 0,
    prog: 0,
    t: d.time ?? 0,
    car: null,
    next: false,
    startT: st.time,
  };
  if (d.car) {
    const spec = VEHICLES.find((v) => v.id === d.car?.[0]) ?? VEHICLES[0];
    if (spec) {
      const v = makeVehicle(st, spec, d.car[1] * T, d.car[2] * T, -Math.PI / 2, { mission: true });
      st.mission.car = v;
      st.vehs.push(v);
      if (d.ambush) {
        for (let i = 0; i < d.ambush; i += 1) spawnGang(st, true, { x: v.x, y: v.y });
      }
    }
  }
  if (d.heat) addHeat(st, d.heat);
  const first = d.steps[0];
  if (first && first.k === "kill") {
    for (let i = 0; i < (first.n ?? 0); i += 1) spawnGang(st, true);
  }
  toast(st, `Job started: ${d.name}.`);
}

export function completeMission(st: GtaState): void {
  const mission = st.mission;
  if (!mission) return;
  const d = mission.d;
  st.money += d.reward;
  st.earned += d.reward;
  st.done += 1;
  if (mission.car) mission.car.mission = false;
  st.mission = null;
  sfx(st, "job");
  const seconds = Math.max(1, Math.round((st.time - mission.startT) * 10) / 10);
  emit(st, {
    type: "mission-complete",
    level: st.done,
    name: d.name,
    reward: d.reward,
    seconds,
  });
  if (st.done === CAMPAIGN_TOTAL) emit(st, { type: "campaign-complete" });
}

export function failMission(st: GtaState, reason: string): void {
  if (!st.mission) return;
  st.mission = null;
  sfx(st, "siren");
  emit(st, { type: "mission-failed", reason });
}

export function stepPoint(st: GtaState, step: MissionStep): Vec | null {
  if (step.poi) {
    const p = st.city.pois[step.poi];
    return p ? { x: p.dx, y: p.dy } : null;
  }
  if (step.k === "car" && st.mission?.car) return { x: st.mission.car.x, y: st.mission.car.y };
  return null;
}

export function tickMission(st: GtaState, dt: number): void {
  st.offerCd -= dt;
  const mission = st.mission;
  if (!mission) {
    const bar = st.city.pois["bar"];
    if (
      !st.down &&
      bar &&
      st.done < 1000000 &&
      st.offerCd <= 0 &&
      dist(st.px, st.py, bar.dx, bar.dy) < 60
    ) {
      st.offerCd = 8;
      emit(st, { type: "at-bar" });
    }
    return;
  }

  const d = mission.d;
  const step = d.steps[mission.si];
  if (!step) return;

  if (d.time) {
    mission.t -= dt;
    if (mission.t <= 0) {
      failMission(st, "Out of time.");
      return;
    }
  }
  if (d.protect && mission.car && mission.car.hp <= 0) {
    failMission(st, "The vehicle was wrecked.");
    return;
  }

  const poiPoint = step.poi ? st.city.pois[step.poi] : null;
  if (step.k === "goto" && poiPoint && dist(st.px, st.py, poiPoint.dx, poiPoint.dy) < (step.r ?? 60)) {
    mission.next = true;
  } else if (step.k === "car" && st.car && st.car === mission.car) {
    mission.next = true;
  } else if (
    step.k === "drive" &&
    st.car &&
    (!mission.car || st.car === mission.car) &&
    poiPoint &&
    dist(st.px, st.py, poiPoint.dx, poiPoint.dy) < (step.r ?? 65)
  ) {
    mission.next = true;
  } else if (step.k === "kill" && mission.killed >= (step.n ?? 0)) {
    mission.next = true;
  } else if (step.k === "evade" && st.heat <= 0) {
    mission.next = true;
  } else if (step.k === "rob" || step.k === "hold") {
    if (poiPoint && dist(st.px, st.py, poiPoint.dx, poiPoint.dy) < (step.r ?? 80)) {
      mission.prog += dt;
      if (mission.prog >= (step.sec ?? 5)) {
        if (step.k === "rob") {
          addHeat(st, HEAT.rob);
          sfx(st, "siren");
          toast(st, "Vault cracked! Run!");
        }
        mission.next = true;
      }
    } else {
      mission.prog = Math.max(0, mission.prog - dt * 2);
    }
  }

  if (mission.next) {
    mission.next = false;
    mission.prog = 0;
    mission.si += 1;
    sfx(st, "door");
    if (mission.si >= d.steps.length) completeMission(st);
  }
}

/* ------------------------------------------------------------------ */
/* Side jobs                                                          */
/* ------------------------------------------------------------------ */

const raceCache = new WeakMap<City, Vec[]>();

/** Race checkpoints: street nodes spread around the map, in driving order. */
export function raceRoute(city: City): Vec[] {
  const cached = raceCache.get(city);
  if (cached) return cached;
  const cx = WW / 2;
  const cy = WH / 2;
  const sorted = city.nodes
    .filter((node) => !solid(city, node.x, node.y))
    .map((node) => ({ node, angle: Math.atan2(node.y - cy, node.x - cx) }))
    .sort((l, r) => l.angle - r.angle);
  const count = Math.min(8, sorted.length);
  const out: Vec[] = [];
  for (let k = 0; k < count; k += 1) {
    const pick = sorted[Math.round((k * sorted.length) / count) % sorted.length];
    if (pick) out.push({ x: pick.node.x, y: pick.node.y });
  }
  raceCache.set(city, out);
  return out;
}

/** Taxi pick/drop pairs at shop frontages. */
export function farePoints(city: City): Vec[] {
  const out: Vec[] = [];
  for (const key of ["bank", "bar", "mart", "pd", "garage", "safe"] as const) {
    const poi = city.pois[key];
    if (poi) out.push({ x: poi.dx, y: poi.dy });
  }
  return out;
}

/** Delivery destinations at industrial frontages. */
export function dropPoints(city: City): Vec[] {
  const out: Vec[] = [];
  for (const key of ["docks", "ware", "depot"] as const) {
    const poi = city.pois[key];
    if (poi) out.push({ x: poi.dx, y: poi.dy });
  }
  return out;
}

export function sidePoints(city: City): { race: Vec; taxi: Vec; deliv: Vec } {
  const depot = city.pois["depot"];
  const race = raceRoute(city)[0] ?? { x: WW / 2, y: WH / 2 };
  const taxi = farePoints(city)[0] ?? { x: WW / 2, y: WH / 2 };
  return {
    race,
    taxi,
    deliv: { x: depot?.dx ?? 0, y: depot?.dy ?? 0 },
  };
}

export function sidePoint(st: GtaState): { x: number; y: number; label: string } | null {
  const side = st.side;
  if (!side) return null;
  if (side.kind === "race") {
    const route = raceRoute(st.city);
    const cp = route[Math.min(side.cp, route.length - 1)];
    return cp ? { x: cp.x, y: cp.y, label: `CP ${side.cp + 1}/${route.length}` } : null;
  }
  if (side.kind === "taxi") {
    const fares = farePoints(st.city);
    const f = fares[side.fare * 2 + (side.phase === 1 ? 1 : 0)] ?? fares[side.fare * 2];
    return f
      ? { x: f.x, y: f.y, label: side.phase === 0 ? "PICK UP" : "DROP OFF" }
      : null;
  }
  if (side.phase === 0) {
    const p = sidePoints(st.city).deliv;
    return { x: p.x, y: p.y, label: "PICK UP" };
  }
  const drops = dropPoints(st.city);
  const d = drops[side.drop];
  return d ? { x: d.x, y: d.y, label: `DROP ${side.drop + 1}/${drops.length}` } : null;
}

export function tickSide(st: GtaState, dt: number): void {
  st.sideCd -= dt;
  const side = st.side;
  if (side) {
    if (side.kind === "race") {
      const route = raceRoute(st.city);
      const cp = route[Math.min(side.cp, route.length - 1)];
      if (cp && st.car && dist(st.px, st.py, cp.x, cp.y) < 60) {
        side.cp += 1;
        sfx(st, "door");
        if (side.cp >= route.length) {
          const pay = raceReward(1);
          st.money += pay;
          st.earned += pay;
          st.vehs = st.vehs.filter((v) => v.ai !== "race");
          st.side = null;
          st.sideCd = 3;
          sfx(st, "cash");
          toast(st, `Race complete! $${pay}`);
        }
      }
    } else if (side.kind === "taxi") {
      const fares = farePoints(st.city);
      const pickFare = fares[side.fare * 2];
      const dropFare = fares[side.fare * 2 + 1] ?? fares[0];
      if (!pickFare || !dropFare) {
        st.side = null;
        return;
      }
      const pick = pickFare;
      const drop = dropFare;
      if (side.phase === 0) {
        if (st.car === side.taxi && dist(st.px, st.py, pick.x, pick.y) < 48) {
          side.wait += dt;
          if (side.wait > 0.7) {
            side.wait = 0;
            side.phase = 1;
            sfx(st, "door");
            toast(st, "Passenger aboard. Drive to the drop.");
          }
        }
      } else if (st.car === side.taxi && dist(st.px, st.py, drop.x, drop.y) < 48) {
        const pay = fareCalc(dist(pick.x, pick.y, drop.x, drop.y));
        st.money += pay;
        st.earned += pay;
        sfx(st, "cash");
        side.fare += 1;
        side.phase = 0;
        side.wait = 0;
        if (side.fare >= 3) {
          st.money += 100;
          st.earned += 100;
          st.side = null;
          st.sideCd = 3;
          toast(st, "Taxi shift done. $100 bonus.");
        } else {
          toast(st, `Fare paid $${pay}. Next pickup!`);
        }
      }
    } else {
      if (side.phase === 0) {
        const point = sidePoints(st.city).deliv;
        if (dist(st.px, st.py, point.x, point.y) < 55) {
          side.phase = 1;
          sfx(st, "door");
          toast(st, "Package loaded. Three drops, hurry!");
        }
      } else {
        side.t -= dt;
        const drops = dropPoints(st.city);
        const dpt = drops[side.drop];
        if (!dpt) {
          st.side = null;
          return;
        }
        if (dist(st.px, st.py, dpt.x, dpt.y) < 50) {
          side.drop += 1;
          sfx(st, "door");
          if (side.drop >= drops.length) {
            st.money += 400;
            st.earned += 400;
            st.side = null;
            st.sideCd = 3;
            sfx(st, "cash");
            toast(st, "All drops done. $400.");
          } else {
            toast(st, `Drop ${side.drop}/${drops.length} done.`);
          }
        } else if (side.t <= 0) {
          st.side = null;
          st.sideCd = 3;
          toast(st, "Delivery failed. Too slow.");
        }
      }
    }
    return;
  }

  if (!st.mission && !st.down && st.sideCd <= 0) {
    const points = sidePoints(st.city);
    if (dist(st.px, st.py, points.race.x, points.race.y) < 55) {
      if (!st.car) {
        st.sideCd = 2.5;
        toast(st, "You need a car for the street race.");
        return;
      }
      st.side = { kind: "race", cp: 0 };
      sfx(st, "job");
      toast(st, `Street race! Hit all ${raceRoute(st.city).length} checkpoints.`);
    } else if (dist(st.px, st.py, points.taxi.x, points.taxi.y) < 55) {
      const spec = VEHICLES[0];
      if (!spec) return;
      const taxi = makeVehicle(st, { ...spec, col: "#facc15", label: "Taxi" }, points.taxi.x, points.taxi.y + 30, 0, {
        owned: true,
      });
      st.vehs.push(taxi);
      st.side = { kind: "taxi", fare: 0, phase: 0, wait: 0, taxi };
      sfx(st, "job");
      toast(st, "Taxi shift! Get in the marked cab and pick up fares.");
    } else if (dist(st.px, st.py, points.deliv.x, points.deliv.y) < 55) {
      st.side = { kind: "deliv", drop: 0, phase: 0, t: 130 };
      sfx(st, "job");
      toast(st, "Delivery job. Grab the package at the depot.");
    }
  }
}

/* ------------------------------------------------------------------ */
/* World upkeep                                                       */
/* ------------------------------------------------------------------ */

export function respawn(st: GtaState): void {
  st.money -= Math.ceil(st.money * 0.1);
  st.hp = 100;
  st.heat = 0;
  st.arrest = 0;
  st.car = null;
  st.down = false;
  st.pvx = 0;
  st.pvy = 0;
  const pd = st.city.pois["pd"];
  const spot = openSpot(st.city, (pd?.dx ?? 0) + 50, (pd?.dy ?? 0) + 40, 22);
  st.px = spot.x;
  st.py = spot.y;
}

export function maintain(st: GtaState, dt: number): void {
  st.civCd -= dt;
  let civs = 0;
  let gangs = 0;
  for (const n of st.npcs) {
    if (n.kind === "civ") {
      civs += 1;
      if (dist(n.x, n.y, st.px, st.py) > 950) n.dead = true;
    } else if (n.kind === "gang" && !n.m) {
      gangs += 1;
    }
  }
  if (civs < 12 && st.civCd <= 0) {
    spawnCiv(st, true);
    st.civCd = 0.4;
  }
  if (gangs < 5 && st.civCd <= 0) spawnGang(st, false);
  let traffic = 0;
  for (const v of st.vehs) {
    if (v.ai !== "traffic" || v.dead) continue;
    if (dist(v.x, v.y, st.px, st.py) > 1250) v.dead = true;
    else traffic += 1;
  }
  if (traffic < 10 && st.civCd <= 0 && CITY_LAYERS.vehicles) spawnTraffic(st);
}

/** One simulation tick. The scene only calls this while no dialog/pause is open. */
export function stepGame(st: GtaState, dt: number, input: InputState): void {
  if (st.down) return;
  st.time += dt;
  updatePlayer(st, dt, input);
  updateVehicles(st, dt);
  updateNpcs(st, dt);
  updateBullets(st, dt);
  updatePickups(st, dt);
  updateWanted(st, dt);
  tickMission(st, dt);
  tickSide(st, dt);
  maintain(st, dt);
  for (const f of st.fxs) f.t += dt;
  st.fxs = st.fxs.filter((f) => f.t < f.dur);
}

/* ------------------------------------------------------------------ */
/* Cheats                                                             */
/* ------------------------------------------------------------------ */

export type CheatToggle = keyof CheatFlags;
export type CheatAction = "heal" | "cash" | "cool" | "finish";

export const CHEAT_TOGGLES: readonly (readonly [CheatToggle, string])[] = [
  ["god", "Invincible"],
  ["noHeat", "No wanted level"],
  ["noCops", "No cop spawns"],
  ["infiniteAmmo", "Infinite ammo"],
];

export const CHEAT_ACTIONS: readonly (readonly [CheatAction, string])[] = [
  ["heal", "Full health + armor"],
  ["cash", "+1000 cash"],
  ["cool", "Clear heat"],
  ["finish", "Finish current job"],
];

export function toggleCheat(st: GtaState, key: CheatToggle): boolean {
  st.cheats[key] = !st.cheats[key];
  st.cheatUsed = true;
  return st.cheats[key];
}

export function runCheatAction(st: GtaState, action: CheatAction): void {
  st.cheatUsed = true;
  if (action === "heal") {
    st.hp = 100;
    st.armor = 120;
    toast(st, "Health restored.");
  } else if (action === "cash") {
    st.money += 1000;
    st.earned += 1000;
    toast(st, "+$1000 added.");
  } else if (action === "cool") {
    st.heat = 0;
    toast(st, "Heat cleared.");
  } else if (st.mission) {
    completeMission(st);
  } else {
    toast(st, "No active job.");
  }
}

/* ------------------------------------------------------------------ */
/* Hint + HUD snapshot                                                */
/* ------------------------------------------------------------------ */

export function hintText(st: GtaState): string {
  if (st.mission) {
    const step = st.mission.d.steps[st.mission.si];
    if (step) {
      let text = `Level ${st.done + 1}: ${step.t}`;
      if (step.k === "kill") {
        text += ` (${Math.max(0, (step.n ?? 0) - st.mission.killed)} left)`;
      }
      if (step.k === "rob" || step.k === "hold") {
        text += ` (${Math.max(0, Math.ceil((step.sec ?? 0) - st.mission.prog))}s)`;
      }
      return text;
    }
  }
  if (st.side) {
    const point = sidePoint(st);
    return `Side job: ${point?.label ?? st.side.kind}`;
  }
  return `Meet Vinnie at the bar (yellow marker) for level ${st.done + 1}.`;
}

export interface HudSnapshot {
  level: string;
  cash: string;
  hp: string;
  armor: string;
  med: string;
  wanted: string;
  weapon: string;
  time: string;
  objective: string;
  best: string;
}

function stars(wanted: number): string {
  const full = "\u2605";
  const empty = "\u2606";
  const n = clamp(Math.round(wanted), 0, 5);
  return full.repeat(n) + empty.repeat(5 - n);
}

export function hudSnapshot(st: GtaState, bestSeconds: number | null): HudSnapshot {
  const level = st.done + 1;
  const endless = level > CAMPAIGN_TOTAL;
  const weapon = WEAPONS[st.cur] ?? WEAPONS[0];
  let timer = 0;
  if (st.mission && st.mission.d.time) timer = st.mission.t;
  else if (st.side && st.side.kind === "deliv" && st.side.phase === 1) timer = st.side.t;

  let objective = "";
  if (st.mission) {
    const m = st.mission;
    const step = m.d.steps[m.si];
    objective = `Lv ${level} ${m.d.name}: ${step?.t ?? ""}`;
    if (step?.k === "kill") objective += ` (${Math.max(0, (step.n ?? 0) - m.killed)} left)`;
    if (step?.k === "rob" || step?.k === "hold") {
      objective += ` (${Math.max(0, Math.ceil((step.sec ?? 0) - m.prog))}s)`;
    }
  } else if (st.side) {
    const point = sidePoint(st);
    objective = `Side job: ${point?.label ?? st.side.kind}`;
  } else {
    objective = `Meet Vinnie at the bar for level ${level}${endless ? " (Endless)" : `/${CAMPAIGN_TOTAL}`}.`;
  }

  return {
    level: endless ? `E${level - CAMPAIGN_TOTAL}` : `${level}/${CAMPAIGN_TOTAL}`,
    cash: `$${Math.floor(st.money)}`,
    hp: String(Math.max(0, Math.ceil(st.hp))),
    armor: String(Math.max(0, Math.ceil(st.armor))),
    med: String(st.medkits),
    wanted: stars(wantedFromHeat(st.heat)),
    weapon: weapon ? `${weapon.label}${weapon.pel ? ` ${st.ammo[weapon.id] ?? 0}` : ""}` : "-",
    time: timer > 0 ? String(Math.ceil(timer)) : "-",
    objective,
    best: bestSeconds === null ? "\u2013" : `${bestSeconds}s`,
  };
}

/* ------------------------------------------------------------------ */
/* Save / load (legacy doSave/doLoad payload)                          */
/* ------------------------------------------------------------------ */

export interface SavedRun {
  money?: number;
  hp?: number;
  armor?: number;
  medkits?: number;
  weapons?: string[];
  cur?: number;
  ammo?: Record<string, number>;
  done?: number;
  ownedCars?: string[];
  kills?: number;
  earned?: number;
  px?: number;
  py?: number;
}

export function exportRun(st: GtaState): string {
  const data: SavedRun = {
    money: st.money,
    hp: st.hp,
    armor: st.armor,
    medkits: st.medkits,
    weapons: [...st.weapons],
    cur: st.cur,
    ammo: { ...st.ammo },
    done: st.done,
    ownedCars: [...st.ownedCars],
    kills: st.kills,
    earned: st.earned,
    px: st.px,
    py: st.py,
  };
  return JSON.stringify(data);
}

/** Applies a save payload; invalid values fall back to the current state. */
export function importRun(st: GtaState, raw: string): boolean {
  let data: SavedRun;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return false;
    data = parsed as SavedRun;
  } catch {
    return false;
  }
  if (typeof data.money === "number" && Number.isFinite(data.money)) st.money = data.money;
  if (typeof data.hp === "number" && Number.isFinite(data.hp)) st.hp = clamp(data.hp, 1, 100);
  if (typeof data.armor === "number" && Number.isFinite(data.armor)) st.armor = clamp(data.armor, 0, 120);
  if (typeof data.medkits === "number" && Number.isFinite(data.medkits)) {
    st.medkits = clamp(Math.floor(data.medkits), 0, 5);
  }
  if (typeof data.done === "number" && Number.isFinite(data.done)) {
    st.done = clamp(Math.floor(data.done), 0, 99999);
  }
  if (typeof data.kills === "number" && Number.isFinite(data.kills)) st.kills = Math.max(0, Math.floor(data.kills));
  if (typeof data.earned === "number" && Number.isFinite(data.earned)) {
    st.earned = Math.max(0, data.earned);
  }
  if (typeof data.cur === "number") st.cur = clamp(Math.floor(data.cur), 0, WEAPONS.length - 1);
  if (Array.isArray(data.weapons)) {
    st.weapons = data.weapons.filter((w): w is string => WEAPONS.some((x) => x.id === w));
    if (!st.weapons.includes("fist")) st.weapons.unshift("fist");
  }
  if (Array.isArray(data.ownedCars)) {
    st.ownedCars = data.ownedCars.filter((v): v is string => VEHICLES.some((x) => x.id === v));
  }
  if (data.ammo) {
    for (const key of Object.keys(st.ammo)) {
      const value = data.ammo[key];
      if (typeof value === "number" && Number.isFinite(value)) st.ammo[key] = Math.max(0, Math.floor(value));
    }
  }
  if (typeof data.px === "number" && Number.isFinite(data.px)) st.px = clamp(data.px, 12, WW - 12);
  if (typeof data.py === "number" && Number.isFinite(data.py)) st.py = clamp(data.py, 12, WH - 12);
  st.heat = 0;
  st.arrest = 0;
  st.car = null;
  st.pvx = 0;
  st.pvy = 0;
  st.mission = null;
  st.side = null;
  for (const v of st.vehs) v.mission = false;
  st.vehs = st.vehs.filter((v) => v.ai !== "race");
  st.down = false;
  return true;
}
