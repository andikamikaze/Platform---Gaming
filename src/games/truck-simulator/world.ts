/*
 * Truck Simulator world: one continuous intercity road network in metres,
 * shared by the physics, the traffic AI, the renderer and the tests.
 *
 * The map is built once from handcrafted seeds in world-data.ts: the toll ring,
 * city street grids and industrial facilities. Buildings are indexed in a
 * coarse grid so collision queries stay cheap on a 12 x 8 km map.
 *
 * No Phaser, no DOM: everything here is a pure function of the seeds.
 */
import { CITY_SEEDS, MAIN_ROADS, POI_SEEDS, type PoiSeed } from "./world-data";
import { hashSeed, mulberry32 } from "./rng";

export interface Vec {
  x: number;
  y: number;
}

export const WORLD_W = 12000;
export const WORLD_H = 8000;
/** Renderer scale: world metres to Phaser pixels. */
export const PX_PER_M = 7;

export type RoadKind = "toll" | "artery" | "street" | "industrial" | "dirt";

export const ROAD_WIDTH: Record<RoadKind, number> = {
  toll: 14,
  artery: 11,
  street: 8,
  industrial: 10,
  dirt: 7,
};

/** Legal speed limit in km/h per road class. */
export const ROAD_LIMIT: Record<RoadKind, number> = {
  toll: 100,
  artery: 70,
  street: 45,
  industrial: 35,
  dirt: 30,
};

export function vec(x: number, y: number): Vec {
  return { x, y };
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/** Shortest angular difference, wrapped to (-PI, PI]. */
export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/* ------------------------------- world types ------------------------------ */

export interface Road {
  id: string;
  kind: RoadKind;
  points: Vec[];
}

export interface City {
  id: string;
  name: string;
  x: number;
  y: number;
  r: number;
}

export type PoiKind =
  | "warehouse"
  | "industry"
  | "fuel"
  | "rest"
  | "workshop"
  | "dealer"
  | "toll"
  | "weigh"
  | "harbor"
  | "depot";

/** An axis-aligned loading bay. `angle` is the heading a parked truck faces. */
export interface Dock {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
}

export interface Poi {
  id: string;
  kind: PoiKind;
  name: string;
  city: string | null;
  x: number;
  y: number;
  dock?: Dock;
  /** Interaction radius for facilities without a dock (fuel, rest, toll...). */
  radius?: number;
}

export type BuildingKind =
  | "house"
  | "shop"
  | "block"
  | "shed"
  | "warehouse"
  | "industry"
  | "station"
  | "garage"
  | "dealer"
  | "workshop"
  | "toll"
  | "weigh";

export interface Building {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: BuildingKind;
}

/** Non-colliding city block ground: paved yard or a small park. */
export interface Lot {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "yard" | "park";
}

export interface GraphEdge {
  to: string;
  length: number;
  /** Traversal time in seconds at the legal limit. */
  time: number;
  roadId: string;
  kind: RoadKind;
}

export interface GraphNode {
  id: string;
  x: number;
  y: number;
  edges: GraphEdge[];
}

export interface World {
  width: number;
  height: number;
  roads: Road[];
  cities: City[];
  pois: Poi[];
  buildings: Building[];
  lots: Lot[];
  graph: Map<string, GraphNode>;
  index: Map<string, number[]>;
}

/* ------------------------------- road graph ------------------------------- */

export function nodeKey(x: number, y: number): string {
  return `${Math.round(x * 10)}:${Math.round(y * 10)}`;
}

function buildGraph(roads: readonly Road[]): Map<string, GraphNode> {
  const graph = new Map<string, GraphNode>();
  const ensure = (p: Vec): GraphNode => {
    const id = nodeKey(p.x, p.y);
    let node = graph.get(id);
    if (!node) {
      node = { id, x: p.x, y: p.y, edges: [] };
      graph.set(id, node);
    }
    return node;
  };
  for (const road of roads) {
    for (let i = 0; i < road.points.length - 1; i += 1) {
      const a = road.points[i];
      const b = road.points[i + 1];
      if (!a || !b) continue;
      const length = dist(a, b);
      if (length < 0.5) continue;
      const na = ensure(a);
      const nb = ensure(b);
      const time = length / ((ROAD_LIMIT[road.kind] * 1000) / 3600);
      na.edges.push({ to: nb.id, length, time, roadId: road.id, kind: road.kind });
      nb.edges.push({ to: na.id, length, time, roadId: road.id, kind: road.kind });
    }
  }
  return graph;
}

/* ------------------------------ spatial index ----------------------------- */

const CELL = 250;

function cellKey(cx: number, cy: number): string {
  return `${cx}:${cy}`;
}

function indexBuildings(buildings: readonly Building[]): Map<string, number[]> {
  const index = new Map<string, number[]>();
  for (let i = 0; i < buildings.length; i += 1) {
    const b = buildings[i];
    if (!b) continue;
    const x0 = Math.floor(b.x / CELL);
    const y0 = Math.floor(b.y / CELL);
    const x1 = Math.floor((b.x + b.w) / CELL);
    const y1 = Math.floor((b.y + b.h) / CELL);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cx = x0; cx <= x1; cx += 1) {
        const key = cellKey(cx, cy);
        const list = index.get(key);
        if (list) list.push(i);
        else index.set(key, [i]);
      }
    }
  }
  return index;
}

