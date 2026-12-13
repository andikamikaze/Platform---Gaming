/*
 * Pure Block Pop rules, board engine, scoring and solver, ported from
 * Gaming/block-pop.js. No Phaser, no DOM: reused by the scene, the session,
 * the level campaign and the unit tests.
 *
 * The legacy code mixed Math.random() into cell ids and level seeds. The port
 * is fully deterministic: every board comes from the level seed through a
 * mulberry32 stream whose state can be cloned by the solver.
 */

export const ROWS = 9;
export const COLS = 9;
export const CELL_COUNT = ROWS * COLS;

export type ColorId = "red" | "yellow" | "blue" | "green" | "purple";

export interface ColorInfo {
  readonly id: ColorId;
  readonly name: string;
  readonly hex: string;
  readonly edge: string;
  readonly soft: string;
}

export const COLORS: readonly ColorInfo[] = [
  { id: "red", name: "Red", hex: "#ef4444", edge: "#b91c1c", soft: "#fee2e2" },
  { id: "yellow", name: "Yellow", hex: "#f59e0b", edge: "#b45309", soft: "#fef3c7" },
  { id: "blue", name: "Blue", hex: "#3b82f6", edge: "#1d4ed8", soft: "#dbeafe" },
  { id: "green", name: "Green", hex: "#22c55e", edge: "#15803d", soft: "#dcfce7" },
  { id: "purple", name: "Purple", hex: "#a855f7", edge: "#7e22ce", soft: "#f3e8ff" },
];

export const COLOR_BY_ID = Object.fromEntries(COLORS.map((color) => [color.id, color])) as Record<
  ColorId,
  ColorInfo
>;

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

export type PowerKind = "rocket" | "bomb" | "rainbow";

export interface Cell {
  color: ColorId;
  power: PowerKind | null;
}

/** Row-major 9x9 board: `null` is an empty cell. */
export type Board = (Cell | null)[];

export type Collected = Record<ColorId, number>;

export interface BlockPopState {
  board: Board;
  score: number;
  moves: number;
  collected: Collected;
}

/** Only the level fields the rules need (keeps logic.ts free of levels.ts). */
export interface LevelRules {
  moves: number;
  colors: number;
  seed: number;
}

export function rowOf(index: number): number {
  return Math.floor(index / COLS);
}

export function colOf(index: number): number {
  return index % COLS;
}

export function inBounds(index: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < CELL_COUNT;
}

export function emptyCollected(): Collected {
  return { red: 0, yellow: 0, blue: 0, green: 0, purple: 0 };
}

export function randomColorId(rng: RngState, colorCount: number): ColorId {
  const count = Math.max(1, Math.min(COLORS.length, Math.floor(colorCount)));
  const pick = COLORS[Math.floor(nextRandom(rng) * count)];
  return pick?.id ?? "red";
}

export function createBoard(colorCount: number, rng: RngState): Board {
  const board: Board = [];
  for (let index = 0; index < CELL_COUNT; index += 1) {
    board.push({ color: randomColorId(rng, colorCount), power: null });
  }
  return board;
}

export function cloneBoard(board: Board): Board {
  return board.map((cell) => (cell ? { ...cell } : null));
}

export function cloneState(state: BlockPopState): BlockPopState {
  return {
    board: cloneBoard(state.board),
    score: state.score,
    moves: state.moves,
    collected: { ...state.collected },
  };
}

/**
 * Builds the starting state exactly like the legacy `newStateForLevel`:
 * a full random board, reshuffled only while it has no valid move.
 */
export function createState(level: LevelRules): { state: BlockPopState; rng: RngState } {
  const rng = createSeededRandom(level.seed);
  const board = createBoard(level.colors, rng);
  for (let attempt = 0; attempt < 20 && !hasValidMove(board); attempt += 1) {
    shuffleBoard(board, level.colors, rng);
  }
  return {
    state: {
      board,
      score: 0,
      moves: Math.max(0, Math.floor(level.moves)),
      collected: emptyCollected(),
    },
    rng,
  };
}

/* ---------------------------------- groups ---------------------------------- */

