/*
 * Pure bridge-building rules and physics, ported from
 * Gaming/bridge-construction-sim.js. No Phaser, no DOM: shared by the scene,
 * the session, the level campaign validator and the unit tests.
 *
 * The simulator is the legacy Verlet integration + rigid beam constraints:
 * free nodes fall, beams pull their endpoints back to the rest length, water
 * stops falling nodes, and the level is lost when the load node drops past
 * LOAD_FAIL_Y. Levels are won after `target` simulated frames.
 */

export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 540;
/** Cost of one beam in dollars. */
export const BEAM_COST = 50;
/** Grid row heights for the inner nodes (top row first). */
export const ROW_YS = [150, 250, 350, 400] as const;
/** Bank anchor heights on both shores. */
export const BANK_YS = [200, 300, 400] as const;
/** The load node may not drop below this line. */
export const LOAD_FAIL_Y = 400;
/** Falling nodes stop at the water line. */
export const WATER_Y = 480;
export const MAX_LEVEL = 9999;
export const MIN_GAP = 320;
export const MAX_GAP = 840;
export const MAX_LOAD = 14;
export const MAX_TARGET = 540;
/** Pinned bank anchors: three on each shore. */
export const BANK_NODE_COUNT = BANK_YS.length * 2;
export const GRID_ROWS = ROW_YS.length;

/**
 * Beam counts of the legacy reference truss per grid column count. The
 * endless generator keeps its budget at this cost + $100, so the reference
 * truss always fits.
 */
export const REFERENCE_BEAMS: Readonly<Record<number, number>> = { 3: 13, 5: 21, 7: 29 };

/** The level fields the rules need (kept separate from the campaign envelope). */
export interface BridgeLevelRules {
  id?: number;
  name?: string;
  budget: number;
  gap: number;
  maxLoad: number;
  target: number;
  /** Overrides the gap-based column count (online classic layout). */
  cols?: number;
  note?: string;
}

export interface BridgeNode {
  x: number;
  y: number;
  oldx: number;
  oldy: number;
  pinned: boolean;
  isLoad: boolean;
}

export interface BridgeBeam {
  n1: number;
  n2: number;
  length: number;
}

export type BridgePhase = "building" | "testing" | "won" | "lost";

export interface BridgeState {
  levelId: number;
  levelName: string;
  gap: number;
  cols: number;
  leftX: number;
  rightX: number;
  nodes: BridgeNode[];
  beams: BridgeBeam[];
  budget: number;
  beamCost: number;
  maxLoad: number;
  target: number;
  phase: BridgePhase;
  selectedNode: number | null;
  simFrame: number;
  message: string;
}

export type BeamPair = readonly [number, number];

export interface ClickResult {
  /** Node selected after the click, or null. */
  selected: number | null;
  /** Beam created by this click, if any. */
  added: BridgeBeam | null;
}

export interface SimulationResult {
  survived: boolean;
  frames: number;
  beams: number;
  spent: number;
  budgetLeft: number;
}

/** Legacy column rule: 3 columns under 500px, 5 under 740px, else 7. */
export function levelCols(level: { gap: number; cols?: number }): number {
  if (level.cols) return level.cols;
  return level.gap < 500 ? 3 : level.gap < 740 ? 5 : 7;
}

/** Legacy mulberry32 stream; identical across platforms and runs. */
export function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Row-major grid node index (after the six bank anchors). */
export function gridNodeIndex(col: number, row: number): number {
  return BANK_NODE_COUNT + col * GRID_ROWS + row;
}

/** Index of the load node for a column count (top row, centre column). */
export function loadNodeIndex(cols: number): number {
  return gridNodeIndex(Math.floor(cols / 2), 0);
}

