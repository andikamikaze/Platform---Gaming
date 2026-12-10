/*
 * Pure Bubble Shooter rules, shot physics, hint and solver, ported from
 * Gaming/bubble-shooter.js. No Phaser, no DOM: shared by the scene, the
 * campaign data and the unit tests.
 *
 * The legacy code mixed Math.random() into the loaded/next bubble stream.
 * The port is deterministic: a level always deals the same colour stream
 * from its seeded mulberry32 state, so shots and solutions replay exactly.
 */

export const COLS_A = 10;
export const COLS_B = 9;
export const MAX_ROWS = 16;
export const DANGER_ROW = 15;
export const DX = 30;
export const DY = 26;
export const OX = 20;
export const OY = 18;
export const RADIUS = 13.5;
export const NEW_ROW_EVERY = 6;
export const POP_MIN = 3;
export const BOARD_W = 320;
export const BOARD_H = 470;
export const SHOOTER_Y = 440;
export const SHOT_SPEED = 540;
export const MIN_ANGLE = -Math.PI + 0.12;
export const MAX_ANGLE = -0.12;
export const PALETTE = ["#f87171", "#60a5fa", "#34d399", "#fbbf24", "#a78bfa"] as const;
export const COLOR_NAMES = ["Red", "Blue", "Green", "Yellow", "Purple"] as const;

export type Cell = [number, number];
export type BubbleMark = [number, number, number];

/** One staggered board row: `off` 1 rows hold COLS_B bubbles shifted by DX/2. */
export interface BubbleRow {
  off: number;
  cells: (number | null)[];
}

export interface Point {
  x: number;
  y: number;
}

export interface ShotSim {
  path: Point[];
  cell: Cell | null;
}

export type BubbleTarget = { type: "clear" } | { type: "score"; value: number };

/** Everything the rules need from a campaign level (keeps logic headless). */
export interface LevelRules {
  map: readonly string[];
  target: BubbleTarget;
  moveLimit: number | null;
  newRowEvery: number;
}

export interface CheatFlags {
  wild: boolean;
  freeze: boolean;
}

export interface ShotOutcome {
  id: number;
  angle: number;
  wild: boolean;
  color: number;
  path: Point[];
  cell: Cell | null;
  pops: BubbleMark[];
  floats: BubbleMark[];
  rowAdded: boolean;
}

export interface BubbleState {
  phase: "playing" | "over";
  levelNum: number;
  rows: BubbleRow[];
  loaded: number;
  next: number;
  score: number;
  popped: number;
  shots: number;
  movesUsed: number;
  moveLimit: number | null;
  target: BubbleTarget;
  newRowEvery: number;
  sinceRow: number;
  rowsAdded: number;
  cheats: CheatFlags;
  lastShot: ShotOutcome | null;
  won: boolean;
  reason: string;
}

export interface BubbleModel {
  state: BubbleState;
  rng: RngState;
}

export function colsIn(row: BubbleRow): number {
  return row.off ? COLS_B : COLS_A;
}

export function cellX(row: BubbleRow, c: number): number {
  return OX + c * DX + (row.off ? 15 : 0);
}

export function cellY(r: number): number {
  return OY + r * DY;
}

export function clampAngle(a: number): number {
  return Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, a));
}

export function cloneRows(rows: readonly BubbleRow[]): BubbleRow[] {
  return rows.map((row) => ({ off: row.off, cells: row.cells.slice() }));
}

export function cloneTarget(target: BubbleTarget): BubbleTarget {
  return target.type === "score" ? { type: "score", value: target.value } : { type: "clear" };
}

export function cloneState(state: BubbleState): BubbleState {
  return {
    ...state,
    rows: cloneRows(state.rows),
    target: cloneTarget(state.target),
    cheats: { ...state.cheats },
    lastShot: null,
  };
}

/* ---------------------------------- random --------------------------------- */

export interface RngState {
  a: number;
}