/** Connected same-color group starting at `startIndex` (power cells excluded). */
export function floodGroup(board: Board, startIndex: number): number[] {
  const start = board[startIndex];
  if (!start || start.power) return [];
  const target = start.color;
  const seen = new Set<number>([startIndex]);
  const stack: number[] = [startIndex];
  const group: number[] = [];
  while (stack.length > 0) {
    const index = stack.pop();
    if (index === undefined) continue;
    group.push(index);
    const row = rowOf(index);
    const col = colOf(index);
    const neighbours = [
      row > 0 ? index - COLS : -1,
      row < ROWS - 1 ? index + COLS : -1,
      col > 0 ? index - 1 : -1,
      col < COLS - 1 ? index + 1 : -1,
    ];
    for (const next of neighbours) {
      if (next < 0 || seen.has(next)) continue;
      const cell = board[next];
      if (!cell || cell.power || cell.color !== target) continue;
      seen.add(next);
      stack.push(next);
    }
  }
  return group;
}

export function hasValidMove(board: Board): boolean {
  const seen = new Set<number>();
  for (let index = 0; index < board.length; index += 1) {
    const cell = board[index];
    if (!cell) continue;
    if (cell.power) return true;
    if (seen.has(index)) continue;
    const group = floodGroup(board, index);
    for (const member of group) seen.add(member);
    if (group.length >= 2) return true;
  }
  return false;
}

/** Biggest poppable group, else the first power-up (legacy hint rule). */
export function findHintGroup(board: Board): number[] {
  let best: number[] = [];
  const seen = new Set<number>();
  for (let index = 0; index < board.length; index += 1) {
    const cell = board[index];
    if (!cell || cell.power || seen.has(index)) continue;
    const group = floodGroup(board, index);
    for (const member of group) seen.add(member);
    if (group.length >= 2 && group.length > best.length) best = group;
  }
  if (best.length > 0) return best;
  for (let index = 0; index < board.length; index += 1) {
    if (board[index]?.power) return [index];
  }
  return [];
}

/** Fisher-Yates over the live cells, then a forced adjacent pair (legacy). */
export function shuffleBoard(board: Board, colorCount: number, rng: RngState): void {
  const cells = board.filter((cell): cell is Cell => cell !== null);
  for (let i = cells.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRandom(rng) * (i + 1));
    const a = cells[i];
    const b = cells[j];
    if (a === undefined || b === undefined) continue;
    cells[i] = b;
    cells[j] = a;
  }
  let cursor = 0;
  for (let index = 0; index < board.length; index += 1) {
    if (!board[index]) continue;
    board[index] = cells[cursor] ?? null;
    cursor += 1;
  }
  for (let attempt = 0; attempt < 30 && !hasValidMove(board); attempt += 1) {
    const first = cells[0];
    const second = cells[1];
    if (first && second) {
      second.color = first.color;
      second.power = null;
    } else {
      board[0] = { color: randomColorId(rng, colorCount), power: null };
      if (board[1]) board[1] = { color: board[0]?.color ?? "red", power: null };
    }
  }
  const top = board[0];
  const neighbour = board[1];
  if (!hasValidMove(board) && top && neighbour) {
    neighbour.color = top.color;
    neighbour.power = null;
  }
  if (!hasValidMove(board)) {
    // Sparse boards (tests, tools) can still be left without a pair; force one.
    const source = board.findIndex((cell) => cell !== null);
    const origin = source >= 0 ? board[source] : null;
    if (origin) {
      const partner = colOf(source) + 1 < COLS && source + 1 < board.length ? source + 1 : source - 1;
      if (partner >= 0 && partner < board.length) board[partner] = { color: origin.color, power: null };
    }
  }
}

/** Gravity per column with fresh random blocks on top; returns spawned indexes. */
export function collapseBoard(board: Board, colorCount: number, rng: RngState): number[] {
  const spawned: number[] = [];
  for (let col = 0; col < COLS; col += 1) {
    const stack: Cell[] = [];
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      const cell = board[row * COLS + col];
      if (cell) stack.push(cell);
    }
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      const index = row * COLS + col;
      const depth = ROWS - 1 - row;
      const existing = stack[depth];
      if (existing) board[index] = existing;
      else {
        board[index] = { color: randomColorId(rng, colorCount), power: null };
        spawned.push(index);
      }
    }
  }
  return spawned;
}

