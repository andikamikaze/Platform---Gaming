/*
 * The open-world map for Ship Simulator: a hand-tuned archipelago with six
 * working harbours, navigation buoys, reefs and ferry lanes.
 *
 * Everything is deterministic: islands are seeded polygons, and each port is
 * derived from the island it belongs to (shore point, pier, berths, breakwater,
 * dredged basin). Queries - land, distance, water depth - are pure functions so
 * the ship physics, the renderer and the tests all read the same world.
 *
 * Coordinates are world units (roughly one metre at ship scale). There is no
 * camera or DOM code in this file.
 */
import { hashSeed, mulberry32 } from "./rng";

export interface Vec {
  x: number;
  y: number;
}

export interface Island {
  id: string;
  name: string;
  cx: number;
  cy: number;
  r: number;
  polygon: Vec[];
}

/** A thick hull-less obstacle: breakwater arms, moles. */
export interface Segment {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  r: number;
}

export interface Buoy {
  id: string;
  portId: string;
  x: number;
  y: number;
  color: "red" | "green";
}

export interface Rock {
  id: string;
  x: number;
  y: number;
  r: number;
}

/** A rectangle centred on (x, y), rotated by `angle`. */
export interface Quay {
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
}

export interface Berth {
  portId: string;
  index: number;
  x: number;
  y: number;
  angle: number;
  length: number;
  width: number;
}

export interface Port {
  id: string;
  name: string;
  tagline: string;
  basin: Vec;
  shore: Vec;
  /** Unit vector from the pier end toward open sea. */
  dir: Vec;
  approach: Vec;
  pier: Quay;
  berths: Berth[];
  breakwaters: Segment[];
  lighthouse: Vec;
  radioRadius: number;
  services: { fuel: boolean; repair: boolean; shipyard: boolean };
}

export interface TrafficRoute {
  id: string;
  kind: "ferry" | "tug";
  length: number;
  beam: number;
  speed: number;
  path: Vec[];
  loop: boolean;
}

export interface World {
  width: number;
  height: number;
  islands: Island[];
  ports: Port[];
  buoys: Buoy[];
  rocks: Rock[];
  traffic: TrafficRoute[];
}

export const WORLD_W = 4608;
export const WORLD_H = 3456;

interface IslandSeed {
  id: string;
  name: string;
  cx: number;
  cy: number;
  r: number;
  profile: number[];
}

const ISLAND_SEEDS: IslandSeed[] = [
  { id: "pulau-merak", name: "Pulau Merak", cx: 780, cy: 760, r: 300, profile: [1.15, 0.9, 1.2, 0.86, 1.04, 1.24, 0.92, 1.12, 0.98, 1.18, 0.88, 1.08] },
  { id: "pulau-kelapa", name: "Pulau Kelapa", cx: 2380, cy: 600, r: 380, profile: [1.1, 1.24, 0.9, 1.02, 1.18, 0.88, 1.12, 1.0, 1.26, 0.92, 1.06, 1.16] },
  { id: "pulau-sura", name: "Pulau Sura", cx: 4020, cy: 780, r: 292, profile: [1.08, 0.92, 1.18, 1.02, 1.22, 0.86, 1.06, 1.14, 0.9, 1.2, 0.98, 1.1] },
  { id: "pulau-baka", name: "Pulau Baka", cx: 620, cy: 2060, r: 300, profile: [1.12, 1.0, 0.88, 1.2, 1.04, 0.9, 1.24, 0.96, 1.1, 1.18, 0.86, 1.02] },
  { id: "pulau-maka", name: "Pulau Maka", cx: 3620, cy: 2900, r: 360, profile: [1.16, 0.94, 1.08, 1.22, 0.88, 1.04, 1.18, 0.9, 1.12, 1.26, 0.96, 1.06] },
  { id: "pulau-padang", name: "Pulau Padang", cx: 1820, cy: 3150, r: 300, profile: [1.02, 1.18, 0.9, 1.1, 1.24, 0.94, 1.04, 1.16, 0.86, 1.12, 1.2, 0.98] },
  { id: "pulau-kecil", name: "Pulau Kecil", cx: 1400, cy: 1700, r: 150, profile: [1.1, 0.9, 1.2, 0.95, 1.05, 1.15, 0.85, 1.1] },
  { id: "pulau-batu", name: "Pulau Batu", cx: 2900, cy: 1880, r: 170, profile: [0.95, 1.15, 0.85, 1.05, 1.2, 0.9, 1.1, 1.0] },
];

