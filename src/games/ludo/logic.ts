/*
 * Pure Ludo rules, board geometry, AI and playout helpers, ported from
 * Gaming/ludo.js. No Phaser, no DOM: shared by the scene, the campaign
 * validator and unit tests.
 *
 * Pawn positions: -1 = yard, 0-50 = shared track, 51-55 = home stretch,
 * 56 = home. A seat's track cell is (SEAT_START[seat] + position) % 52.
 */

export const TRACK_LENGTH = 52;
export const HOME_POS = 56;
export const STRETCH_START = 51;

/** Virtual board size in the legacy SVG coordinate space. */
export const BOARD_PX = 600;
export const BOARD_CELLS = 15;
export const CELL = 40;

export type Seat = 0 | 1 | 2 | 3;
/** Four counters per seat, indexed by seat. */
export type SeatScores = [number, number, number, number];
/** One four-pawn row per seat: Red, Blue, Green, Yellow. */
export type PawnRows = [number[], number[], number[], number[]];
export type Phase = "roll" | "choose" | "over";
export type RandomFn = () => number;
export type CellCoord = readonly [number, number];

export interface Point {
  x: number;
  y: number;
}

export const SEAT_LABELS: readonly string[] = ["Red", "Blue", "Green", "Yellow"];

export function isSeat(value: number): value is Seat {
  return Number.isInteger(value) && value >= 0 && value <= 3;
}

/* ------------------------------- geometry --------------------------------- */

/** 52 shared track cells, same order as the legacy TRACK table. */
export const TRACK: readonly CellCoord[] = [
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6],
  [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0],
  [7, 0], [8, 0],
  [8, 1], [8, 2], [8, 3], [8, 4], [8, 5],
  [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6],
  [14, 7], [14, 8],
  [13, 8], [12, 8], [11, 8], [10, 8], [9, 8],
  [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14],
  [7, 14], [6, 14],
  [6, 13], [6, 12], [6, 11], [6, 10], [6, 9],
  [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  [0, 7], [0, 6],
];

/** Star cells where pawns cannot be captured. */
export const SAFE_TRACK: readonly number[] = [0, 8, 13, 21, 26, 34, 39, 47];

export function isSafeTrack(index: number): boolean {
  return SAFE_TRACK.includes(index);
}

/** Track index where each seat's start cell sits. */
export const SEAT_START: readonly number[] = [0, 26, 13, 39];

/** Five home-stretch cells per seat, walked from the entry toward the center. */
export const SEAT_STRETCH: readonly (readonly CellCoord[])[] = [
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
];

/** Decorative (non-playing) yards keep the classic four-colour board look. */
export const DECOR_STRETCH: readonly (readonly CellCoord[])[] = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
];

export const DECOR_START: readonly [number, number] = [13, 39];

/** Yard parking spots in board pixels, one row per seat (Red, Blue, Green, Yellow). */
export const YARD_SLOTS: readonly (readonly Point[])[] = [
  [{ x: 70, y: 70 }, { x: 170, y: 70 }, { x: 70, y: 170 }, { x: 170, y: 170 }],
  [{ x: 430, y: 430 }, { x: 530, y: 430 }, { x: 430, y: 530 }, { x: 530, y: 530 }],
  [{ x: 430, y: 70 }, { x: 530, y: 70 }, { x: 430, y: 170 }, { x: 530, y: 170 }],
  [{ x: 70, y: 430 }, { x: 170, y: 430 }, { x: 70, y: 530 }, { x: 170, y: 530 }],
];

/** Final home spots in board pixels. */
export const HOME_SPOTS: readonly (readonly Point[])[] = [
  [{ x: 259, y: 300 }, { x: 276, y: 287 }, { x: 276, y: 313 }, { x: 292, y: 300 }],
  [{ x: 341, y: 300 }, { x: 324, y: 287 }, { x: 324, y: 313 }, { x: 308, y: 300 }],
  [{ x: 300, y: 259 }, { x: 287, y: 276 }, { x: 313, y: 276 }, { x: 300, y: 292 }],
  [{ x: 300, y: 341 }, { x: 287, y: 324 }, { x: 313, y: 324 }, { x: 300, y: 308 }],
];

