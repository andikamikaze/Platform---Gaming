/*
 * Pure jigsaw rules shared by the session, the level validator and the Phaser
 * scene. No Phaser, no DOM.
 *
 * Ported from Gaming/jigsaw-puzzle.js: seeded RNG, interlocking edge signs,
 * piece-path geometry and the "home cell + upright rotation" acceptance rule.
 */
import { ART_HEIGHT, ART_WIDTH } from "./art";

/** Tab size relative to the shorter side of a piece (legacy 0.22). */
export const TAB_RATIO = 0.22;

/** 0 means a flat border edge, 1 a tab and -1 a blank. */
export type EdgeSign = -1 | 0 | 1;

export interface Vec2 {
  x: number;
  y: number;
}

export interface PieceEdges {
  top: EdgeSign;
  right: EdgeSign;
  bottom: EdgeSign;
  left: EdgeSign;
}

export interface JigsawPiece {
  id: string;
  homeCol: number;
  homeRow: number;
  /** Degrees, always a multiple of 90. */
  rot: number;
  placed: boolean;
}

/** The serialisable part of a level: board size, rotation flag, art and edge seed. */
export interface JigsawSpec {
  cols: number;
  rows: number;
  rotation: boolean;
  artIdx: number;
  edgeSeed: number;
}

export type PathSegment =
  | { kind: "line"; to: Vec2 }
  | { kind: "cubic"; c1: Vec2; c2: Vec2; to: Vec2 };

export interface PiecePath {
  start: Vec2;
  segments: PathSegment[];
}

export interface PieceSetup {
  pieces: JigsawPiece[];
  /** Tray order of piece ids, shuffled deterministically from the level seed. */
  order: string[];
}

export interface SolutionCell {
  id: string;
  col: number;
  row: number;
}

/** Mulberry32, identical to the legacy generator. */
export function createSeededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic Fisher-Yates shuffle. */
export function shuffleWith<T>(items: readonly T[], random: () => number): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const current = result[i];
    const other = result[j];
    if (current === undefined || other === undefined) continue;
    result[i] = other;
    result[j] = current;
  }
  return result;
}