function circleRect(x: number, y: number, r: number, b: Building): boolean {
  const nx = clamp(x, b.x, b.x + b.w);
  const ny = clamp(y, b.y, b.y + b.h);
  const dx = x - nx;
  const dy = y - ny;
  return dx * dx + dy * dy < r * r;
}

/** True when a circle at (x, y) overlaps any building. */
export function solidAt(world: World, x: number, y: number, r: number): boolean {
  const cx = Math.floor(x / CELL);
  const cy = Math.floor(y / CELL);
  for (let oy = -1; oy <= 1; oy += 1) {
    for (let ox = -1; ox <= 1; ox += 1) {
      const list = world.index.get(cellKey(cx + ox, cy + oy));
      if (!list) continue;
      for (const i of list) {
        const b = world.buildings[i];
        if (b && circleRect(x, y, r, b)) return true;
      }
    }
  }
  return false;
}

/* --------------------------------- roads ---------------------------------- */

export interface RoadPoint {
  road: Road;
  /** Index of the segment start point. */
  seg: number;
  x: number;
  y: number;
  t: number;
  dist: number;
}

/** Nearest point on any road polyline, or null when nothing is within `max`. */
export function nearestRoadPoint(world: World, p: Vec, max = 400): RoadPoint | null {
  let best: RoadPoint | null = null;
  for (const road of world.roads) {
    for (let i = 0; i < road.points.length - 1; i += 1) {
      const a = road.points[i];
      const b = road.points[i + 1];
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-6) continue;
      const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0, 1);
      const x = a.x + dx * t;
      const y = a.y + dy * t;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d > max) continue;
      if (!best || d < best.dist) best = { road, seg: i, x, y, t, dist: d };
    }
  }
  return best;
}

/** Road surface under a point, or null when off-road. */
export function roadAt(world: World, p: Vec, max = 400): RoadPoint | null {
  const hit = nearestRoadPoint(world, p, max);
  if (!hit) return null;
  return hit.dist <= ROAD_WIDTH[hit.road.kind] / 2 + 3 ? hit : null;
}

export function speedLimitAt(world: World, p: Vec): number {
  return roadAt(world, p)?.road.kind ? ROAD_LIMIT[roadAt(world, p)!.road.kind] : 40;
}

/* -------------------------------- routing --------------------------------- */

export interface Route {
  points: Vec[];
  length: number;
  timeSec: number;
}

interface HeapEntry {
  d: number;
  id: string;
}

function heapPush(heap: HeapEntry[], entry: HeapEntry): void {
  heap.push(entry);
  let i = heap.length - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    const a = heap[parent];
    const b = heap[i];
    if (!a || !b || a.d <= b.d) break;
    heap[parent] = b;
    heap[i] = a;
    i = parent;
  }
}

