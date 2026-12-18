/*
 * Runtime layout variation for Lost Island. The handcrafted level keeps its
 * rules data, but the coast is reshaped deterministically per level: bays,
 * inner lagoons, split islands with a bridge, and inland holes. Every candidate
 * goes through the campaign's own proofs (islandProblems + validateMap) plus a
 * reachability comparison; a failing candidate falls back to the original.
 */
import {
  DIR4,
  IH,
  IW,
  T,
  inB,
  islandProblems,
  mapFromLevelDef,
  mulberry32,
  reach,
  tileAt,
  validateMap,
  type IslandLevelDef,
  type Point,
  type Toolbelt,
} from "./logic";

/** Tiles the layout pass may replace with water. */
const EDITABLE = new Set<number>([T.BEACH, T.GRASS, T.FOREST, T.SWAMP]);

const ALL_TOOLS: Partial<Toolbelt> = { bridge: 1, rope: 1, ladder: 1, key: 1 };

function cloneLevel(def: IslandLevelDef): IslandLevelDef {
  return {
    ...def,
    grid: def.grid.map((row) => row.slice()),
    spawns: def.spawns.map((spawn) => [spawn[0] ?? 0, spawn[1] ?? 0]),
    wreck: [def.wreck[0], def.wreck[1]],
    cave: [def.cave[0], def.cave[1]],
    heli: [def.heli[0], def.heli[1]],
    barrier: { ...def.barrier },
    loot: Object.fromEntries(
      Object.entries(def.loot).map(([key, table]) => [key, { ...table }]),
    ),
  };
}

/** Cells whose tile must never change: actors, landmarks and loot. */
function protectedCells(def: IslandLevelDef): Set<string> {
  const cells = new Set<string>();
  for (const spawn of def.spawns) cells.add(`${spawn[0] ?? 0},${spawn[1] ?? 0}`);
  cells.add(`${def.wreck[0]},${def.wreck[1]}`);
  cells.add(`${def.cave[0]},${def.cave[1]}`);
  cells.add(`${def.heli[0]},${def.heli[1]}`);
  cells.add(`${def.barrier.x},${def.barrier.y}`);
  for (const key of Object.keys(def.loot)) cells.add(key);
  return cells;
}

function editable(
  grid: readonly (readonly number[])[],
  x: number,
  y: number,
  cells: ReadonlySet<string>,
): boolean {
  if (!inB(x, y) || cells.has(`${x},${y}`)) return false;
  return EDITABLE.has(tileAt(grid, x, y));
}

/** True when the reshape keeps the level structurally and resource-wise solvable. */
function layoutIsSound(original: IslandLevelDef, candidate: IslandLevelDef): boolean {
  if (islandProblems(candidate).length > 0) return false;
  if (!validateMap(mapFromLevelDef(candidate))) return false;
  // Nothing that was reachable may become unreachable, with every tool open.
  // Cells the pass turned into water are expected to disappear.
  for (const spawn of original.spawns) {
    const sx = spawn[0] ?? 0;
    const sy = spawn[1] ?? 0;
    const before = reach(original.grid, sx, sy, ALL_TOOLS);
    const after = reach(candidate.grid, sx, sy, ALL_TOOLS);
    for (let y = 0; y < IH; y += 1) {
      for (let x = 0; x < IW; x += 1) {
        if (!before[y]?.[x] || after[y]?.[x]) continue;
        if (tileAt(candidate.grid, x, y) === T.WATER) continue;
        return false;
      }
    }
  }
  return true;
}

/** Bites 1-3 cells out of the outer beach ring so the coast stops being a box. */
function coastNotch(def: IslandLevelDef, cells: ReadonlySet<string>, rng: () => number): IslandLevelDef[] {
  const grid = def.grid;
  const candidates: Point[] = [];
  for (let y = 1; y < IH - 1; y += 1) {
    for (let x = 1; x < IW - 1; x += 1) {
      if (x !== 1 && y !== 1 && x !== IW - 2 && y !== IH - 2) continue;
      if (!editable(grid, x, y, cells)) continue;
      const shore = DIR4.some(([dx, dy]) => tileAt(grid, x + dx, y + dy) === T.WATER);
      if (shore) candidates.push({ x, y });
    }
  }
  if (candidates.length === 0) return [];
  const variant = cloneLevel(def);
  const wants = 1 + Math.floor(rng() * 3);
  for (let i = 0; i < wants && candidates.length > 0; i += 1) {
    const [cell] = candidates.splice(Math.floor(rng() * candidates.length), 1);
    if (!cell) continue;
    const row = variant.grid[cell.y];
    if (row) row[cell.x] = T.WATER;
  }
  return [variant];
}