/** Builds the fresh level geometry and state, exactly like the legacy game. */
export function getInitialState(level: BridgeLevelRules): BridgeState {
  const gap = Math.max(MIN_GAP, Math.min(MAX_GAP, Number(level.gap) || 800));
  const cols = levelCols(level);
  const leftX = (CANVAS_WIDTH - gap) / 2;
  const rightX = leftX + gap;
  const nodes: BridgeNode[] = [];

  for (const y of BANK_YS) nodes.push({ x: leftX, y, oldx: leftX, oldy: y, pinned: true, isLoad: false });
  for (const y of BANK_YS) nodes.push({ x: rightX, y, oldx: rightX, oldy: y, pinned: true, isLoad: false });

  for (let col = 0; col < cols; col += 1) {
    const x = leftX + ((col + 1) * gap) / (cols + 1);
    for (const y of ROW_YS) nodes.push({ x, y, oldx: x, oldy: y, pinned: false, isLoad: false });
  }

  const load = nodes[loadNodeIndex(cols)];
  if (load) load.isLoad = true;

  return {
    levelId: Math.max(0, Math.floor(Number(level.id) || 1)),
    levelName: level.name ?? "Level",
    gap,
    cols,
    leftX,
    rightX,
    nodes,
    beams: [],
    budget: Math.max(0, Math.floor(Number(level.budget) || 1000)),
    beamCost: BEAM_COST,
    maxLoad: Math.max(0.5, Number(level.maxLoad) || 2.5),
    target: Math.max(60, Math.floor(Number(level.target) || 400)),
    phase: "building",
    selectedNode: null,
    simFrame: 0,
    message: "",
  };
}

/** Closest node within `radius` canvas units, or null. */
export function nodeAt(state: BridgeState, x: number, y: number, radius = 25): number | null {
  let closest: number | null = null;
  let minDist = radius;
  for (let index = 0; index < state.nodes.length; index += 1) {
    const node = state.nodes[index];
    if (!node) continue;
    const dist = Math.hypot(node.x - x, node.y - y);
    if (dist < minDist) {
      minDist = dist;
      closest = index;
    }
  }
  return closest;
}

export function beamExists(state: BridgeState, n1: number, n2: number): boolean {
  return state.beams.some(
    (beam) => (beam.n1 === n1 && beam.n2 === n2) || (beam.n1 === n2 && beam.n2 === n1),
  );
}

/** Adds a beam when it is new and affordable; returns it or null. */
export function addBeam(state: BridgeState, n1: number, n2: number): BridgeBeam | null {
  const a = state.nodes[n1];
  const b = state.nodes[n2];
  if (!a || !b || n1 === n2) return null;
  if (beamExists(state, n1, n2)) return null;
  if (state.budget < state.beamCost) return null;
  const length = Math.hypot(a.x - b.x, a.y - b.y);
  const beam: BridgeBeam = { n1, n2, length };
  state.beams.push(beam);
  state.budget -= state.beamCost;
  return beam;
}

/**
 * Legacy click rule in the building phase: the first click selects a node,
 * clicking it again deselects, clicking another node builds the beam (when
 * new and affordable). Empty space clears the selection.
 */
export function clickNode(state: BridgeState, x: number, y: number, radius = 25): ClickResult {
  const closest = nodeAt(state, x, y, radius);
  if (state.phase !== "building") return { selected: state.selectedNode, added: null };

  if (closest === null) {
    state.selectedNode = null;
    return { selected: null, added: null };
  }
  if (state.selectedNode === null) {
    state.selectedNode = closest;
    return { selected: closest, added: null };
  }
  if (state.selectedNode === closest) {
    state.selectedNode = null;
    return { selected: null, added: null };
  }

  const added = addBeam(state, state.selectedNode, closest);
  state.selectedNode = null;
  return { selected: null, added };
}

/** Switches from building to testing and clears stored velocities. */
export function startTest(state: BridgeState): boolean {
  if (state.phase !== "building") return false;
  state.phase = "testing";
  state.simFrame = 0;
  state.message = "";
  for (const node of state.nodes) {
    node.oldx = node.x;
    node.oldy = node.y;
  }
  return true;
}