function heapPop(heap: HeapEntry[]): HeapEntry | undefined {
  const top = heap[0];
  const last = heap.pop();
  if (heap.length > 0 && last) {
    heap[0] = last;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1;
      const r = l + 1;
      let m = i;
      const left = heap[l];
      const right = heap[r];
      const current = heap[m];
      if (left && current && left.d < current.d) m = l;
      const mid = heap[m];
      if (right && mid && right.d < mid.d) m = r;
      if (m === i) break;
      const a = heap[m];
      const b = heap[i];
      if (!a || !b) break;
      heap[m] = b;
      heap[i] = a;
      i = m;
    }
  }
  return top;
}

function dijkstra(world: World, from: string, to: string): string[] | null {
  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const heap: HeapEntry[] = [];
  dist.set(from, 0);
  heapPush(heap, { d: 0, id: from });
  while (heap.length > 0) {
    const entry = heapPop(heap);
    if (!entry) break;
    if (entry.d > (dist.get(entry.id) ?? Infinity)) continue;
    if (entry.id === to) {
      const path: string[] = [to];
      let cur = to;
      for (;;) {
        const p = prev.get(cur);
        if (!p) break;
        path.push(p);
        cur = p;
      }
      return path.reverse();
    }
    const node = world.graph.get(entry.id);
    if (!node) continue;
    for (const edge of node.edges) {
      const nd = entry.d + edge.time;
      if (nd < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, nd);
        prev.set(edge.to, entry.id);
        heapPush(heap, { d: nd, id: edge.to });
      }
    }
  }
  return null;
}

/** Road route between two free points, or null when the network cannot connect them. */
export function routeBetween(world: World, from: Vec, to: Vec): Route | null {
  const a = nearestRoadPoint(world, from);
  const b = nearestRoadPoint(world, to);
  if (!a || !b) return null;
  const aStart = a.road.points[a.seg];
  const aEnd = a.road.points[a.seg + 1];
  const bStart = b.road.points[b.seg];
  const bEnd = b.road.points[b.seg + 1];
  if (!aStart || !aEnd || !bStart || !bEnd) return null;

  let best: { points: Vec[]; length: number; timeSec: number } | null = null;
  const endsA = [
    { p: aStart, d: dist(a, aStart) },
    { p: aEnd, d: dist(a, aEnd) },
  ];
  const endsB = [
    { p: bStart, d: dist(b, bStart) },
    { p: bEnd, d: dist(b, bEnd) },
  ];
  for (const ea of endsA) {
    for (const eb of endsB) {
      const na = nodeKey(ea.p.x, ea.p.y);
      const nb = nodeKey(eb.p.x, eb.p.y);
      const path = dijkstra(world, na, nb);
      if (!path) continue;
      const points: Vec[] = [{ x: from.x, y: from.y }, { x: a.x, y: a.y }];
      for (const id of path) {
        const node = world.graph.get(id);
        if (node) points.push({ x: node.x, y: node.y });
      }
      points.push({ x: b.x, y: b.y }, { x: to.x, y: to.y });
      let length = 0;
      let timeSec = 0;
      for (let i = 0; i < points.length - 1; i += 1) {
        const p = points[i];
        const q = points[i + 1];
        if (!p || !q) continue;
        const seg = dist(p, q);
        length += seg;
        const road = nearestRoadPoint(world, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, 60);
        const kmh = road ? ROAD_LIMIT[road.road.kind] : 40;
        timeSec += seg / ((kmh * 1000) / 3600);
      }
      if (!best || timeSec < best.timeSec) {
        best = { points, length, timeSec };
      }
    }
  }
  return best;
}

/* ---------------------------------- POIs ---------------------------------- */

export function poisOfKind(world: World, kind: PoiKind): Poi[] {
  return world.pois.filter((poi) => poi.kind === kind);
}

export function poiById(world: World, id: string): Poi | null {
  return world.pois.find((poi) => poi.id === id) ?? null;
}

