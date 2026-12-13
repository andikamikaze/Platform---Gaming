/*
 * FreeCell solver - pure TypeScript, no Phaser, no DOM.
 *
 * Staged-deepening search (Heineman's HSD idea): a local depth-first search
 * of `chunk` moves is run from the best frontier state; only states at
 * exactly that depth are kept, ranked by the HSD heuristic. This keeps the
 * search memory-bounded while still finding solutions to Microsoft deals.
 *
 * Used by the level campaign to prove that every deal is solvable. The
 * search is deterministic: no Math.random(), no time-dependent cutoffs.
 */
import type { Card } from "./logic";
import { dealFromNumber } from "./logic";

export interface SolverOptions {
  /** Single local DFS depth (overrides the default chunk sequence when set). */
  chunk?: number;
  /** Local DFS depths tried in order; the first that solves wins. */
  chunks?: readonly number[];
  /** Maximum expanded nodes across every pass before giving up. */
  nodeLimit?: number;
  /** Transposition-table entries before it is cleared. */
  ttLimit?: number;
  /** Open-list entries before new frontier states are dropped. */
  openLimit?: number;
}

export interface SolverResult {
  solved: boolean;
  nodes: number;
}

interface SolverState {
  cols: number[][];
  free: number[];
  found: number[];
}

type SolverMove =
  | { kind: "cc"; from: number; idx: number; to: number }
  | { kind: "cf"; from: number; to: number }
  | { kind: "fc"; from: number; to: number };

const EMPTY = -1;
const COLUMNS = 8;
const CELLS = 4;
const SUITS = 4;

const rankOf = (card: number): number => (card >> 2) + 1;
const suitOf = (card: number): number => card & 3;
const isRed = (suit: number): boolean => suit === 1 || suit === 2;
const encode = (card: Card): number => (card.rank - 1) * 4 + card.suit;

function cloneState(state: SolverState): SolverState {
  return {
    cols: state.cols.map((col) => col.slice()),
    free: state.free.slice(),
    found: state.found.slice(),
  };
}

/** Canonical key: empty columns and free cells are interchangeable. */
function keyOf(state: SolverState): string {
  const cols = state.cols.map((col) => col.join(","));
  cols.sort();
  const free = state.free.filter((card) => card !== EMPTY).sort((a, b) => a - b);
  return `${cols.join("|")}//${free.join(",")}//${state.found.join(",")}`;
}

function oppositeMin(found: readonly number[], suit: number): number {
  if (suit === 0 || suit === 3) return Math.min(found[1] ?? 0, found[2] ?? 0);
  return Math.min(found[0] ?? 0, found[3] ?? 0);
}

/** Plays every card that is provably safe to send home. */
function autoplay(state: SolverState): void {
  for (;;) {
    let any = false;
    for (const col of state.cols) {
      if (!col.length) continue;
      const card = col[col.length - 1];
      if (card === undefined) continue;
      const suit = suitOf(card);
      const rank = rankOf(card);
      if ((state.found[suit] ?? 0) === rank - 1 && (rank <= 2 || oppositeMin(state.found, suit) >= rank - 1)) {
        col.pop();
        state.found[suit] = rank;
        any = true;
      }
    }
    for (let i = 0; i < CELLS; i += 1) {
      const card = state.free[i];
      if (card === undefined || card === EMPTY) continue;
      const suit = suitOf(card);
      const rank = rankOf(card);
      if ((state.found[suit] ?? 0) === rank - 1 && (rank <= 2 || oppositeMin(state.found, suit) >= rank - 1)) {
        state.free[i] = EMPTY;
        state.found[suit] = rank;
        any = true;
      }
    }
    if (!any) break;
  }
}

const foundationTotal = (state: SolverState): number => state.found.reduce((total, rank) => total + rank, 0);

/** HSD heuristic: cards sitting on top of the next card each foundation needs. */
function hsd(state: SolverState): number {
  let sum = 0;
  for (let suit = 0; suit < SUITS; suit += 1) {
    const need = (state.found[suit] ?? 0) + 1;
    if (need > 13) continue;
    const wanted = (need - 1) * 4 + suit;
    for (const col of state.cols) {
      const at = col.indexOf(wanted);
      if (at >= 0) {
        sum += col.length - 1 - at;
        break;
      }
    }
  }
  const hasFree = state.free.some((card) => card === EMPTY);
  const hasEmptyCol = state.cols.some((col) => col.length === 0);
  if (!hasFree && !hasEmptyCol) sum *= 2;
  return sum;
}