/** Deterministic mulberry32 stream (identical to the legacy generator). */
export function createSeededRandom(seed: number): RngState {
  return { a: seed >>> 0 };
}

export function nextRandom(rng: RngState): number {
  let a = rng.a | 0;
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  rng.a = a >>> 0;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function cloneRandom(rng: RngState): RngState {
  return { a: rng.a };
}

/* ----------------------------------- board ---------------------------------- */

export const CHAR_COLOR: Record<string, number> = { R: 0, B: 1, G: 2, Y: 3, P: 4 };
export const COLOR_CHARS = ["R", "B", "G", "Y", "P"] as const;

/** Expands a level map (row strings with "." holes) into staggered rows. */
export function buildRows(level: LevelRules): BubbleRow[] {
  return level.map.map((line, r) => ({
    off: r % 2,
    cells: Array.from(line, (ch) => (ch === "." ? null : CHAR_COLOR[ch] ?? null)),
  }));
}

export function countBubbles(rows: readonly BubbleRow[]): number {
  let total = 0;
  for (const row of rows) {
    for (const value of row.cells) if (value !== null) total += 1;
  }
  return total;
}

export function lowestBubbleRow(rows: readonly BubbleRow[]): number {
  for (let r = rows.length - 1; r >= 0; r -= 1) {
    const row = rows[r];
    if (row && row.cells.some((value) => value !== null)) return r;
  }
  return 0;
}

export function gridEmpty(rows: readonly BubbleRow[]): boolean {
  return rows.every((row) => row.cells.every((value) => value === null));
}

export function colorsPresent(rows: readonly BubbleRow[]): number[] {
  const seen = new Set<number>();
  for (const row of rows) {
    for (const value of row.cells) if (value !== null) seen.add(value);
  }
  return Array.from(seen);
}

/** Six neighbours on the staggered hex-ish grid. */
export function neighbors(rows: readonly BubbleRow[], r: number, c: number): Cell[] {
  const row = rows[r];
  if (!row) return [];
  const out: Cell[] = [
    [r, c - 1],
    [r, c + 1],
  ];
  if (row.off === 0) out.push([r - 1, c - 1], [r - 1, c], [r + 1, c - 1], [r + 1, c]);
  else out.push([r - 1, c], [r - 1, c + 1], [r + 1, c], [r + 1, c + 1]);
  return out.filter(([rr, cc]) => {
    if (rr < 0 || rr >= rows.length) return false;
    const target = rows[rr];
    return target !== undefined && cc >= 0 && cc < colsIn(target);
  });
}

export function findCluster(rows: readonly BubbleRow[], r0: number, c0: number): Cell[] {
  const color = rows[r0]?.cells[c0];
  if (color === null || color === undefined) return [];
  const seen = new Set<string>([`${r0}:${c0}`]);
  const out: Cell[] = [[r0, c0]];
  const stack: Cell[] = [[r0, c0]];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur) continue;
    for (const nb of neighbors(rows, cur[0], cur[1])) {
      const key = `${nb[0]}:${nb[1]}`;
      if (seen.has(key)) continue;
      if (rows[nb[0]]?.cells[nb[1]] === color) {
        seen.add(key);
        out.push(nb);
        stack.push(nb);
      }
    }
  }
  return out;
}

/** Bubbles no longer connected to the ceiling row. */
export function findFloating(rows: readonly BubbleRow[]): Cell[] {
  const seen = new Set<string>();
  const stack: Cell[] = [];
  const top = rows[0];
  if (top) {
    for (let c = 0; c < colsIn(top); c += 1) {
      if (top.cells[c] !== null) {
        seen.add(`0:${c}`);
        stack.push([0, c]);
      }
    }
  }
  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur) continue;
    for (const nb of neighbors(rows, cur[0], cur[1])) {
      const key = `${nb[0]}:${nb[1]}`;
      if (seen.has(key)) continue;
      if (rows[nb[0]]?.cells[nb[1]] !== null) {
        seen.add(key);
        stack.push(nb);
      }
    }
  }
  const floating: Cell[] = [];
  for (let r = 0; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row) continue;
    for (let c = 0; c < colsIn(row); c += 1) {
      if (row.cells[c] !== null && !seen.has(`${r}:${c}`)) floating.push([r, c]);
    }
  }
  return floating;
}