/** Sinks a 2x2 grass block into an inland lagoon. */
function innerLagoon(def: IslandLevelDef, cells: ReadonlySet<string>, rng: () => number): IslandLevelDef[] {
  const grid = def.grid;
  const spots: Point[] = [];
  for (let y = 2; y < IH - 3; y += 1) {
    for (let x = 2; x < IW - 3; x += 1) {
      let fits = true;
      for (let dy = 0; dy < 2 && fits; dy += 1) {
        for (let dx = 0; dx < 2; dx += 1) {
          if (tileAt(grid, x + dx, y + dy) !== T.GRASS || cells.has(`${x + dx},${y + dy}`)) {
            fits = false;
            break;
          }
        }
      }
      if (fits) spots.push({ x, y });
    }
  }
  const spot = spots[Math.floor(rng() * spots.length)];
  if (!spot) return [];
  const variant = cloneLevel(def);
  for (let dy = 0; dy < 2; dy += 1) {
    for (let dx = 0; dx < 2; dx += 1) {
      const row = variant.grid[spot.y + dy];
      if (row) row[spot.x + dx] = T.WATER;
    }
  }
  return [variant];
}

/** Splits the island with a channel and leaves one bridge as the crossing. */
function twinIsland(def: IslandLevelDef, cells: ReadonlySet<string>, rng: () => number): IslandLevelDef[] {
  const grid = def.grid;
  const vertical = rng() < 0.5;
  const line = vertical ? 3 + Math.floor(rng() * (IW - 6)) : 3 + Math.floor(rng() * (IH - 6));
  const cut: Point[] = [];
  for (let step = 1; step < (vertical ? IH : IW) - 1; step += 1) {
    const x = vertical ? line : step;
    const y = vertical ? step : line;
    if (editable(grid, x, y, cells)) cut.push({ x, y });
  }
  if (cut.length < 3) return [];
  const base = cloneLevel(def);
  for (const cell of cut) {
    const row = base.grid[cell.y];
    if (row) row[cell.x] = T.WATER;
  }
  const middle = cut.length / 2;
  const crossings = [...cut]
    .sort((a, b) => Math.abs(cut.indexOf(a) - middle) - Math.abs(cut.indexOf(b) - middle))
    .slice(0, 3);
  return crossings.map((crossing) => {
    const variant = cloneLevel(base);
    const row = variant.grid[crossing.y];
    if (row) row[crossing.x] = T.BRIDGE;
    return variant;
  });
}

/** A couple of inland water holes for silhouette variety. */
function innerHole(def: IslandLevelDef, cells: ReadonlySet<string>, rng: () => number): IslandLevelDef[] {
  const spots: Point[] = [];
  for (let y = 2; y < IH - 2; y += 1) {
    for (let x = 2; x < IW - 2; x += 1) {
      if (editable(def.grid, x, y, cells) && tileAt(def.grid, x, y) === T.GRASS) spots.push({ x, y });
    }
  }
  if (spots.length === 0) return [];
  const variant = cloneLevel(def);
  const count = 1 + Math.floor(rng() * 2);
  for (let i = 0; i < count && spots.length > 0; i += 1) {
    const [spot] = spots.splice(Math.floor(rng() * spots.length), 1);
    const row = spot ? variant.grid[spot.y] : undefined;
    if (spot && row) row[spot.x] = T.WATER;
  }
  return [variant];
}

/**
 * Reshapes one island deterministically. Returns the original definition when
 * no candidate passes the proofs, so callers never need a fallback of their own.
 * `seed` varies the shape for the same level (the "new island" cheat) while
 * staying stable for a fixed seed.
 */
export function varyIslandLayout(def: IslandLevelDef, levelIndex: number, seed = 0): IslandLevelDef {
  if (!Number.isFinite(levelIndex) || levelIndex < 1) return def;
  if (!validateMap(mapFromLevelDef(def))) return def;
  const cells = protectedCells(def);
  const rng = mulberry32(
    (Math.imul(levelIndex, 2654435761) ^ Math.imul((seed | 0) + 1, 2246822519) ^ 0x9e3779b9) >>> 0,
  );
  const builders = [coastNotch, innerLagoon, twinIsland, innerHole];
  const offset = Math.floor(rng() * builders.length);
  for (let attempt = 0; attempt < builders.length; attempt += 1) {
    const build = builders[(offset + attempt) % builders.length];
    if (!build) continue;
    for (const variant of build(def, cells, rng)) {
      if (layoutIsSound(def, variant)) return variant;
    }
  }
  return def;
}