function score(state: SolverState): number {
  return foundationTotal(state) * 100 - hsd(state);
}

function solverMoves(state: SolverState): SolverMove[] {
  const result: SolverMove[] = [];
  const freeCells = state.free.filter((card) => card === EMPTY).length;
  const emptyCols = state.cols.filter((col) => col.length === 0).length;
  const capacity = (destEmpty: boolean): number =>
    (1 + freeCells) * Math.pow(2, Math.max(0, emptyCols - (destEmpty ? 1 : 0)));

  for (let i = 0; i < COLUMNS; i += 1) {
    const col = state.cols[i];
    if (!col || !col.length) continue;
    let start = col.length - 1;
    while (start > 0) {
      const below = col[start - 1];
      const card = col[start];
      if (below === undefined || card === undefined) break;
      if (rankOf(card) !== rankOf(below) - 1 || isRed(suitOf(card)) === isRed(suitOf(below))) break;
      start -= 1;
    }
    for (let s = start; s < col.length; s += 1) {
      const head = col[s];
      if (head === undefined) continue;
      const runLength = col.length - s;
      let emptyUsed = false;
      for (let d = 0; d < COLUMNS; d += 1) {
        if (d === i) continue;
        const dest = state.cols[d];
        if (!dest) continue;
        const destEmpty = dest.length === 0;
        if (destEmpty) {
          if (emptyUsed) continue;
          emptyUsed = true;
          if (s === 0) continue;
        } else {
          const top = dest[dest.length - 1];
          if (top === undefined) continue;
          if (rankOf(head) !== rankOf(top) - 1 || isRed(suitOf(head)) === isRed(suitOf(top))) continue;
        }
        if (runLength > capacity(destEmpty)) continue;
        result.push({ kind: "cc", from: i, idx: s, to: d });
      }
    }
  }

  const emptySlot = state.free.indexOf(EMPTY);
  if (emptySlot >= 0) {
    for (let i = 0; i < COLUMNS; i += 1) {
      if ((state.cols[i]?.length ?? 0) > 0) result.push({ kind: "cf", from: i, to: emptySlot });
    }
  }

  for (let f = 0; f < CELLS; f += 1) {
    const card = state.free[f];
    if (card === undefined || card === EMPTY) continue;
    let emptyUsed = false;
    for (let d = 0; d < COLUMNS; d += 1) {
      const dest = state.cols[d];
      if (!dest) continue;
      if (dest.length === 0) {
        if (emptyUsed) continue;
        emptyUsed = true;
        result.push({ kind: "fc", from: f, to: d });
      } else {
        const top = dest[dest.length - 1];
        if (top === undefined) continue;
        if (rankOf(card) === rankOf(top) - 1 && isRed(suitOf(card)) !== isRed(suitOf(top))) {
          result.push({ kind: "fc", from: f, to: d });
        }
      }
    }
  }
  return result;
}

function applySolverMove(state: SolverState, move: SolverMove): void {
  if (move.kind === "cc") {
    const col = state.cols[move.from];
    const dest = state.cols[move.to];
    if (!col || !dest) return;
    const moving = col.splice(move.idx);
    for (const card of moving) dest.push(card);
  } else if (move.kind === "cf") {
    const col = state.cols[move.from];
    if (!col || !col.length) return;
    state.free[move.to] = col.pop() ?? EMPTY;
  } else {
    const card = state.free[move.from];
    const dest = state.cols[move.to];
    if (card === undefined || card === EMPTY || !dest) return;
    state.free[move.from] = EMPTY;
    dest.push(card);
  }
}

interface OpenEntry {
  state: SolverState;
  score: number;
}

class OpenHeap {
  private readonly items: OpenEntry[] = [];

  get size(): number {
    return this.items.length;
  }