/** Nearest POI of any of the given kinds within `max` metres. */
export function nearestPoi(
  world: World,
  p: Vec,
  kinds: readonly PoiKind[],
  max = 120,
): Poi | null {
  let best: Poi | null = null;
  let bestDist = max;
  for (const poi of world.pois) {
    if (!kinds.includes(poi.kind)) continue;
    const d = Math.hypot(poi.x - p.x, poi.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      best = poi;
    }
  }
  return best;
}

export function pointInDock(dock: Dock, p: Vec): boolean {
  return (
    p.x >= dock.x - dock.w / 2 &&
    p.x <= dock.x + dock.w / 2 &&
    p.y >= dock.y - dock.h / 2 &&
    p.y <= dock.y + dock.h / 2
  );
}

/** 0..1 alignment score for parking: centred in the bay and lined up with it. */
export function dockScore(dock: Dock, p: Vec, heading: number): number {
  if (!pointInDock(dock, p)) return 0;
  const cx = 1 - Math.min(1, Math.abs(p.x - dock.x) / (dock.w / 2));
  const cy = 1 - Math.min(1, Math.abs(p.y - dock.y) / (dock.h / 2));
  // Either nose-in or tail-in counts as lined up; broadside does not.
  const ca = 1 - Math.min(1, Math.abs(Math.sin(angleDiff(heading, dock.angle))));
  return clamp(cx * 0.35 + cy * 0.35 + ca * 0.3, 0, 1);
}

/* --------------------------------- builder -------------------------------- */

function densify(points: readonly Vec[], step = 180): Vec[] {
  const out: Vec[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) continue;
    const len = dist(a, b);
    const n = Math.max(1, Math.ceil(len / step));
    for (let k = 0; k < n; k += 1) {
      out.push({ x: lerp(a.x, b.x, k / n), y: lerp(a.y, b.y, k / n) });
    }
  }
  const last = points[points.length - 1];
  if (last) out.push({ x: last.x, y: last.y });
  return out;
}

interface GridSeed {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  step: number;
}

function cityGridRoads(id: string, grid: GridSeed): Road[] {
  const roads: Road[] = [];
  const cols = Math.round((grid.x1 - grid.x0) / grid.step);
  const rows = Math.round((grid.y1 - grid.y0) / grid.step);
  for (let j = 0; j <= rows; j += 1) {
    const y = grid.y0 + j * grid.step;
    const points: Vec[] = [];
    for (let i = 0; i <= cols; i += 1) points.push({ x: grid.x0 + i * grid.step, y });
    roads.push({ id: `${id}-h${j}`, kind: "street", points });
  }
  for (let i = 0; i <= cols; i += 1) {
    const x = grid.x0 + i * grid.step;
    const points: Vec[] = [];
    for (let j = 0; j <= rows; j += 1) points.push({ x, y: grid.y0 + j * grid.step });
    roads.push({ id: `${id}-v${i}`, kind: "street", points });
  }
  return roads;
}

function overlaps(a: Building, b: Building, pad: number): boolean {
  return a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;
}