export function trackCellIndex(seat: Seat, position: number): number {
  return ((SEAT_START[seat] ?? 0) + position) % TRACK_LENGTH;
}

/** Board-pixel point for one pawn, before stacking offsets. */
export function pawnPoint(seat: Seat, position: number, slot: number): Point {
  const index = Math.max(0, Math.min(3, slot));
  if (position === -1) return YARD_SLOTS[seat]?.[index] ?? { x: 0, y: 0 };
  if (position >= HOME_POS) return HOME_SPOTS[seat]?.[index] ?? { x: 0, y: 0 };
  if (position <= 50) {
    const coord = TRACK[trackCellIndex(seat, position)] ?? [0, 0];
    return { x: coord[0] * CELL + CELL / 2, y: coord[1] * CELL + CELL / 2 };
  }
  const stretch = SEAT_STRETCH[seat] ?? [];
  const coord = stretch[position - STRETCH_START] ?? [0, 0];
  return { x: coord[0] * CELL + CELL / 2, y: coord[1] * CELL + CELL / 2 };
}

/** Fans out pawns that share a cell, same radii as the legacy SVG renderer. */
export function stackOffsets(count: number): Point[] {
  if (count <= 1) return [{ x: 0, y: 0 }];
  const radius = count === 2 ? 7 : count <= 4 ? 8 : 10;
  const out: Point[] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    out.push({ x: Math.cos(angle) * radius, y: Math.sin(angle) * radius });
  }
  return out;
}

/* ------------------------------ level shapes ------------------------------ */

export interface LudoAiConfig {
  jitter: number;
  captureW: number;
  finishW: number;
  enterW: number;
  releaseW: number;
  safeW: number;
  threatW: number;
}

export type LudoObjective =
  | { type: "win" }
  | { type: "home"; count: number }
  | { type: "capture"; count: number };

export interface LudoSetup {
  red: number[];
  blue: number[];
  green?: number[];
  yellow?: number[];
}

export interface LudoLevelData {
  name: string;
  setup: LudoSetup;
  ai: LudoAiConfig;
  objective: LudoObjective;
  tip: string;
  endless?: boolean;
}

/* ------------------------------- match state ------------------------------ */

export interface LudoMatchState {
  /** One four-pawn row per seat: Red, Blue, Green, Yellow. */
  pawns: PawnRows;
  turn: Seat;
  phase: Phase;
  dice: number;
  /** Consecutive sixes in the current turn. */
  sixes: number;
  rolls: SeatScores;
  caps: SeatScores;
  movable: number[];
  winner: Seat | null;
  /** Seats taking part in this match: 2 for the campaign, 4 online. */
  activeSeats: number;
  /** Offline cheat: protects Red pawns from capture. */
  shield: boolean;
  /** Set only by a legal win that met the campaign objective. */
  levelCleared: boolean;
  msg: string;
}

export function opponentOf(seat: Seat): Seat {
  return (seat === 0 ? 1 : 0) as Seat;
}

export function allHome(pawns: readonly number[]): boolean {
  return pawns.every((position) => position === HOME_POS);
}

export function homeCount(pawns: readonly number[]): number {
  return pawns.filter((position) => position === HOME_POS).length;
}

export function objectiveMet(
  pawns: readonly number[],
  captures: number,
  objective: LudoObjective,
): boolean {
  if (objective.type === "home") return homeCount(pawns) >= objective.count;
  if (objective.type === "capture") return captures >= objective.count;
  return allHome(pawns);
}

export function objectiveText(objective: LudoObjective): string {
  if (objective.type === "home") {
    return `Get ${objective.count} pawn${objective.count > 1 ? "s" : ""} home`;
  }
  if (objective.type === "capture") {
    return `Capture ${objective.count} pawn${objective.count > 1 ? "s" : ""}`;
  }
  return "Win the match";
}