/** Virtual row below the stack so shots can land while every row is full. */
export function rowAt(rows: readonly BubbleRow[], r: number): BubbleRow {
  const existing = rows[r];
  if (existing) return existing;
  const off = rows.length > 0 ? ((rows[rows.length - 1]?.off ?? 0) ^ 1) : 0;
  return { off, cells: new Array<number | null>(off ? COLS_B : COLS_A).fill(null) };
}

export function ensureRow(rows: BubbleRow[], r: number): void {
  while (rows.length <= r) {
    const off = rows.length > 0 ? ((rows[rows.length - 1]?.off ?? 0) ^ 1) : 0;
    rows.push({ off, cells: new Array<number | null>(off ? COLS_B : COLS_A).fill(null) });
  }
}

export function isSupported(rows: readonly BubbleRow[], r: number, c: number): boolean {
  if (r === 0) return true;
  const row = rowAt(rows, r);
  const up: Cell[] = row.off === 0 ? [[r - 1, c - 1], [r - 1, c]] : [[r - 1, c], [r - 1, c + 1]];
  for (const [rr, cc] of up) {
    const u = rows[rr];
    if (rr >= 0 && rr < rows.length && u && cc >= 0 && cc < colsIn(u) && u.cells[cc] !== null) return true;
  }
  if (c > 0 && (row.cells[c - 1] ?? null) !== null) return true;
  if (c < colsIn(row) - 1 && (row.cells[c + 1] ?? null) !== null) return true;
  return false;
}

export function nearestCell(rows: readonly BubbleRow[], x: number, y: number): Cell | null {
  let best: Cell | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  const limit = Math.min(MAX_ROWS, rows.length + 1);
  for (let r = 0; r < limit; r += 1) {
    const row = rowAt(rows, r);
    for (let c = 0; c < colsIn(row); c += 1) {
      if ((row.cells[c] ?? null) !== null || !isSupported(rows, r, c)) continue;
      const dx = cellX(row, c) - x;
      const dy = cellY(r) - y;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = [r, c];
      }
    }
  }
  return best;
}

export function dangerBubbles(rows: readonly BubbleRow[]): Cell[] {
  const out: Cell[] = [];
  for (let r = DANGER_ROW; r < rows.length; r += 1) {
    const row = rows[r];
    if (!row) continue;
    for (let c = 0; c < colsIn(row); c += 1) {
      if (row.cells[c] !== null) out.push([r, c]);
    }
  }
  return out;
}

/* ------------------------------ shot simulation ----------------------------- */

/**
 * Collision test against the staggered grid. Only rows/columns within one
 * bubble of the projectile can overlap, so this checks a small window instead
 * of scanning the whole board (same geometry as the legacy loop).
 */
function hitsBubble(rows: readonly BubbleRow[], x: number, y: number, limit: number): boolean {
  if (y <= OY + RADIUS) return true;
  const approxRow = Math.round((y - OY) / DY);
  for (let rr = approxRow - 1; rr <= approxRow + 1; rr += 1) {
    if (rr < 0 || rr >= rows.length) continue;
    const row = rows[rr];
    if (!row) continue;
    const approxCol = Math.round((x - OX - (row.off ? 15 : 0)) / DX);
    for (let cc = approxCol - 2; cc <= approxCol + 2; cc += 1) {
      if (cc < 0 || cc >= colsIn(row)) continue;
      if ((row.cells[cc] ?? null) === null) continue;
      const dx = cellX(row, cc) - x;
      const dy = cellY(rr) - y;
      if (dx * dx + dy * dy < limit) return true;
    }
  }
  return false;
}