/* ---------------------------------- scoring --------------------------------- */

export function scoreForGroup(size: number): number {
  if (size >= 10) return size * 40;
  if (size >= 8) return size * 30;
  if (size >= 6) return size * 20;
  if (size >= 4) return size * 15;
  return size * 10;
}

export function powerForGroup(size: number): PowerKind | null {
  if (size >= 10) return "rainbow";
  if (size >= 8) return "bomb";
  if (size >= 6) return "rocket";
  return null;
}

/* ----------------------------------- goals ---------------------------------- */

export type BlockPopGoal =
  | { type: "score"; value: number }
  | { type: "collect"; color: ColorId; value: number };

export function goalText(goal: BlockPopGoal): string {
  if (goal.type === "score") return `Score ${goal.value}`;
  return `Collect ${goal.value} ${COLOR_BY_ID[goal.color].name}`;
}

export function goalProgress(goal: BlockPopGoal, state: BlockPopState): number {
  if (goal.type === "score") return Math.min(state.score, goal.value);
  return Math.min(state.collected[goal.color] ?? 0, goal.value);
}

export function goalsMet(goals: readonly BlockPopGoal[], state: BlockPopState): boolean {
  return goals.every((goal) => goalProgress(goal, state) >= goal.value);
}

/** Legacy star rule: score goals are graded at 1x / 1.5x / 2x. */
export function starRating(goals: readonly BlockPopGoal[], state: BlockPopState): number {
  const scoreGoal = goals.find((goal): goal is { type: "score"; value: number } => goal.type === "score");
  const target = scoreGoal?.value ?? 0;
  if (target <= 0) return goalsMet(goals, state) ? 3 : 0;
  if (state.score >= target * 2) return 3;
  if (state.score >= Math.ceil(target * 1.5)) return 2;
  if (state.score >= target) return 1;
  return 0;
}

export type LevelStatus = "playing" | "won" | "lost";

export function levelStatus(goals: readonly BlockPopGoal[], state: BlockPopState): LevelStatus {
  if (goalsMet(goals, state)) return "won";
  if (state.moves <= 0) return "lost";
  return "playing";
}

/* ---------------------------------- actions --------------------------------- */

export interface CandidateMove {
  index: number;
  power: boolean;
  size: number;
}

/** Every distinct poppable group plus every power-up, in board order. */
export function candidateMoves(board: Board): CandidateMove[] {
  const moves: CandidateMove[] = [];
  const seen = new Set<number>();
  for (let index = 0; index < board.length; index += 1) {
    const cell = board[index];
    if (!cell) continue;
    if (cell.power) {
      moves.push({ index, power: true, size: 1 });
      continue;
    }
    if (seen.has(index)) continue;
    const group = floodGroup(board, index);
    for (const member of group) seen.add(member);
    if (group.length >= 2) moves.push({ index, power: false, size: group.length });
  }
  return moves;
}

export type TapKind = "none" | "pop" | "power";

export interface TapOutcome {
  kind: TapKind;
  reason?: "empty" | "single";
  /** Popped or power-cleared cells. */
  cells: number[];
  power?: PowerKind;
  gained: number;
  spawned: number[];
  shuffled: boolean;
}

const NO_TAP: TapOutcome = { kind: "none", cells: [], gained: 0, spawned: [], shuffled: false };

/**
 * Applies a tap to `state` (mutating board / score / moves / collected) and
 * returns what changed so the view can animate it.
 */
