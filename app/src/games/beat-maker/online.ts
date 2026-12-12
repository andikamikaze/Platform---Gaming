/*
 * Online Beat Maker: one shared 16-step jam. Every seat edits the same grid,
 * changes the tempo or starts/stops the loop; the host applies each intent and
 * publishes the snapshot. Pure rules only: no Phaser, no room transport.
 */
import {
  DEFAULT_BPM,
  MAX_BPM,
  MIN_BPM,
  ROWS,
  STEPS,
  type BeatCell,
  clamp,
  isValidCell,
  sanitizeSeq,
} from "./logic";

export interface BeatOnlineSeat {
  seat: number;
  uid: string;
  name: string;
}

/** Serialisable snapshot shared by every seat in the jam. */
export interface BeatOnlineState {
  /** grid[track][step] is true when that pad is on. */
  grid: boolean[][];
  bpm: number;
  playing: boolean;
  seats: BeatOnlineSeat[];
  /** Bumped by the host on every accepted action. */
  version: number;
}

export type BeatOnlineAction =
  | { type: "toggle"; r: number; s: number }
  | { type: "bpm"; delta: number }
  | { type: "play" }
  | { type: "stop" };

export interface BeatOnlineApplyResult {
  state: BeatOnlineState;
  error?: string;
}

export interface BeatOnlineStateOptions {
  seats?: readonly BeatOnlineSeat[];
  grid?: readonly (readonly boolean[])[];
  bpm?: number;
  playing?: boolean;
}

export function emptyGrid(): boolean[][] {
  return Array.from({ length: ROWS }, () => Array<boolean>(STEPS).fill(false));
}

function normalizeGrid(grid?: readonly (readonly boolean[])[]): boolean[][] {
  return Array.from({ length: ROWS }, (_, r) =>
    Array.from({ length: STEPS }, (_, s) => grid?.[r]?.[s] === true),
  );
}

/** Converts a pattern to the shared grid without mutating it. */
export function seqToGrid(seq: readonly BeatCell[]): boolean[][] {
  const grid = emptyGrid();
  for (const cell of seq) {
    if (!isValidCell(cell.r, cell.s)) continue;
    const row = grid[cell.r];
    if (row) row[cell.s] = true;
  }
  return grid;
}

/** Converts the shared grid back to a clean, sorted pattern. */
export function gridToSeq(grid: readonly (readonly boolean[])[]): BeatCell[] {
  const cells: BeatCell[] = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let s = 0; s < STEPS; s += 1) {
      if (grid[r]?.[s] === true) cells.push({ r, s });
    }
  }
  return sanitizeSeq(cells);
}

export function createBeatOnlineState(options: BeatOnlineStateOptions = {}): BeatOnlineState {
  const rawBpm = options.bpm;
  const bpm =
    typeof rawBpm === "number" && Number.isFinite(rawBpm)
      ? clamp(Math.round(rawBpm), MIN_BPM, MAX_BPM)
      : DEFAULT_BPM;
  return {
    grid: normalizeGrid(options.grid),
    bpm,
    playing: options.playing === true,
    seats: (options.seats ?? [])
      .filter((entry) => Number.isInteger(entry.seat) && entry.seat >= 0)
      .map((entry) => ({ seat: entry.seat, uid: entry.uid, name: entry.name }))
      .sort((a, b) => a.seat - b.seat),
    version: 0,
  };
}

/**
 * Applies one seat intent. Invalid seats, out-of-range pads and impossible
 * tempo changes return the original state with an error and never mutate it.
 */
export function applyBeatOnline(
  state: BeatOnlineState,
  seat: number,
  action: BeatOnlineAction,
): BeatOnlineApplyResult {
  if (!Number.isInteger(seat) || !state.seats.some((entry) => entry.seat === seat)) {
    return { state, error: "Seat is not part of this jam." };
  }

  switch (action.type) {
    case "toggle": {
      if (!isValidCell(action.r, action.s)) {
        return { state, error: "Pad is outside the 8x16 grid." };
      }
      const grid = state.grid.map((row) => row.slice());
      const row = grid[action.r];
      if (!row) return { state, error: "Pad is outside the 8x16 grid." };
      row[action.s] = row[action.s] !== true;
      return { state: { ...state, grid, version: state.version + 1 } };
    }
    case "bpm": {
      if (
        !Number.isInteger(action.delta) ||
        action.delta === 0 ||
        Math.abs(action.delta) > MAX_BPM - MIN_BPM
      ) {
        return { state, error: "Tempo change is out of range." };
      }
      const bpm = clamp(state.bpm + action.delta, MIN_BPM, MAX_BPM);
      if (bpm === state.bpm) {
        return { state, error: `Tempo is already at ${state.bpm} BPM.` };
      }
      return { state: { ...state, bpm, version: state.version + 1 } };
    }
    case "play": {
      if (state.playing) return { state };
      return { state: { ...state, playing: true, version: state.version + 1 } };
    }
    case "stop": {
      if (!state.playing) return { state };
      return { state: { ...state, playing: false, version: state.version + 1 } };
    }
  }

  return { state, error: "Unknown action." };
}