/** Deterministic shot physics: straight line, wall bounces, first hit stops. */
export function simulateShot(rows: readonly BubbleRow[], angle: number): ShotSim {
  let x = BOARD_W / 2;
  let y = SHOOTER_Y - 16;
  let vx = Math.cos(angle) * SHOT_SPEED;
  let vy = Math.sin(angle) * SHOT_SPEED;
  const path: Point[] = [{ x, y }];
  const dt = 1 / 120;
  const limit = (2 * RADIUS - 2) * (2 * RADIUS - 2);
  for (let i = 0; i < 1600; i += 1) {
    x += vx * dt;
    y += vy * dt;
    if (x < OX + RADIUS) {
      x = OX + RADIUS;
      vx = Math.abs(vx);
    }
    if (x > BOARD_W - OX - RADIUS + 10) {
      x = BOARD_W - OX - RADIUS + 10;
      vx = -Math.abs(vx);
    }
    const hit = hitsBubble(rows, x, y, limit);
    if (hit || i % 2 === 0) path.push({ x, y });
    if (hit) break;
  }
  return { path, cell: nearestCell(rows, x, y) };
}

/** Picks the colour that makes the biggest cluster at a landing cell (wild cheat). */
export function bestWildColor(rows: BubbleRow[], r: number, c: number, fallback: number): number {
  const candidates = new Set<number>([fallback]);
  for (const [rr, cc] of neighbors(rows, r, c)) {
    const value = rows[rr]?.cells[cc] ?? null;
    if (value !== null) candidates.add(value);
  }
  const row = rows[r];
  if (!row) return fallback;
  let best = fallback;
  let bestCount = -1;
  for (const color of candidates) {
    row.cells[c] = color;
    const count = findCluster(rows, r, c).length;
    row.cells[c] = null;
    if (count > bestCount) {
      bestCount = count;
      best = color;
    }
  }
  return best;
}

/* ------------------------------- state factory ------------------------------ */

export function createModel(level: LevelRules, levelNum: number, seed: number): BubbleModel {
  const rows = buildRows(level);
  const rng = createSeededRandom(seed);
  const palette = colorsPresent(rows);
  const pick = (): number =>
    palette.length > 0 ? palette[Math.floor(nextRandom(rng) * palette.length)] ?? 0 : 0;
  const moveLimit =
    level.moveLimit !== null && Number.isFinite(level.moveLimit)
      ? Math.max(1, Math.floor(level.moveLimit))
      : null;
  const newRowEvery = Math.max(2, Math.floor(Number(level.newRowEvery) || NEW_ROW_EVERY));
  return {
    state: {
      phase: "playing",
      levelNum: Math.max(1, Math.floor(Number(levelNum) || 1)),
      rows,
      loaded: pick(),
      next: pick(),
      score: 0,
      popped: 0,
      shots: 0,
      movesUsed: 0,
      moveLimit,
      target: cloneTarget(level.target),
      newRowEvery,
      sinceRow: 0,
      rowsAdded: 0,
      cheats: { wild: false, freeze: false },
      lastShot: null,
      won: false,
      reason: "",
    },
    rng,
  };
}

export function isTargetMet(state: BubbleState): boolean {
  if (state.target.type === "score") {
    return state.score >= state.target.value || gridEmpty(state.rows);
  }
  return gridEmpty(state.rows);
}

function addRow(rows: BubbleRow[], rowsAdded: number): void {
  const palette = colorsPresent(rows).sort((a, b) => a - b);
  const off = (rows[0]?.off ?? 0) ^ 1;
  const count = off ? COLS_B : COLS_A;
  const cells: (number | null)[] = [];
  for (let c = 0; c < count; c += 1) {
    cells.push(palette.length > 0 ? palette[(c + rowsAdded) % palette.length] ?? 0 : 0);
  }
  rows.unshift({ off, cells });
}

/**
 * Applies a precomputed shot to the model (mutates rows/score/moves/rng) and
 * reports what changed so the view can animate pops and drops.
 */