export function normRot(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/** Stable +1/-1 per internal edge so neighbouring pieces interlock. */
export function edgeSign(col: number, row: number, seed: number, vertical: boolean): 1 | -1 {
  let hash =
    ((col + 1) * 374761393) ^
    ((row + 1) * 668265263) ^
    ((seed + 1) * 1442695041) ^
    (vertical ? 2246822519 : 3266489917);
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  hash = (hash ^ (hash >>> 16)) >>> 0;
  return hash % 2 === 0 ? 1 : -1;
}

export function pieceEdges(
  col: number,
  row: number,
  cols: number,
  rows: number,
  seed: number,
): PieceEdges {
  const flip = (sign: 1 | -1): EdgeSign => (sign === 1 ? -1 : 1);
  return {
    top: row === 0 ? 0 : flip(edgeSign(col, row - 1, seed, true)),
    right: col === cols - 1 ? 0 : edgeSign(col, row, seed, false),
    bottom: row === rows - 1 ? 0 : edgeSign(col, row, seed, true),
    left: col === 0 ? 0 : flip(edgeSign(col - 1, row, seed, false)),
  };
}

/**
 * Clockwise jigsaw outline of one piece in artwork coordinates, using the
 * legacy cubic tab curves. `sign` follows the legacy convention: 1 is a tab
 * sticking out of the piece, -1 a blank cutting into it.
 */
export function piecePath(
  col: number,
  row: number,
  cols: number,
  rows: number,
  seed: number,
): PiecePath {
  const width = ART_WIDTH / cols;
  const height = ART_HEIGHT / rows;
  const tab = Math.min(width, height) * TAB_RATIO;
  const edges = pieceEdges(col, row, cols, rows, seed);
  const start: Vec2 = { x: col * width, y: row * height };
  const segments: PathSegment[] = [];

  const edge = (
    x0: number,
    y0: number,
    dx: number,
    dy: number,
    nx: number,
    ny: number,
    length: number,
    sign: number,
  ): void => {
    if (!sign) {
      segments.push({ kind: "line", to: { x: x0 + dx * length, y: y0 + dy * length } });
      return;
    }
    const offset = tab * sign;
    const a = length * 0.35;
    const b = length * 0.65;
    const mid = length * 0.5;
    const near = offset * 0.2;
    const far = offset;

    segments.push({ kind: "line", to: { x: x0 + dx * a, y: y0 + dy * a } });
    segments.push({
      kind: "cubic",
      c1: { x: x0 + dx * (a + length * 0.05) + nx * near, y: y0 + dy * (a + length * 0.05) + ny * near },
      c2: {
        x: x0 + dx * (mid - length * 0.12) + nx * far,
        y: y0 + dy * (mid - length * 0.12) + ny * far,
      },
      to: { x: x0 + dx * mid + nx * far, y: y0 + dy * mid + ny * far },
    });
    segments.push({
      kind: "cubic",
      c1: {
        x: x0 + dx * (mid + length * 0.12) + nx * far,
        y: y0 + dy * (mid + length * 0.12) + ny * far,
      },
      c2: {
        x: x0 + dx * (b - length * 0.05) + nx * near,
        y: y0 + dy * (b - length * 0.05) + ny * near,
      },
      to: { x: x0 + dx * b, y: y0 + dy * b },
    });
    segments.push({ kind: "line", to: { x: x0 + dx * length, y: y0 + dy * length } });
  };

  edge(start.x, start.y, 1, 0, 0, -1, width, edges.top);
  edge(start.x + width, start.y, 0, 1, 1, 0, height, edges.right);
  edge(start.x + width, start.y + height, -1, 0, 0, 1, width, edges.bottom);
  edge(start.x, start.y + height, 0, -1, -1, 0, height, edges.left);

  return { start, segments };
}

function cubicAt(start: Vec2, c1: Vec2, c2: Vec2, end: Vec2, t: number): Vec2 {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return {
    x: a * start.x + b * c1.x + c * c2.x + d * end.x,
    y: a * start.y + b * c1.y + c * c2.y + d * end.y,
  };
}

/** Samples a path into a polygon, for Phaser Graphics and hit tests. */
export function flattenPath(path: PiecePath, steps = 16): Vec2[] {
  const points: Vec2[] = [path.start];
  let current = path.start;
  const safeSteps = Math.max(1, Math.floor(steps));
  for (const segment of path.segments) {
    if (segment.kind === "line") {
      points.push(segment.to);
    } else {
      for (let step = 1; step <= safeSteps; step += 1) {
        points.push(cubicAt(current, segment.c1, segment.c2, segment.to, step / safeSteps));
      }
    }
    current = segment.to;
  }
  return points;
}

/** Legacy per-level seed: edgeSeed mixed with the level number. */
export function pieceSeed(levelIndex: number, edgeSeed: number): number {
  return (edgeSeed ^ (levelIndex * 0x9e3779b1)) >>> 0;
}

/**
 * Builds the pieces for a level exactly like the legacy game: random quarter
 * turns when rotation is on (never all upright), then a shuffled tray order.
 */
export function createPieces(spec: JigsawSpec, levelIndex: number): PieceSetup {
  const random = createSeededRandom(pieceSeed(levelIndex, spec.edgeSeed));
  const pieces: JigsawPiece[] = [];
  for (let row = 0; row < spec.rows; row += 1) {
    for (let col = 0; col < spec.cols; col += 1) {
      pieces.push({
        id: `p${row * spec.cols + col}`,
        homeCol: col,
        homeRow: row,
        rot: spec.rotation ? 90 * Math.floor(random() * 4) : 0,
        placed: false,
      });
    }
  }
  if (spec.rotation && pieces.every((piece) => piece.rot === 0)) {
    const target = pieces[Math.floor(random() * pieces.length)];
    if (target) target.rot = 90 * (1 + Math.floor(random() * 3));
  }
  return { pieces, order: shuffleWith(pieces.map((piece) => piece.id), random) };
}

/** A piece only fits its home cell while upright. */
export function isAccepted(piece: JigsawPiece, col: number, row: number): boolean {
  return !piece.placed && col === piece.homeCol && row === piece.homeRow && normRot(piece.rot) === 0;
}

/**
 * The unique solution of a level: every piece in its home cell while upright.
 * Returns null when the homes do not cover the board exactly once.
 */
export function solutionCells(spec: JigsawSpec): SolutionCell[] | null {
  if (!Number.isInteger(spec.cols) || !Number.isInteger(spec.rows) || spec.cols < 1 || spec.rows < 1) {
    return null;
  }
  if (spec.cols * spec.rows < 2) return null;
  const seen = new Set<number>();
  const solution: SolutionCell[] = [];
  for (let row = 0; row < spec.rows; row += 1) {
    for (let col = 0; col < spec.cols; col += 1) {
      const cell = row * spec.cols + col;
      if (seen.has(cell)) return null;
      seen.add(cell);
      solution.push({ id: `p${cell}`, col, row });
    }
  }
  return seen.size === spec.cols * spec.rows ? solution : null;
}

export function isSolvableSpec(spec: JigsawSpec): boolean {
  return solutionCells(spec) !== null;
}

/** Each piece accepts exactly one cell, so a valid level has one solution. */
export function countSpecSolutions(spec: JigsawSpec): number {
  return solutionCells(spec) ? 1 : 0;
}