const EMPTY_PAWNS = [-1, -1, -1, -1];

export function createMatch(
  setup: LudoSetup,
  first: Seat,
  message = "",
  activeSeats = 2,
): LudoMatchState {
  const seats = Math.max(2, Math.min(4, Math.trunc(activeSeats)));
  return {
    pawns: [
      setup.red.slice(),
      setup.blue.slice(),
      (setup.green ?? EMPTY_PAWNS).slice(),
      (setup.yellow ?? EMPTY_PAWNS).slice(),
    ],
    turn: first < seats ? first : 0,
    phase: "roll",
    dice: 6,
    sixes: 0,
    rolls: [0, 0, 0, 0],
    caps: [0, 0, 0, 0],
    movable: [],
    winner: null,
    activeSeats: seats,
    shield: false,
    levelCleared: false,
    msg: message,
  };
}

function cloneMatch(state: LudoMatchState): LudoMatchState {
  return {
    ...state,
    pawns: [
      state.pawns[0].slice(),
      state.pawns[1].slice(),
      state.pawns[2].slice(),
      state.pawns[3].slice(),
    ],
    rolls: [state.rolls[0], state.rolls[1], state.rolls[2], state.rolls[3]],
    caps: [state.caps[0], state.caps[1], state.caps[2], state.caps[3]],
    movable: state.movable.slice(),
  };
}

/** Pawn indexes that may move with this die value. */
export function movablePawns(pawns: readonly number[], dice: number): number[] {
  const out: number[] = [];
  for (let index = 0; index < 4; index += 1) {
    const position = pawns[index] ?? -1;
    if (position === -1 ? dice === 6 : position + dice <= HOME_POS) out.push(index);
  }
  return out;
}

function passTurn(state: LudoMatchState): void {
  state.sixes = 0;
  state.turn = ((state.turn + 1) % Math.max(2, state.activeSeats)) as Seat;
  state.phase = "roll";
  state.movable = [];
}

/** Recomputes the movable list after a cheat changed the board. */
export function refreshMovable(state: LudoMatchState): LudoMatchState {
  if (state.phase !== "choose") return state;
  const next = cloneMatch(state);
  const movable = movablePawns(next.pawns[next.turn], next.dice);
  next.movable = movable;
  if (!movable.length) passTurn(next);
  return next;
}

/** Rolls a die. Sixes stay in the caller so the legacy streaks match. */
export function applyRoll(
  state: LudoMatchState,
  seat: Seat,
  value: number,
  objective: LudoObjective,
): LudoMatchState {
  if (state.winner !== null || state.phase !== "roll" || state.turn !== seat) return state;
  if (!Number.isInteger(value) || value < 1 || value > 6) return state;

  const next = cloneMatch(state);
  const name = SEAT_LABELS[seat];
  next.rolls[seat] += 1;
  next.dice = value;
  next.sixes = value === 6 ? next.sixes + 1 : 0;

  if (next.sixes >= 3) {
    next.msg = `${name} rolled a third 6 - turn forfeited.`;
    passTurn(next);
    return next;
  }

  const movable = movablePawns(next.pawns[seat], value);
  if (!movable.length) {
    next.msg = `${name} rolled ${value} - no possible move.`;
    passTurn(next);
    return next;
  }
  if (movable.length === 1) {
    next.msg = `${name} rolled ${value}.`;
    movePawn(next, seat, movable[0] ?? 0, value, objective);
    return next;
  }
  next.phase = "choose";
  next.movable = movable;
  next.msg = `${name} rolled ${value} - pick a pawn.`;
  return next;
}

/** Moves one of the movable pawns chosen during the "choose" phase. */
export function applyPawnMove(
  state: LudoMatchState,
  seat: Seat,
  pawnIndex: number,
  objective: LudoObjective,
): LudoMatchState {
  if (state.winner !== null || state.phase !== "choose" || state.turn !== seat) return state;
  if (!state.movable.includes(pawnIndex)) return state;
  const next = cloneMatch(state);
  next.movable = [];
  movePawn(next, seat, pawnIndex, next.dice, objective);
  return next;
}