export function applyShot(model: BubbleModel, sim: ShotSim, angle: number): ShotOutcome {
  const state = model.state;
  const shot: ShotOutcome = {
    id: state.shots + 1,
    angle,
    wild: state.cheats.wild,
    color: state.loaded,
    path: sim.path,
    cell: sim.cell,
    pops: [],
    floats: [],
    rowAdded: false,
  };
  state.shots += 1;
  state.movesUsed += 1;
  state.lastShot = shot;

  if (!sim.cell) {
    state.phase = "over";
    state.won = false;
    state.reason = "jammed";
    return shot;
  }

  const [r, c] = sim.cell;
  ensureRow(state.rows, r);
  let color = state.loaded;
  if (state.cheats.wild) color = bestWildColor(state.rows, r, c, state.loaded);
  shot.color = color;

  const row = state.rows[r];
  if (!row) return shot;
  row.cells[c] = color;

  const cluster = findCluster(state.rows, r, c);
  if (cluster.length >= POP_MIN) {
    shot.pops = cluster.map<BubbleMark>(([rr, cc]) => [rr, cc, state.rows[rr]?.cells[cc] ?? 0]);
    for (const [rr, cc] of cluster) {
      const target = state.rows[rr];
      if (target) target.cells[cc] = null;
    }
    state.score += cluster.length * 10;
    state.popped += cluster.length;
    const floating = findFloating(state.rows);
    if (floating.length > 0) {
      shot.floats = floating.map<BubbleMark>(([rr, cc]) => [rr, cc, state.rows[rr]?.cells[cc] ?? 0]);
      for (const [rr, cc] of floating) {
        const target = state.rows[rr];
        if (target) target.cells[cc] = null;
      }
      state.score += floating.length * 20;
      state.popped += floating.length;
    }
  }

  state.sinceRow += 1;
  if (isTargetMet(state)) {
    state.phase = "over";
    state.won = true;
    state.reason = state.target.type === "score" ? "score" : "clear";
    return shot;
  }

  if (state.sinceRow >= state.newRowEvery && !state.cheats.freeze) {
    state.sinceRow = 0;
    state.rowsAdded += 1;
    addRow(state.rows, state.rowsAdded);
    shot.rowAdded = true;
  }

  if (dangerBubbles(state.rows).length > 0) {
    state.phase = "over";
    state.won = false;
    state.reason = "danger";
    return shot;
  }
  if (state.moveLimit !== null && state.movesUsed >= state.moveLimit) {
    state.phase = "over";
    state.won = false;
    state.reason = "moves";
    return shot;
  }

  state.loaded = state.next;
  const palette = colorsPresent(state.rows);
  state.next =
    palette.length > 0 ? palette[Math.floor(nextRandom(model.rng) * palette.length)] ?? 0 : 0;
  return shot;
}

/** Simulates and applies one shot in a single call. */
export function resolveShot(model: BubbleModel, angle: number): ShotOutcome {
  const clamped = clampAngle(angle);
  return applyShot(model, simulateShot(model.state.rows, clamped), clamped);
}

/* ----------------------------------- hint ---------------------------------- */

export interface Hint {
  angle: number;
  cell: Cell;
  pops: number;
  floats: number;
  gain: number;
}

/** Best aim angle for the current shot: prefers big pops then drops. */
export function findHint(state: BubbleState, steps = 48): Hint | null {
  if (state.phase !== "playing") return null;
  let best: Hint | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < steps; i += 1) {
    const angle = MIN_ANGLE + ((MAX_ANGLE - MIN_ANGLE) * i) / Math.max(1, steps - 1);
    const sim = simulateShot(state.rows, angle);
    if (!sim.cell) continue;
    const [r, c] = sim.cell;
    const rows = cloneRows(state.rows);
    ensureRow(rows, r);
    const row = rows[r];
    if (!row) continue;
    const color = state.cheats.wild ? bestWildColor(rows, r, c, state.loaded) : state.loaded;
    row.cells[c] = color;
    const cluster = findCluster(rows, r, c);
    let pops = 0;
    let floats = 0;
    if (cluster.length >= POP_MIN) {
      pops = cluster.length;
      for (const [rr, cc] of cluster) {
        const target = rows[rr];
        if (target) target.cells[cc] = null;
      }
      floats = findFloating(rows).length;
    }
    const gain = pops * 10 + floats * 20;
    const value = (pops > 0 ? 1000 : 0) + gain * 100 - r * 10 - c;
    if (value > bestScore) {
      bestScore = value;
      best = { angle, cell: sim.cell, pops, floats, gain };
    }
  }
  return best;
}