export function applyTap(
  state: BlockPopState,
  rng: RngState,
  index: number,
  colorCount: number,
): TapOutcome {
  const cell = state.board[index];
  if (!cell) return { ...NO_TAP, reason: "empty" };

  const cells: number[] = [];
  let gained = 0;
  let power: PowerKind | undefined;
  let kind: TapKind;

  if (cell.power) {
    kind = "power";
    power = cell.power;
    const targets = new Set<number>();
    if (cell.power === "rocket") {
      const row = rowOf(index);
      const col = colOf(index);
      let rowCount = 0;
      let colCount = 0;
      for (let i = 0; i < COLS; i += 1) {
        if (state.board[row * COLS + i]) rowCount += 1;
        if (state.board[i * COLS + col]) colCount += 1;
      }
      const clearRow = rowCount >= colCount;
      for (let i = 0; i < COLS; i += 1) {
        const target = clearRow ? row * COLS + i : i * COLS + col;
        if (state.board[target]) targets.add(target);
      }
    } else if (cell.power === "bomb") {
      const row = rowOf(index);
      const col = colOf(index);
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          const r = row + dr;
          const c = col + dc;
          if (r < 0 || c < 0 || r >= ROWS || c >= COLS) continue;
          const target = r * COLS + c;
          if (state.board[target]) targets.add(target);
        }
      }
    } else {
      const counts = new Map<ColorId, number>();
      for (const boardCell of state.board) {
        if (!boardCell || boardCell.power) continue;
        counts.set(boardCell.color, (counts.get(boardCell.color) ?? 0) + 1);
      }
      let targetColor = cell.color;
      let best = -1;
      for (const [color, count] of counts) {
        if (count > best) {
          best = count;
          targetColor = color;
        }
      }
      for (let target = 0; target < state.board.length; target += 1) {
        const boardCell = state.board[target];
        if (boardCell && !boardCell.power && boardCell.color === targetColor) targets.add(target);
      }
      targets.add(index);
    }

    for (const target of targets) {
      const targetCell = state.board[target];
      if (!targetCell) continue;
      if (!targetCell.power) {
        state.collected[targetCell.color] += 1;
        gained += 10;
      } else {
        gained += 30;
      }
      state.board[target] = null;
      cells.push(target);
    }
    state.score += gained;
  } else {
    kind = "pop";
    const group = floodGroup(state.board, index);
    if (group.length < 2) return { ...NO_TAP, reason: "single" };
    const nextPower = powerForGroup(group.length);
    gained = scoreForGroup(group.length);
    for (const member of group) {
      const memberCell = state.board[member];
      if (memberCell && !memberCell.power) state.collected[memberCell.color] += 1;
      state.board[member] = null;
    }
    if (nextPower) state.board[index] = { color: randomColorId(rng, colorCount), power: nextPower };
    power = nextPower ?? undefined;
    cells.push(...group);
    state.score += gained;
  }

  state.moves = Math.max(0, state.moves - 1);
  const spawned = collapseBoard(state.board, colorCount, rng);
  let shuffled = false;
  if (!hasValidMove(state.board)) {
    shuffleBoard(state.board, colorCount, rng);
    shuffled = true;
  }
  const outcome: TapOutcome = { kind, cells, gained, spawned, shuffled };
  if (power) outcome.power = power;
  return outcome;
}

/* ---------------------------------- solver ---------------------------------- */

function goalHeuristic(goals: readonly BlockPopGoal[], state: BlockPopState): number {
  let worst = 1;
  let sum = 0;
  for (const goal of goals) {
    const fraction = Math.min(1, goalProgress(goal, state) / goal.value);
    worst = Math.min(worst, fraction);
    sum += fraction;
  }
  return worst * 3 + sum;
}

interface BeamNode {
  state: BlockPopState;
  rng: RngState;
  heuristic: number;
  parent: BeamNode | null;
  move: number;
}

function trail(node: BeamNode): number[] {
  const moves: number[] = [];
  for (let current: BeamNode | null = node; current && current.parent; current = current.parent) {
    moves.unshift(current.move);
  }
  return moves;
}

export interface SolveOptions {
  beamWidth?: number;
}

/**
 * Beam search over tap sequences. Returns the first verified winning sequence,
 * or null. Deterministic: candidates and ties keep board order.
 */
