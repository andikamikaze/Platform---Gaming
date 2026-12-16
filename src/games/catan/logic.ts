/*
 * Pure Catan rules and hex-board generation: axial tile graph with canonical
 * vertices/edges, harbors, production, building validation, longest-road
 * search and victory-point math. No Phaser, no DOM: shared by the scene, the
 * session and unit tests.
 */

export type RandomFn = () => number;

export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: RandomFn): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = tmp;
  }
  return copy;
}

/* ---------------------------------- tiles --------------------------------- */

export const RESOURCES = ["lumber", "brick", "wool", "grain", "ore"] as const;
export type Resource = (typeof RESOURCES)[number];

export const TERRAIN_RESOURCE: Readonly<Record<string, Resource | null>> = {
  forest: "lumber",
  hills: "brick",
  pasture: "wool",
  fields: "grain",
  mountains: "ore",
  desert: null,
};

export type Terrain = keyof typeof TERRAIN_RESOURCE;

export interface HexTile {
  id: string;
  q: number;
  r: number;
  terrain: Terrain;
  /** Number token 2-12, or null for the desert. */
  number: number | null;
  /** Pixel-space centre in hex units (before scene scaling). */
  x: number;
  y: number;
}

export interface HexVertex {
  id: string;
  /** Land tiles meeting at this vertex. */
  tiles: string[];
  x: number;
  y: number;
}

export interface HexEdge {
  id: string;
  a: string;
  b: string;
  /** Land tile(s) this edge borders. */
  tiles: string[];
}

export type HarborKind = "generic" | Resource;

export interface Harbor {
  /** Edge id the harbor sits on (coastal). */
  edgeId: string;
  kind: HarborKind;
}

export interface HexBoard {
  tiles: HexTile[];
  tileById: Map<string, HexTile>;
  vertices: HexVertex[];
  vertexById: Map<string, HexVertex>;
  edges: HexEdge[];
  edgeById: Map<string, HexEdge>;
  edgesAtVertex: Map<string, string[]>;
  verticesOfTile: Map<string, string[]>;
  harbors: Harbor[];
  desertId: string;
}

export const DIRS: readonly (readonly [number, number])[] = [
  [1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1],
];

function axialToPixel(q: number, r: number): readonly [number, number] {
  return [Math.sqrt(3) * (q + r / 2), 1.5 * r];
}

/** Corner point of a tile (pointy-top hexagons). Corner i sits between
 * DIRS[i] and DIRS[i+1]; with the pixel conversion below those direction
 * angles decrease by 60 degrees each step, starting at 0 degrees. */
function cornerPoint(q: number, r: number, corner: number): readonly [number, number] {
  const [cx, cy] = axialToPixel(q, r);
  const angle = ((-30 - 60 * corner) * Math.PI) / 180;
  return [cx + Math.cos(angle), cy + Math.sin(angle)];
}

function vertexKeyFor(tileIds: readonly string[]): string {
  return [...tileIds].sort().join("+");
}

/**
 * Generate a balanced hex island: radius-2 board (19 tiles), randomized
 * terrains/numbers (6 and 8 never adjacent), harbors spread around the
 * coast. Deterministic for a given seed.
 */