/* ---------------------------------- solver --------------------------------- */

export interface SolveOptions {
  /** Beam width; 1 is a pure greedy run. Default 6. */
  beamWidth?: number;
  /** Aim angles sampled across the legal arc. Default 25. */
  angleSteps?: number;
  /** Shot horizon; defaults to the level move limit or 80. */
  horizon?: number;
}

interface BeamNode {
  model: BubbleModel;
  value: number;
  parent: BeamNode | null;
  angle: number;
}

function beamValue(state: BubbleState): number {
  const remaining = countBubbles(state.rows);
  const lowest = lowestBubbleRow(state.rows);
  let value = -remaining * 12 - state.rows.length * 2 - Math.max(0, lowest - (DANGER_ROW - 4)) * 30;
  if (state.target.type === "score") {
    value += Math.min(1, state.score / Math.max(1, state.target.value)) * 600;
  }
  return value;
}

function trail(node: BeamNode): number[] {
  const angles: number[] = [];
  for (let current: BeamNode | null = node; current && current.parent; current = current.parent) {
    angles.unshift(current.angle);
  }
  return angles;
}

/**
 * Beam search over aim angles with the real shot rules and colour stream.
 * Returns a winning angle sequence, or null. Deterministic: angles and ties
 * keep their order.
 */
export function solveLevel(
  level: LevelRules,
  levelNum: number,
  seed: number,
  options: SolveOptions = {},
): number[] | null {
  const width = Math.max(1, options.beamWidth ?? 6);
  const steps = Math.max(3, options.angleSteps ?? 25);
  const horizon = Math.max(1, options.horizon ?? (level.moveLimit ?? 80));
  const angles: number[] = [];
  for (let i = 0; i < steps; i += 1) {
    angles.push(MIN_ANGLE + ((MAX_ANGLE - MIN_ANGLE) * i) / (steps - 1));
  }

  const start = createModel(level, levelNum, seed);
  let frontier: BeamNode[] = [
    { model: start, value: beamValue(start.state), parent: null, angle: -Math.PI / 2 },
  ];

  for (let depth = 0; depth < horizon; depth += 1) {
    const children: BeamNode[] = [];
    for (const node of frontier) {
      if (node.model.state.phase !== "playing") continue;
      const seen = new Set<string>();
      for (const angle of angles) {
        const sim = simulateShot(node.model.state.rows, angle);
        if (!sim.cell) continue;
        const key = `${sim.cell[0]}:${sim.cell[1]}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const model: BubbleModel = {
          state: cloneState(node.model.state),
          rng: cloneRandom(node.model.rng),
        };
        applyShot(model, sim, angle);
        if (model.state.phase === "over" && !model.state.won) continue;
        const child: BeamNode = { model, value: beamValue(model.state), parent: node, angle };
        if (model.state.won) return trail(child);
        children.push(child);
      }
    }
    if (children.length === 0) return null;
    children.sort((a, b) => b.value - a.value);
    frontier = children.slice(0, width);
  }
  return null;
}

/** Replays an angle sequence with the real rules; used by tests and validation. */
export function replayAngles(
  level: LevelRules,
  levelNum: number,
  seed: number,
  angles: readonly number[],
): BubbleModel {
  const model = createModel(level, levelNum, seed);
  for (const angle of angles) {
    if (model.state.phase !== "playing") break;
    resolveShot(model, angle);
  }
  return model;
}