export function solveLevel(
  level: LevelRules & { goals: readonly BlockPopGoal[] },
  options: SolveOptions = {},
): number[] | null {
  const width = Math.max(1, options.beamWidth ?? 32);
  const start = createState(level);
  let frontier: BeamNode[] = [
    {
      state: start.state,
      rng: start.rng,
      heuristic: goalHeuristic(level.goals, start.state),
      parent: null,
      move: -1,
    },
  ];
  for (let depth = 0; depth < level.moves; depth += 1) {
    const next: BeamNode[] = [];
    for (const node of frontier) {
      for (const candidate of candidateMoves(node.state.board)) {
        const state = cloneState(node.state);
        const rng = cloneRandom(node.rng);
        applyTap(state, rng, candidate.index, level.colors);
        const child: BeamNode = {
          state,
          rng,
          heuristic: goalHeuristic(level.goals, state),
          parent: node,
          move: candidate.index,
        };
        if (goalsMet(level.goals, state)) return trail(child);
        next.push(child);
      }
    }
    if (next.length === 0) return null;
    next.sort((a, b) => b.heuristic - a.heuristic);
    frontier = next.slice(0, width);
  }
  return null;
}

/* ------------------------------- greedy run --------------------------------- */

export interface GreedyRun {
  state: BlockPopState;
  rng: RngState;
  /** Tapped cell indexes, in order. */
  path: number[];
}

function estimateMove(board: Board, move: CandidateMove): number {
  if (!move.power) return scoreForGroup(move.size);
  const cell = board[move.index];
  if (!cell?.power) return 0;
  const row = rowOf(move.index);
  const col = colOf(move.index);
  if (cell.power === "rocket") {
    let rowCount = 0;
    let colCount = 0;
    for (let i = 0; i < COLS; i += 1) {
      if (board[row * COLS + i]) rowCount += 1;
      if (board[i * COLS + col]) colCount += 1;
    }
    return Math.max(rowCount, colCount) * 10;
  }
  if (cell.power === "bomb") {
    let count = 0;
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || c < 0 || r >= ROWS || c >= COLS) continue;
        if (board[r * COLS + c]) count += 1;
      }
    }
    return count * 10;
  }
  const counts = new Map<ColorId, number>();
  for (const boardCell of board) {
    if (!boardCell || boardCell.power) continue;
    counts.set(boardCell.color, (counts.get(boardCell.color) ?? 0) + 1);
  }
  let max = 0;
  for (const count of counts.values()) if (count > max) max = count;
  return (max + 1) * 10;
}

/**
 * Deterministic one-path run used by the endless generator: always takes the
 * highest immediate value move. Returns the played state and the tapped path.
 */
export function greedyRun(level: LevelRules, maxMoves: number = level.moves): GreedyRun {
  const { state, rng } = createState(level);
  const path: number[] = [];
  for (let move = 0; move < maxMoves; move += 1) {
    const candidates = candidateMoves(state.board);
    let best: CandidateMove | undefined;
    let bestValue = -1;
    for (const candidate of candidates) {
      const value = estimateMove(state.board, candidate);
      if (value > bestValue) {
        bestValue = value;
        best = candidate;
      }
    }
    if (!best) break;
    applyTap(state, rng, best.index, level.colors);
    path.push(best.index);
  }
  return { state, rng, path };
}

/* ---------------------------------- replay ---------------------------------- */

export interface ReplayResult {
  state: BlockPopState;
  /** Every tap in the solution was legal. */
  ok: boolean;
  /** 1-based move on which all goals were met, or null. */
  wonAtMove: number | null;
}

/** Replays a stored solution with the real rules; used by the level validator. */
export function replaySolution(
  level: LevelRules & { goals: readonly BlockPopGoal[] },
  solution: readonly number[],
): ReplayResult {
  const { state, rng } = createState(level);
  let wonAtMove: number | null = null;
  const limit = Math.min(solution.length, Math.max(0, Math.floor(level.moves)));
  for (let move = 0; move < limit; move += 1) {
    const index = solution[move];
    if (index === undefined) return { state, ok: false, wonAtMove };
    const outcome = applyTap(state, rng, index, level.colors);
    if (outcome.kind === "none") return { state, ok: false, wonAtMove };
    if (goalsMet(level.goals, state)) {
      wonAtMove = move + 1;
      break;
    }
    if (state.moves <= 0) break;
  }
  return { state, ok: true, wonAtMove };
}