function blockBuildings(
  cityId: string,
  grid: GridSeed,
  reserved: readonly Building[],
): Building[] {
  const out: Building[] = [];
  const cols = Math.round((grid.x1 - grid.x0) / grid.step);
  const rows = Math.round((grid.y1 - grid.y0) / grid.step);
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const bx0 = grid.x0 + i * grid.step + 10;
      const by0 = grid.y0 + j * grid.step + 10;
      const bx1 = grid.x0 + (i + 1) * grid.step - 10;
      const by1 = grid.y0 + (j + 1) * grid.step - 10;
      if (bx1 - bx0 < 60 || by1 - by0 < 60) continue;
      const rand = mulberry32(hashSeed(i, j, cityId.length * 977));
      const split = rand();
      const halfW = (bx1 - bx0) / 2 - 6;
      const halfH = (by1 - by0) / 2 - 6;
      const cells =
        split < 0.35
          ? [{ x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 }]
          : split < 0.65
            ? [
                { x: bx0, y: by0, w: halfW, h: by1 - by0 },
                { x: (bx0 + bx1) / 2 + 6, y: by0, w: halfW, h: by1 - by0 },
              ]
            : split < 0.85
              ? [
                  { x: bx0, y: by0, w: bx1 - bx0, h: halfH },
                  { x: bx0, y: (by0 + by1) / 2 + 6, w: bx1 - bx0, h: halfH },
                ]
              : [
                  { x: bx0, y: by0, w: halfW, h: halfH },
                  { x: (bx0 + bx1) / 2 + 6, y: by0, w: halfW, h: halfH },
                  { x: bx0, y: (by0 + by1) / 2 + 6, w: halfW, h: halfH },
                  { x: (bx0 + bx1) / 2 + 6, y: (by0 + by1) / 2 + 6, w: halfW, h: halfH },
                ];
      for (const cell of cells) {
        const inset = 6 + rand() * 10;
        const w = Math.min(150, Math.max(24, cell.w - inset * 2));
        const h = Math.min(110, Math.max(20, cell.h - inset * 2));
        if (w < 18 || h < 18) continue;
        const kind: BuildingKind =
          w > 110 && h > 80 ? "block" : rand() < 0.35 ? "shop" : rand() < 0.5 ? "shed" : "house";
        const candidate: Building = {
          x: cell.x + (cell.w - w) / 2,
          y: cell.y + (cell.h - h) / 2,
          w,
          h,
          kind,
        };
        if (reserved.some((r) => overlaps(candidate, r, 12))) continue;
        out.push(candidate);
      }
    }
  }
  return out;
}

const POI_BUILDING: Record<PoiKind, BuildingKind | null> = {
  warehouse: "warehouse",
  industry: "industry",
  fuel: "station",
  rest: null,
  workshop: "workshop",
  dealer: "dealer",
  toll: "toll",
  weigh: "weigh",
  harbor: null,
  depot: "garage",
};

/** Facility footprint + loading bay, snapped to the nearest street. */
function facilityFor(world: World, seed: PoiSeed): { building: Building | null; dock?: Dock } {
  const anchor = nearestRoadPoint(world, { x: seed.x, y: seed.y }, 600);
  if (!anchor) return { building: null };
  const a = anchor.road.points[anchor.seg];
  const b = anchor.road.points[anchor.seg + 1];
  if (!a || !b) return { building: null };
  const horizontal = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  const halfRoad = ROAD_WIDTH[anchor.road.kind] / 2;
  const kind = POI_BUILDING[seed.kind];
  if (!kind) return { building: null };

  if (seed.kind === "toll" || seed.kind === "weigh") {
    const w = seed.kind === "toll" ? 26 : 30;
    const h = 18;
    return {
      building: {
        x: anchor.x - (horizontal ? 0 : halfRoad + 26),
        y: anchor.y - (horizontal ? halfRoad + 26 : 0),
        w: horizontal ? w : h,
        h: horizontal ? h : w,
        kind,
      },
    };
  }

  const depth = seed.kind === "warehouse" || seed.kind === "industry" ? 42 : 30;
  const width = seed.kind === "warehouse" || seed.kind === "industry" ? 78 : 48;
  const dockDepth = 16;
  const setback = halfRoad + dockDepth + 3;
  const side = seed.side ?? "n";
  let bx = anchor.x;
  let by = anchor.y;
  let dockX = anchor.x;
  let dockY = anchor.y;
  let dockW = width;
  let dockH = dockDepth;
  let angle = 0;
  if (horizontal) {
    if (side === "n") {
      by = anchor.y - setback - depth / 2;
      dockY = anchor.y - halfRoad - dockDepth / 2;
      angle = -Math.PI / 2;
    } else {
      by = anchor.y + setback + depth / 2;
      dockY = anchor.y + halfRoad + dockDepth / 2;
      angle = Math.PI / 2;
    }
    dockW = width;
    dockH = dockDepth;
  } else {
    if (side === "w") {
      bx = anchor.x - setback - depth / 2;
      dockX = anchor.x - halfRoad - dockDepth / 2;
      angle = Math.PI;
    } else {
      bx = anchor.x + setback + depth / 2;
      dockX = anchor.x + halfRoad + dockDepth / 2;
      angle = 0;
    }
    dockW = dockDepth;
    dockH = width;
  }
  const building: Building = {
    x: bx - (horizontal ? width / 2 : depth / 2),
    y: by - (horizontal ? depth / 2 : width / 2),
    w: horizontal ? width : depth,
    h: horizontal ? depth : width,
    kind,
  };
  if (seed.kind === "warehouse" || seed.kind === "industry" || seed.kind === "depot") {
    return {
      building,
      dock: { x: dockX, y: dockY, w: dockW, h: dockH, angle },
    };
  }
  return { building };
}