/** One simulation frame: the legacy Verlet + constraint solver step. */
export function updatePhysics(state: BridgeState): void {
  if (state.phase !== "testing") return;
  const { nodes, beams } = state;

  // 1. Verlet integration (motion and gravity).
  for (const node of nodes) {
    if (node.pinned) continue;
    const vx = (node.x - node.oldx) * 0.98;
    const vy = (node.y - node.oldy) * 0.98;
    node.oldx = node.x;
    node.oldy = node.y;
    node.x += vx;
    node.y += vy;
    node.y += node.isLoad ? state.maxLoad : 0.5;
  }

  // 2. Constraint satisfaction (beam stiffness), five iterations like legacy.
  for (let iter = 0; iter < 5; iter += 1) {
    for (const beam of beams) {
      const n1 = nodes[beam.n1];
      const n2 = nodes[beam.n2];
      if (!n1 || !n2) continue;
      const dx = n2.x - n1.x;
      const dy = n2.y - n1.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist === 0) continue;
      const diff = (beam.length - dist) / dist;
      const offsetX = dx * diff * 0.5;
      const offsetY = dy * diff * 0.5;
      if (!n1.pinned) {
        n1.x -= offsetX;
        n1.y -= offsetY;
      }
      if (!n2.pinned) {
        n2.x += offsetX;
        n2.y += offsetY;
      }
    }
  }

  // 3. Water collision: stop the fall and kill the bounce.
  for (const node of nodes) {
    if (!node.pinned && node.y > WATER_Y) {
      node.y = WATER_Y;
      node.oldy = node.y;
    }
  }

  // 4. Win/lose check.
  const loadNode = nodes.find((node) => node.isLoad);
  if (loadNode && loadNode.y > LOAD_FAIL_Y) {
    state.phase = "lost";
    state.message = "Bridge collapsed!";
  } else {
    state.simFrame += 1;
    if (state.simFrame > state.target) {
      state.phase = "won";
      state.message = "Bridge held!";
    }
  }
}

/** Restores the level geometry, budget and building phase (legacy "clear"). */
export function clearBoard(state: BridgeState, level: BridgeLevelRules): void {
  const fresh = getInitialState(level);
  state.nodes = fresh.nodes;
  state.beams = [];
  state.budget = fresh.budget;
  state.phase = "building";
  state.selectedNode = null;
  state.simFrame = 0;
  state.message = "";
}

/**
 * Reference Warren truss used for validation: top and bottom chords,
 * alternating diagonals, a vertical at every column and three anchors per
 * shore. Costs exactly REFERENCE_BEAMS[cols] + 2 beams (15/23/31).
 */
export function warrenTruss(cols: number): BeamPair[] {
  const bottom = GRID_ROWS - 1;
  const pairs: BeamPair[] = [];

  for (let col = 0; col + 1 < cols; col += 1) {
    pairs.push([gridNodeIndex(col, 0), gridNodeIndex(col + 1, 0)]);
    pairs.push([gridNodeIndex(col, bottom), gridNodeIndex(col + 1, bottom)]);
    if (col % 2 === 0) pairs.push([gridNodeIndex(col, 0), gridNodeIndex(col + 1, bottom)]);
    else pairs.push([gridNodeIndex(col, bottom), gridNodeIndex(col + 1, 0)]);
  }
  for (let col = 0; col < cols; col += 1) {
    pairs.push([gridNodeIndex(col, 0), gridNodeIndex(col, bottom)]);
  }

  pairs.push([gridNodeIndex(0, 0), 0]);
  pairs.push([gridNodeIndex(0, 1), 1]);
  pairs.push([gridNodeIndex(0, bottom), 2]);
  pairs.push([gridNodeIndex(cols - 1, 0), 3]);
  pairs.push([gridNodeIndex(cols - 1, 1), 4]);
  pairs.push([gridNodeIndex(cols - 1, bottom), 5]);
  return pairs;
}

/**
 * Runs the physical simulation with a beam layout (the reference truss by
 * default) and reports whether the load survived the target frames inside
 * the level budget.
 */
export function simulateLevel(
  level: BridgeLevelRules,
  pairs: readonly BeamPair[] = warrenTruss(levelCols(level)),
): SimulationResult {
  const state = getInitialState(level);
  for (const [n1, n2] of pairs) addBeam(state, n1, n2);
  const beams = state.beams.length;
  const spent = beams * state.beamCost;
  startTest(state);

  let frames = 0;
  const cap = state.target + 2;
  while (state.phase === "testing" && frames < cap) {
    updatePhysics(state);
    frames += 1;
  }

  return {
    survived: state.phase === "won",
    frames,
    beams,
    spent,
    budgetLeft: state.budget,
  };
}

/** True when the reference truss wins within the level budget. */
export function isSolvable(level: BridgeLevelRules): boolean {
  const result = simulateLevel(level);
  return result.survived && result.spent <= level.budget;
}