function movePawn(
  state: LudoMatchState,
  seat: Seat,
  pawnIndex: number,
  value: number,
  objective: LudoObjective,
): void {
  const position = state.pawns[seat][pawnIndex] ?? -1;
  if (position === -1 && value !== 6) return;
  if (position !== -1 && position + value > HOME_POS) return;

  const name = SEAT_LABELS[seat];
  const nextPosition = position === -1 ? 0 : position + value;
  state.pawns[seat][pawnIndex] = nextPosition;
  state.movable = [];

  let captured = false;
  let extra = "";
  if (nextPosition <= 50) {
    const cell = trackCellIndex(seat, nextPosition);
    if (!isSafeTrack(cell)) {
      for (const rival of [0, 1, 2, 3] as const) {
        if (rival === seat || rival >= state.activeSeats) continue;
        // Campaign shield only protects Red from the AI.
        if (state.shield && rival === 0) continue;
        for (let index = 0; index < 4; index += 1) {
          const rivalPosition = state.pawns[rival][index] ?? -1;
          if (
            rivalPosition >= 0 &&
            rivalPosition <= 50 &&
            trackCellIndex(rival, rivalPosition) === cell
          ) {
            state.pawns[rival][index] = -1;
            captured = true;
            state.caps[seat] += 1;
          }
        }
      }
    }
  }

  if (captured) extra += `${name} captured a pawn. `;
  if (nextPosition === HOME_POS) extra += `${name} pawn reached home. `;
  else if (nextPosition === STRETCH_START) extra += `${name} entered the home stretch. `;

  if (allHome(state.pawns[seat])) {
    state.winner = seat;
    state.phase = "over";
    state.movable = [];
    state.levelCleared =
      seat === 0 && objectiveMet(state.pawns[0], state.caps[0], objective);
    state.msg = `${name} wins!`;
    return;
  }

  // Campaign objectives only clear for the human seat.
  if (seat === 0 && objectiveMet(state.pawns[0], state.caps[0], objective)) {
    state.winner = 0;
    state.phase = "over";
    state.movable = [];
    state.levelCleared = true;
    state.msg = `Level cleared! ${objectiveText(objective)}.`;
    return;
  }

  if (value === 6 || captured) {
    state.phase = "roll";
    state.msg = `${extra}${name} rolls again.`.trim();
  } else {
    state.msg = extra.trim() || `${name} moved.`;
    passTurn(state);
  }
}

/* ----------------------------------- AI ----------------------------------- */

/**
 * Legacy pawn scoring, generalised to either seat. `random` adds the level's
 * jitter; pass a constant for deterministic hints.
 */
export function pickBestPawn(
  state: LudoMatchState,
  seat: Seat,
  movable: readonly number[],
  dice: number,
  ai: LudoAiConfig,
  random: RandomFn = Math.random,
): number {
  const active = state.pawns[seat].filter((position) => position >= 0 && position < HOME_POS).length;
  let best = movable[0] ?? 0;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const pawnIndex of movable) {
    const position = state.pawns[seat][pawnIndex] ?? -1;
    let score: number;
    if (position === -1) {
      score = ai.releaseW + (active <= 1 ? 20 : 0);
    } else {
      const target = position + dice;
      score = 14 + target * 0.45;
      if (target === HOME_POS) score += ai.finishW;
      if (target >= STRETCH_START && position < STRETCH_START) score += ai.enterW;
      if (target <= 50) {
        const cell = trackCellIndex(seat, target);
        const safe = isSafeTrack(cell);
        if (safe) score += ai.safeW;
        for (const rival of [0, 1, 2, 3] as const) {
          if (rival === seat || rival >= state.activeSeats) continue;
          // Campaign shield only protects Red from the AI.
          const shielded = state.shield && rival === 0;
          for (let index = 0; index < 4; index += 1) {
            const rivalPosition = state.pawns[rival][index] ?? -1;
            if (rivalPosition < 0 || rivalPosition > 50) continue;
            const rivalCell = trackCellIndex(rival, rivalPosition);
            if (rivalCell === cell && !safe && !shielded) score += ai.captureW;
            if (!safe) {
              const distance = (cell - rivalCell + TRACK_LENGTH) % TRACK_LENGTH;
              if (distance >= 1 && distance <= 6) score -= ai.threatW;
            }
          }
        }
      }
    }
    score += random() * ai.jitter;
    if (score > bestScore) {
      bestScore = score;
      best = pawnIndex;
    }
  }
  return best;
}