export function buildHexBoard(seed: number): HexBoard {
  let attempt = 0;
  let rng = mulberry32(seed);
  let ordered: { q: number; r: number }[] = [];
  let terrains: Terrain[] = [];
  let numbers: (number | null)[] = [];
  // Retry until the 6/8 adjacency rule holds (bounded, deterministic).
  for (attempt = 0; attempt < 200; attempt += 1) {
    rng = mulberry32(seed + attempt * 7919);
    ordered = [];
    for (let q = -2; q <= 2; q += 1) {
      const rMin = Math.max(-2, -q - 2);
      const rMax = Math.min(2, -q + 2);
      for (let r = rMin; r <= rMax; r += 1) ordered.push({ q, r });
    }
    terrains = shuffle(
      [
        "forest", "forest", "forest", "forest",
        "pasture", "pasture", "pasture", "pasture",
        "fields", "fields", "fields", "fields",
        "hills", "hills", "hills",
        "mountains", "mountains", "mountains",
        "desert",
      ] as Terrain[],
      rng,
    );
    numbers = shuffle(
      [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
      rng,
    );
    const numberAt = new Map<string, number>();
    let tokenIndex = 0;
    ordered.forEach((pos, i) => {
      if ((terrains[i] as Terrain) !== "desert") {
        numberAt.set(`${pos.q},${pos.r}`, numbers[tokenIndex++] as number);
      }
    });
    let ok = true;
    for (const [key, num] of numberAt) {
      if (num !== 6 && num !== 8) continue;
      const [q, r] = key.split(",").map(Number) as [number, number];
      for (const [dq, dr] of DIRS) {
        const other = numberAt.get(`${q + dq},${r + dr}`);
        if (other === 6 || other === 8) ok = false;
      }
    }
    if (ok) break;
  }

  // Number tokens land only on non-desert tiles (18 tokens, 18 such tiles).
  let nextNumber = 0;
  const tiles: HexTile[] = ordered.map((pos, i) => {
    const [x, y] = axialToPixel(pos.q, pos.r);
    const terrain = terrains[i] as Terrain;
    const number = terrain === "desert" ? null : (numbers[nextNumber++] as number);
    return {
      id: `t${i}`,
      q: pos.q,
      r: pos.r,
      terrain,
      number,
      x,
      y,
    };
  });
  const desertTile = tiles.find((t) => t.terrain === "desert");
  const desertId = desertTile?.id ?? "";
  const tileById = new Map(tiles.map((t) => [t.id, t]));
  const tileAt = new Map(ordered.map((pos, i) => [`${pos.q},${pos.r}`, tiles[i] as HexTile]));

  // Vertices: canonical key = sorted ids of the land tiles meeting there.
  const vertexMap = new Map<string, HexVertex>();
  const vertexCorners = new Map<string, { x: number; y: number; count: number }>();
  const verticesOfTile = new Map<string, string[]>();
  tiles.forEach((tile) => {
    const ids: string[] = [];
    for (let corner = 0; corner < 6; corner += 1) {
      const [d1q, d1r] = DIRS[corner] as readonly [number, number];
      const [d2q, d2r] = DIRS[(corner + 1) % 6] as readonly [number, number];
      const around: string[] = [tile.id];
      const n1 = tileAt.get(`${tile.q + d1q},${tile.r + d1r}`);
      const n2 = tileAt.get(`${tile.q + d2q},${tile.r + d2r}`);
      if (n1) around.push(n1.id);
      if (n2) around.push(n2.id);
      // A lone sea corner touches only this tile; two such corners of the
      // same tile must not collide, so disambiguate them by corner index.
      const key = around.length === 1 ? `${tile.id}@${corner}` : vertexKeyFor(around);
      if (!vertexMap.has(key)) {
        vertexMap.set(key, { id: key, tiles: [...around].sort(), x: 0, y: 0 });
        ids.push(key);
      } else if (!ids.includes(key)) {
        ids.push(key);
      }
      const [px, py] = cornerPoint(tile.q, tile.r, corner);
      const acc = vertexCorners.get(key) ?? { x: 0, y: 0, count: 0 };
      acc.x += px;
      acc.y += py;
      acc.count += 1;
      vertexCorners.set(key, acc);
    }
    verticesOfTile.set(tile.id, ids);
  });
  for (const vertex of vertexMap.values()) {
    const acc = vertexCorners.get(vertex.id);
    if (acc) {
      vertex.x = acc.x / acc.count;
      vertex.y = acc.y / acc.count;
    }
  }

  // Edges: pairs of adjacent vertices along each tile side.
  const edgeMap = new Map<string, HexEdge>();
  tiles.forEach((tile) => {
    const vids = verticesOfTile.get(tile.id) as string[];
    for (let corner = 0; corner < 6; corner += 1) {
      const a = vids[corner] as string;
      const b = vids[(corner + 1) % 6] as string;
      const key = [a, b].sort().join("|");
      const existing = edgeMap.get(key);
      if (existing) {
        if (!existing.tiles.includes(tile.id)) existing.tiles.push(tile.id);
      } else {
        edgeMap.set(key, { id: key, a, b, tiles: [tile.id] });
      }
    }
  });

  const vertices = [...vertexMap.values()];
  const vertexById = new Map(vertices.map((v) => [v.id, v]));
  const edges = [...edgeMap.values()];
  const edgeById = new Map(edges.map((e) => [e.id, e]));
  const edgesAtVertex = new Map<string, string[]>();
  for (const edge of edges) {
    edgesAtVertex.set(edge.a, [...(edgesAtVertex.get(edge.a) ?? []), edge.id]);
    edgesAtVertex.set(edge.b, [...(edgesAtVertex.get(edge.b) ?? []), edge.id]);
  }

  // Harbors: sample 9 coastal edges evenly by angle around the island centre.
  const coastal = edges.filter((e) => e.tiles.length === 1);
  coastal.sort((e1, e2) => {
    const angleOf = (edge: HexEdge): number => {
      const va = vertexById.get(edge.a) as HexVertex;
      const vb = vertexById.get(edge.b) as HexVertex;
      return Math.atan2((va.y + vb.y) / 2, (va.x + vb.x) / 2);
    };
    return angleOf(e1) - angleOf(e2);
  });
  const harborKinds = shuffle(
    ["generic", "generic", "generic", "generic", "lumber", "brick", "wool", "grain", "ore"] as HarborKind[],
    rng,
  );
  const harbors: Harbor[] = [];
  const step = coastal.length / 9;
  for (let i = 0; i < 9; i += 1) {
    const edge = coastal[Math.floor(i * step)];
    if (edge) harbors.push({ edgeId: edge.id, kind: harborKinds[i] as HarborKind });
  }

  return {
    tiles,
    tileById,
    vertices,
    vertexById,
    edges,
    edgeById,
    edgesAtVertex,
    verticesOfTile,
    harbors,
    desertId,
  };
}

export function pips(number: number): number {
  return 6 - Math.abs(7 - number);
}

/* ---------------------------------- costs --------------------------------- */

export type HandCounts = Record<Resource, number>;

export function emptyHand(): HandCounts {
  return { lumber: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
}

export const COSTS = {
  road: { lumber: 1, brick: 1 } as Partial<HandCounts>,
  settlement: { lumber: 1, brick: 1, wool: 1, grain: 1 } as Partial<HandCounts>,
  city: { ore: 3, grain: 2 } as Partial<HandCounts>,
  devCard: { ore: 1, wool: 1, grain: 1 } as Partial<HandCounts>,
} as const;

export function canAfford(hand: Readonly<HandCounts>, cost: Partial<HandCounts>): boolean {
  return Object.entries(cost).every(([res, amount]) => (hand[res as Resource] ?? 0) >= (amount ?? 0));
}

export function pay(hand: HandCounts, cost: Partial<HandCounts>): void {
  for (const [res, amount] of Object.entries(cost)) {
    hand[res as Resource] -= amount ?? 0;
  }
}

export function handTotal(hand: Readonly<HandCounts>): number {
  return RESOURCES.reduce((sum, r) => sum + (hand[r] ?? 0), 0);
}

/* -------------------------------- dev cards ------------------------------- */

export type DevCardKind = "knight" | "victory" | "roadBuilding" | "yearOfPlenty" | "monopoly";

export function buildDevDeck(rng: RandomFn): DevCardKind[] {
  const deck: DevCardKind[] = [];
  for (let i = 0; i < 14; i += 1) deck.push("knight");
  for (let i = 0; i < 5; i += 1) deck.push("victory");
  deck.push("roadBuilding", "roadBuilding", "yearOfPlenty", "yearOfPlenty", "monopoly", "monopoly");
  return shuffle(deck, rng);
}

/* ------------------------------- longest road ------------------------------ */

/**
 * Longest continuous road trail for one player: opponent settlements block
 * passage through their vertex (a road may end there but not continue).
 */
export function longestRoadLength(
  board: HexBoard,
  roads: ReadonlyMap<string, number>,
  seat: number,
  buildings: ReadonlyMap<string, number>,
): number {
  const adjacency = new Map<string, { edge: string; next: string }[]>();
  for (const [edgeId, owner] of roads) {
    if (owner !== seat) continue;
    const edge = board.edgeById.get(edgeId);
    if (!edge) continue;
    adjacency.set(edge.a, [...(adjacency.get(edge.a) ?? []), { edge: edgeId, next: edge.b }]);
    adjacency.set(edge.b, [...(adjacency.get(edge.b) ?? []), { edge: edgeId, next: edge.a }]);
  }
  const blocked = (vertexId: string): boolean => {
    const owner = buildings.get(vertexId);
    return owner !== undefined && owner !== seat;
  };
  let best = 0;
  const used = new Set<string>();
  const dfs = (vertex: string, length: number): void => {
    if (length > best) best = length;
    if (blocked(vertex) && length > 0) return;
    for (const step of adjacency.get(vertex) ?? []) {
      if (used.has(step.edge)) continue;
      used.add(step.edge);
      dfs(step.next, length + 1);
      used.delete(step.edge);
    }
  };
  for (const vertex of adjacency.keys()) dfs(vertex, 0);
  return best;
}

/** Distance-rule + placement legality helpers shared by session and scene. */
export function adjacentVertices(board: HexBoard, vertexId: string): string[] {
  const result: string[] = [];
  for (const edgeId of board.edgesAtVertex.get(vertexId) ?? []) {
    const edge = board.edgeById.get(edgeId);
    if (!edge) continue;
    result.push(edge.a === vertexId ? edge.b : edge.a);
  }
  return result;
}

export function settlementSpotScore(board: HexBoard, vertexId: string): number {
  const vertex = board.vertexById.get(vertexId);
  if (!vertex) return -999;
  let score = 0;
  const resources = new Set<string>();
  for (const tileId of vertex.tiles) {
    const tile = board.tileById.get(tileId);
    if (!tile || tile.number === null) continue;
    score += pips(tile.number) * 2;
    const res = TERRAIN_RESOURCE[tile.terrain];
    if (res) resources.add(res);
  }
  score += resources.size * 3;
  if (board.harbors.some((h) => {
    const edge = board.edgeById.get(h.edgeId);
    return edge && (edge.a === vertexId || edge.b === vertexId);
  })) {
    score += 4;
  }
  return score;
}

export function formatHarbor(kind: HarborKind): string {
  return kind === "generic" ? "3:1" : `2:1 ${kind}`;
}