  push(entry: OpenEntry): void {
    this.items.push(entry);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      const parentEntry = this.items[parent];
      const entryAt = this.items[index];
      if (!parentEntry || !entryAt || parentEntry.score >= entryAt.score) break;
      this.items[parent] = entryAt;
      this.items[index] = parentEntry;
      index = parent;
    }
  }

  pop(): OpenEntry | undefined {
    const top = this.items[0];
    const last = this.items.pop();
    if (this.items.length && last) {
      this.items[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let best = index;
        const bestEntry = this.items[best];
        const leftEntry = this.items[left];
        const rightEntry = this.items[right];
        if (leftEntry && bestEntry && leftEntry.score > bestEntry.score) best = left;
        const bestNow = this.items[best];
        if (rightEntry && bestNow && rightEntry.score > bestNow.score) best = right;
        if (best === index) break;
        const a = this.items[best];
        const b = this.items[index];
        if (!a || !b) break;
        this.items[best] = b;
        this.items[index] = a;
        index = best;
      }
    }
    return top;
  }
}

/** One staged-deepening pass with a fixed local depth. */
function searchDeal(
  dealNumber: number,
  chunk: number,
  nodeLimit: number,
  ttLimit: number,
  openLimit: number,
): SolverResult {
  const initial: SolverState = {
    cols: dealFromNumber(dealNumber).map((col) => col.map(encode)),
    free: Array.from({ length: CELLS }, () => EMPTY),
    found: Array.from({ length: SUITS }, () => 0),
  };
  autoplay(initial);

  let nodes = 0;
  if (foundationTotal(initial) === 52) return { solved: true, nodes };

  const open = new OpenHeap();
  const openSet = new Set<string>();
  open.push({ state: initial, score: score(initial) });
  openSet.add(keyOf(initial));

  let tt = new Set<string>();
  let frontier: OpenEntry[] = [];
  let frontierSet = new Set<string>();

  const dfs = (state: SolverState, depth: number, isRoot: boolean): boolean => {
    nodes += 1;
    if (nodes > nodeLimit) return false;
    autoplay(state);
    if (foundationTotal(state) === 52) return true;
    const key = keyOf(state);
    if (!isRoot && tt.has(key)) return false;
    tt.add(key);
    if (depth === 0) {
      if (!frontierSet.has(key)) {
        frontierSet.add(key);
        frontier.push({ state: cloneState(state), score: score(state) });
      }
      return false;
    }
    const children: SolverState[] = [];
    for (const move of solverMoves(state)) {
      const next = cloneState(state);
      applySolverMove(next, move);
      children.push(next);
    }
    // Cheap ordering: prefer lines that leave fewer cards in the tableau.
    children.sort((a, b) => {
      const countA = a.cols.reduce((total, col) => total + col.length, 0);
      const countB = b.cols.reduce((total, col) => total + col.length, 0);
      return countA - countB;
    });
    for (const child of children) {
      if (dfs(child, depth - 1, false)) return true;
    }
    return false;
  };

  while (open.size > 0) {
    const entry = open.pop();
    if (!entry) break;
    frontier = [];
    frontierSet = new Set();
    if (dfs(cloneState(entry.state), chunk, true)) return { solved: true, nodes };
    for (const candidate of frontier) {
      const key = keyOf(candidate.state);
      if (openSet.has(key)) continue;
      if (open.size >= openLimit) break;
      openSet.add(key);
      open.push(candidate);
    }
    if (tt.size >= ttLimit) tt = new Set();
    if (nodes > nodeLimit) return { solved: false, nodes };
  }

  return { solved: false, nodes };
}

/**
 * Searches for a winning line for a Microsoft FreeCell deal.
 *
 * Runs deterministic staged-deepening passes with different local depths:
 * easy deals solve in the first pass, hard deals get another strategy
 * without ever approaching the unbounded memory of a best-first search.
 */
export function solveDeal(dealNumber: number, options: SolverOptions = {}): SolverResult {
  const chunks = options.chunks ?? (options.chunk === undefined ? [6, 10, 5, 12] : [options.chunk]);
  const nodeLimit = options.nodeLimit ?? 4_000_000;
  const ttLimit = options.ttLimit ?? 200_000;
  const openLimit = options.openLimit ?? 60_000;
  const perPass = Math.max(10_000, Math.floor(nodeLimit / Math.max(1, chunks.length)));

  let nodes = 0;
  for (const chunk of chunks) {
    const result = searchDeal(dealNumber, chunk, perPass, ttLimit, openLimit);
    nodes += result.nodes;
    if (result.solved) return { solved: true, nodes };
  }
  return { solved: false, nodes };
}