/** Deterministic best pawn for the human hint. */
export function hintPawn(state: LudoMatchState, ai: LudoAiConfig): number | null {
  if (state.winner !== null || state.phase !== "choose" || state.turn !== 0) return null;
  return pickBestPawn(state, 0, state.movable, state.dice, ai, () => 0);
}

/* --------------------------------- helpers -------------------------------- */

export function rollDie(random: RandomFn = Math.random): number {
  const value = 1 + Math.floor(random() * 6);
  return Math.max(1, Math.min(6, value));
}

/** Legacy seeded RNG (mulberry32). Never Math.random in level data. */
export function mulberry32(seed: number): RandomFn {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), 1 | value);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export function clampPawnPos(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return -1;
  if (number <= -1) return -1;
  if (number >= HOME_POS) return HOME_POS;
  return Math.round(number);
}

export function normalizeSetup(raw: unknown): LudoSetup {
  const source = asRecord(raw);
  const norm = (value: unknown): number[] => {
    const list = Array.isArray(value) ? value.slice(0, 4).map(clampPawnPos) : [];
    while (list.length < 4) list.push(-1);
    return list;
  };
  return { red: norm(source.red), blue: norm(source.blue) };
}

export function normalizeAi(raw: unknown): LudoAiConfig {
  const source = asRecord(raw);
  const num = (key: string, fallback: number): number => {
    const value = Number(source[key]);
    return Number.isFinite(value) ? value : fallback;
  };
  return {
    jitter: Math.max(0, num("jitter", 5)),
    captureW: num("captureW", 110),
    finishW: num("finishW", 95),
    enterW: num("enterW", 26),
    releaseW: num("releaseW", 55),
    safeW: num("safeW", 12),
    threatW: num("threatW", 7),
  };
}

export function normalizeObjective(raw: unknown): LudoObjective {
  const source = asRecord(raw);
  const type = source.type === "home" || source.type === "capture" ? source.type : "win";
  if (type === "win") return { type: "win" };
  const count = Math.max(1, Math.min(4, Math.round(Number(source.count) || 1)));
  return { type, count };
}

/* --------------------------------- playout -------------------------------- */

export interface PlayoutResult {
  winner: Seat | null;
  rolls: number;
  humanMoves: number;
}

/**
 * Deterministic greedy-vs-greedy playout used by the campaign validator.
 * Both seats use the level AI weights, so a level proves it can start and
 * reach a winner within the roll budget.
 */
export function playOut(
  level: LudoLevelData,
  seed = 0x1d0d,
  maxRolls = 1500,
): PlayoutResult {
  const random = mulberry32(seed);
  let state = createMatch(level.setup, 0);
  let rolls = 0;
  let humanMoves = 0;

  while (state.winner === null && rolls < maxRolls) {
    const seat = state.turn;
    rolls += 1;
    state = applyRoll(state, seat, rollDie(random), level.objective);
    if (state.phase === "choose") {
      const pick = pickBestPawn(state, seat, state.movable, state.dice, level.ai, random);
      if (seat === 0) humanMoves += 1;
      state = applyPawnMove(state, seat, pick, level.objective);
    }
  }

  return { winner: state.winner, rolls, humanMoves };
}