/**
 * Builds the whole world. Deterministic: the same seeds always produce the
 * same roads, buildings and POIs.
 */
export function buildWorld(): World {
  const roads: Road[] = [];
  for (const seed of MAIN_ROADS) {
    roads.push({ id: seed.id, kind: seed.kind, points: densify(seed.points) });
  }
  for (const city of CITY_SEEDS) {
    roads.push(...cityGridRoads(city.id, city.grid));
  }

  const cities: City[] = CITY_SEEDS.map((seed) => ({
    id: seed.id,
    name: seed.name,
    x: seed.x,
    y: seed.y,
    r: seed.r,
  }));

  const partial: World = {
    width: WORLD_W,
    height: WORLD_H,
    roads,
    cities,
    pois: [],
    buildings: [],
    lots: [],
    graph: new Map(),
    index: new Map(),
  };

  const reserved: Building[] = [];
  const facilityBuildings: Building[] = [];
  const pois: Poi[] = [];
  for (const seed of POI_SEEDS) {
    const facility = facilityFor(partial, seed);
    if (facility.building) {
      reserved.push(facility.building);
      facilityBuildings.push(facility.building);
    }
    if (facility.dock) {
      const dock = facility.dock;
      reserved.push({
        x: dock.x - dock.w / 2,
        y: dock.y - dock.h / 2,
        w: dock.w,
        h: dock.h,
        kind: "shed",
      });
    }
    pois.push({
      id: seed.id,
      kind: seed.kind,
      name: seed.name,
      city: seed.city,
      x: seed.x,
      y: seed.y,
      dock: facility.dock,
      radius:
        seed.kind === "fuel"
          ? 46
          : seed.kind === "rest"
            ? 70
            : seed.kind === "toll"
              ? 34
              : seed.kind === "weigh"
                ? 60
                : seed.kind === "harbor"
                  ? 90
                  : undefined,
    });
  }

  const buildings: Building[] = [...facilityBuildings];
  for (const city of CITY_SEEDS) {
    buildings.push(...blockBuildings(city.id, city.grid, reserved));
  }
  // A few highway-side sheds around rest areas.
  for (const poi of pois) {
    if (poi.kind !== "rest") continue;
    const rand = mulberry32(hashSeed(Math.round(poi.x), Math.round(poi.y)));
    for (let i = 0; i < 3; i += 1) {
      const w = 40 + rand() * 30;
      const h = 26 + rand() * 16;
      buildings.push({
        x: poi.x + (rand() - 0.5) * 140 - w / 2,
        y: poi.y + (rand() - 0.5) * 120 - h / 2,
        w,
        h,
        kind: "shed",
      });
    }
  }

  /* City block grounds: paved yards and pocket parks. */
  const lots: Lot[] = [];
  for (const city of CITY_SEEDS) {
    const { x0, y0, x1, y1, step } = city.grid;
    const cols = Math.round((x1 - x0) / step);
    const rows = Math.round((y1 - y0) / step);
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < cols; i += 1) {
        const rand = mulberry32(hashSeed(i * 7 + 3, j * 11 + 5, city.id.length * 31));
        lots.push({
          x: x0 + i * step + 6,
          y: y0 + j * step + 6,
          w: step - 12,
          h: step - 12,
          kind: rand() < 0.62 ? "yard" : "park",
        });
      }
    }
  }

  const graph = buildGraph(roads);
  const index = indexBuildings(buildings);
  return { ...partial, pois, buildings, lots, graph, index };
}

let cached: World | null = null;

/** The shared world instance. */
export function getWorld(): World {
  if (!cached) cached = buildWorld();
  return cached;
}