function islandPolygon(seed: IslandSeed): Vec[] {
  const rand = mulberry32(hashSeed(seed.cx, seed.cy, seed.r));
  const n = seed.profile.length;
  const base: Vec[] = [];
  for (let i = 0; i < n; i += 1) {
    const angle = (i / n) * Math.PI * 2;
    const radius = seed.r * (seed.profile[i] ?? 1);
    base.push({ x: seed.cx + Math.cos(angle) * radius, y: seed.cy + Math.sin(angle) * radius * 0.82 });
  }
  const out: Vec[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = base[i]!;
    const b = base[(i + 1) % n]!;
    out.push(a);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const push = (rand() - 0.5) * Math.min(30, len * 0.35);
    out.push({ x: mx - (dy / len) * push, y: my + (dx / len) * push });
  }
  return out;
}

/* ------------------------------ geometry ------------------------------ */

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Shortest angular difference a-b, wrapped to -PI..PI. */
export function angleDiff(a: number, b: number): number {
  let diff = (a - b) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export interface Nearest {
  x: number;
  y: number;
  dist: number;
  inside: boolean;
}

export function nearestOnSegment(ax: number, ay: number, bx: number, by: number, px: number, py: number): { x: number; y: number; dist: number } {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq > 0 ? clamp(((px - ax) * dx + (py - ay) * dy) / lengthSq, 0, 1) : 0;
  const x = ax + dx * t;
  const y = ay + dy * t;
  return { x, y, dist: Math.hypot(px - x, py - y) };
}

export function pointInPolygon(polygon: readonly Vec[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Nearest point on the polygon outline, plus whether (x, y) is inside it. */
export function nearestOnPolygon(polygon: readonly Vec[], x: number, y: number): Nearest {
  let best: Nearest = { x: 0, y: 0, dist: Infinity, inside: false };
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i]!;
    const b = polygon[(i + 1) % polygon.length]!;
    const hit = nearestOnSegment(a.x, a.y, b.x, b.y, x, y);
    if (hit.dist < best.dist) best = { x: hit.x, y: hit.y, dist: hit.dist, inside: false };
  }
  best.inside = pointInPolygon(polygon, x, y);
  return best;
}

export function nearestOnRect(rect: Quay, x: number, y: number): Nearest {
  const cos = Math.cos(-rect.angle);
  const sin = Math.sin(-rect.angle);
  const dx = x - rect.x;
  const dy = y - rect.y;
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const hx = rect.length / 2;
  const hy = rect.width / 2;
  const cx = clamp(lx, -hx, hx);
  const cy = clamp(ly, -hy, hy);
  const inside = Math.abs(lx) <= hx && Math.abs(ly) <= hy;
  const wx = inside ? (Math.abs(lx / hx) > Math.abs(ly / hy) ? Math.sign(lx) * hx : lx) : cx;
  const wy = inside ? (Math.abs(lx / hx) > Math.abs(ly / hy) ? ly : Math.sign(ly) * hy) : cy;
  const world = rotatePoint(wx, wy, rect.angle);
  return { x: rect.x + world.x, y: rect.y + world.y, dist: Math.hypot(lx - wx, ly - wy), inside };
}

export function rotatePoint(x: number, y: number, angle: number): Vec {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/* ------------------------------ the world ------------------------------ */

interface PortSeed {
  id: string;
  name: string;
  tagline: string;
  island: string;
  basin: Vec;
  services: { fuel: boolean; repair: boolean; shipyard: boolean };
}

const PORT_SEEDS: PortSeed[] = [
  {
    id: "merak",
    name: "Pelabuhan Merak",
    tagline: "Pelabuhan feri & kargo di selat barat.",
    island: "pulau-merak",
    basin: { x: 1140, y: 980 },
    services: { fuel: true, repair: true, shipyard: true },
  },
  {
    id: "sunda-kelapa",
    name: "Sunda Kelapa",
    tagline: "Dermaga tua penuh peti kemas dan gudang.",
    island: "pulau-kelapa",
    basin: { x: 2380, y: 1120 },
    services: { fuel: true, repair: true, shipyard: false },
  },
  {
    id: "surabaya",
    name: "Surabaya Utara",
    tagline: "Terminal curah dan galangan kapal.",
    island: "pulau-sura",
    basin: { x: 3620, y: 1040 },
    services: { fuel: true, repair: true, shipyard: true },
  },
  {
    id: "bakauheni",
    name: "Bakauheni",
    tagline: "Pelabuhan penyeberangan di ujung selatan.",
    island: "pulau-baka",
    basin: { x: 1010, y: 2120 },
    services: { fuel: true, repair: false, shipyard: false },
  },
  {
    id: "makassar",
    name: "Makassar Raya",
    tagline: "Pelabuhan raya Indonesia timur.",
    island: "pulau-maka",
    basin: { x: 3180, y: 2500 },
    services: { fuel: true, repair: true, shipyard: true },
  },
  {
    id: "padang",
    name: "Padang Bay",
    tagline: "Dermaga samudra di kaki perbukitan.",
    island: "pulau-padang",
    basin: { x: 1820, y: 2700 },
    services: { fuel: true, repair: true, shipyard: false },
  },
];

const PIER_WIDTH = 22;
const BERTH_LENGTH = 46;
const BERTH_WIDTH = 18;

function buildPorts(islands: Island[]): Port[] {
  const ports: Port[] = [];
  for (const seed of PORT_SEEDS) {
    const island = islands.find((entry) => entry.id === seed.island);
    if (!island) continue;
    const shoreHit = nearestOnPolygon(island.polygon, seed.basin.x, seed.basin.y);
    const shore = { x: shoreHit.x, y: shoreHit.y };
    const dx = seed.basin.x - shore.x;
    const dy = seed.basin.y - shore.y;
    const distance = Math.hypot(dx, dy) || 1;
    const dir = { x: dx / distance, y: dy / distance };
    const perp = { x: -dir.y, y: dir.x };

    const pierEnd = { x: seed.basin.x + dir.x * 30, y: seed.basin.y + dir.y * 30 };
    const pierLength = Math.hypot(pierEnd.x - shore.x, pierEnd.y - shore.y);
    const pier: Quay = {
      x: (shore.x + pierEnd.x) / 2,
      y: (shore.y + pierEnd.y) / 2,
      angle: Math.atan2(dir.y, dir.x),
      length: pierLength,
      width: PIER_WIDTH,
    };

    const berthBase = { x: pierEnd.x - dir.x * 40, y: pierEnd.y - dir.y * 40 };
    const berths: Berth[] = [1, -1].map((side, index) => ({
      portId: seed.id,
      index,
      x: berthBase.x + perp.x * side * (PIER_WIDTH / 2 + BERTH_WIDTH / 2 + 1),
      y: berthBase.y + perp.y * side * (PIER_WIDTH / 2 + BERTH_WIDTH / 2 + 1),
      angle: Math.atan2(dir.y, dir.x),
      length: BERTH_LENGTH,
      width: BERTH_WIDTH,
    }));

    const breakCenter = { x: pierEnd.x + dir.x * 110 + perp.x * 120, y: pierEnd.y + dir.y * 110 + perp.y * 120 };
    const breakA = { x: breakCenter.x - perp.x * 65, y: breakCenter.y - perp.y * 65 };
    const breakB = { x: breakCenter.x + perp.x * 65, y: breakCenter.y + perp.y * 65 };
    const breakwaters: Segment[] = [{ ax: breakA.x, ay: breakA.y, bx: breakB.x, by: breakB.y, r: 7 }];

    ports.push({
      id: seed.id,
      name: seed.name,
      tagline: seed.tagline,
      basin: seed.basin,
      shore,
      dir,
      approach: { x: seed.basin.x + dir.x * 260, y: seed.basin.y + dir.y * 260 },
      pier,
      berths,
      breakwaters,
      lighthouse: breakB,
      radioRadius: 300,
      services: seed.services,
    });
  }
  return ports;
}

function buildBuoys(ports: Port[]): Buoy[] {
  const buoys: Buoy[] = [];
  for (const port of ports) {
    const perp = { x: -port.dir.y, y: port.dir.x };
    const base = { x: port.basin.x + port.dir.x * 86, y: port.basin.y + port.dir.y * 86 };
    buoys.push({ id: `${port.id}-green`, portId: port.id, x: base.x - perp.x * 58, y: base.y - perp.y * 58, color: "green" });
    buoys.push({ id: `${port.id}-red`, portId: port.id, x: base.x + perp.x * 58, y: base.y + perp.y * 58, color: "red" });
  }
  return buoys;
}

function buildRocks(): Rock[] {
  return [
    { id: "karang-utara", x: 1680, y: 1400, r: 26 },
    { id: "karang-timur", x: 3260, y: 1720, r: 30 },
    { id: "karang-barat", x: 780, y: 2980, r: 24 },
    { id: "karang-tenggara", x: 3960, y: 2140, r: 28 },
    { id: "karang-tengah", x: 2240, y: 2320, r: 22 },
    { id: "karang-selatan", x: 2660, y: 3140, r: 26 },
  ];
}

function buildTraffic(ports: Port[]): TrafficRoute[] {
  const byId = new Map(ports.map((port) => [port.id, port]));
  const route = (id: string, kind: "ferry" | "tug", a: string, b: string, speed: number, loop: boolean): TrafficRoute | null => {
    const from = byId.get(a);
    const to = byId.get(b);
    if (!from || !to) return null;
    return {
      id,
      kind,
      length: kind === "ferry" ? 54 : 18,
      beam: kind === "ferry" ? 14 : 7,
      speed,
      loop,
      path: [from.approach, to.approach],
    };
  };
  const tugPath = (portId: string, id: string): TrafficRoute | null => {
    const port = byId.get(portId);
    if (!port) return null;
    const r = 175;
    const ring: Vec[] = [];
    for (let i = 0; i < 8; i += 1) {
      const angle = (i / 8) * Math.PI * 2;
      ring.push({ x: port.basin.x + Math.cos(angle) * r, y: port.basin.y + Math.sin(angle) * r });
    }
    return { id, kind: "tug", length: 16, beam: 7, speed: 9, loop: true, path: ring };
  };
  return [
    route("ferry-merak-baka", "ferry", "merak", "bakauheni", 26, false),
    route("ferry-kelapa-sura", "ferry", "sunda-kelapa", "surabaya", 24, false),
    route("ferry-makassar-padang", "ferry", "makassar", "padang", 26, false),
    tugPath("merak", "tug-merak"),
    tugPath("makassar", "tug-makassar"),
  ].filter((entry): entry is TrafficRoute => entry !== null);
}

export function buildWorld(): World {
  const islands: Island[] = ISLAND_SEEDS.map((seed) => ({
    id: seed.id,
    name: seed.name,
    cx: seed.cx,
    cy: seed.cy,
    r: seed.r,
    polygon: islandPolygon(seed),
  }));
  const ports = buildPorts(islands);
  return {
    width: WORLD_W,
    height: WORLD_H,
    islands,
    ports,
    buoys: buildBuoys(ports),
    rocks: buildRocks(),
    traffic: buildTraffic(ports),
  };
}

export const WORLD: World = buildWorld();

/* ------------------------------ queries ------------------------------ */

/** Nearest coastline point across all islands; dist is 0 inside land. */
export function nearestLand(world: World, x: number, y: number): Nearest {
  let best: Nearest = { x: 0, y: 0, dist: Infinity, inside: false };
  for (const island of world.islands) {
    const hit = nearestOnPolygon(island.polygon, x, y);
    if (hit.inside) return { ...hit, dist: 0 };
    if (hit.dist < best.dist) best = hit;
  }
  return best;
}

export function distanceToLand(world: World, x: number, y: number): number {
  return nearestLand(world, x, y).dist;
}

export function isLand(world: World, x: number, y: number): boolean {
  return world.islands.some((island) => pointInPolygon(island.polygon, x, y));
}

/** Distance from a point to a segment (used for dredged fairways). */
export function distanceToSegment(ax: number, ay: number, bx: number, by: number, px: number, py: number): number {
  return nearestOnSegment(ax, ay, bx, by, px, py).dist;
}

/**
 * Water depth in metres. Shallow shelves hug every coast, while the harbour
 * basins and their fairways are dredged to a safe 15 m.
 */
export function depthAt(world: World, x: number, y: number): number {
  const land = nearestLand(world, x, y);
  if (land.inside) return 0;
  let depth = Math.min(60, 1 + land.dist * 0.3);
  for (const port of world.ports) {
    const inBasin = Math.hypot(x - port.basin.x, y - port.basin.y) <= 170;
    const inFairway = distanceToSegment(port.basin.x, port.basin.y, port.approach.x, port.approach.y, x, y) <= 110;
    if (inBasin || inFairway) depth = Math.max(depth, 15);
  }
  return depth;
}

export function portById(world: World, id: string): Port | undefined {
  return world.ports.find((port) => port.id === id);
}

/** The port whose radio range contains the point, if any. */
export function portInRange(world: World, x: number, y: number): Port | null {
  let best: Port | null = null;
  let bestDist = Infinity;
  for (const port of world.ports) {
    const distance = Math.hypot(x - port.basin.x, y - port.basin.y);
    if (distance <= port.radioRadius && distance < bestDist) {
      best = port;
      bestDist = distance;
    }
  }
  return best;
}
