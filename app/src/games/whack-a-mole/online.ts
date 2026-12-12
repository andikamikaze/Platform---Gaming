/*
 * Online Whack A Mole: one shared 3x3 board, per-seat scores and a round
 * timer. The host owns the seeded wave generator and steps the simulation;
 * guests only send whacks and render host snapshots. Board rules come from
 * logic.ts, so a whack resolves exactly like the offline game.
 */
import {
  RealtimeSession,
  type MeshLike,
  type SeatInput,
} from "../../core/rooms/realtime-session";
import type { SeatIndex } from "../../shared/player";
import {
  DECOY_POINTS,
  HIT_POINTS,
  HOLES,
  MAX_WAVE_LEVEL,
  clamp,
  createWaveState,
  eventRiseK,
  generateWave,
  mulberry32,
  tickWave,
  whackEvent,
  type CritterKind,
  type WaveState,
  type WhackLevelRules,
} from "./logic";
import type { WhackAMoleSession } from "./session";

/** Room size supported by the arcade board. */
export const ONLINE_MAX_PLAYERS = 4;
/** Default round length in ms. */
export const ONLINE_ROUND_MS = 60_000;
/** Shared miss budget for one wave; the round timer is the real limit. */
export const ONLINE_MISS_LIMIT = 24;

const DEFAULT_SEED = 0x5eed1234;

/** One whack attempt on a hole. */
export interface WhackInput {
  /** Hole index 0-8 in reading order. */
  hole: number;
}

/** Visible critter in one hole, derived from the shared wave clock. */
export interface MoleCell {
  hole: number;
  kind: CritterKind;
  /** 0 hidden .. 1 fully out of the hole. */
  rise: number;
  resolved: boolean;
}

/**
 * Host-authoritative online state. Plain JSON data only: the wave board,
 * the per-hole grid view, per-seat scores, the round timer and the result.
 */
export interface WhackOnlineState {
  /** Simulation steps run by the host. */
  tick: number;
  /** Round time consumed in ms. */
  elapsedMs: number;
  /** Round length in ms. */
  roundMs: number;
  over: boolean;
  /** Seat with the top score, or null for a draw / no result yet. */
  winner: number | null;
  /** Score per seat, in seat order. */
  scores: number[];
  /** Number of shared waves played in this round. */
  waveIndex: number;
  /** Current seeded generator seed (advanced by the host only). */
  seed: number;
  /** Shared wave board (events, resolved whacks, clock, misses). */
  board: WaveState;
  /** Nine holes in reading order: the visible critter or null. */
  grid: Array<MoleCell | null>;
}

export interface WhackOnlineOptions {
  seats?: number;
  roundMs?: number;
  seed?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** True for a whack on an existing hole. */
export function isWhackInput(value: unknown): value is WhackInput {
  if (!isRecord(value)) return false;
  const hole = value.hole;
  return typeof hole === "number" && Number.isInteger(hole) && hole >= 0 && hole < HOLES;
}

/** Per-hole view of the shared board at its current clock. */
export function buildGrid(board: WaveState): Array<MoleCell | null> {
  const grid: Array<MoleCell | null> = Array.from({ length: HOLES }, () => null);
  for (const event of board.wave.events) {
    const rise = eventRiseK(event, board.elapsed);
    if (rise <= 0) continue;
    const current = grid[event.hole];
    if (current && current.rise >= rise) continue;
    grid[event.hole] = {
      hole: event.hole,
      kind: event.kind,
      rise,
      resolved: Boolean(board.resolved[event.id]),
    };
  }
  return grid;
}

function refreshGrid(state: WhackOnlineState): void {
  state.grid = buildGrid(state.board);
}

function onlineRules(seed: number, waveIndex: number): WhackLevelRules {
  return {
    diff: clamp(2 + Math.floor(waveIndex / 2), 1, MAX_WAVE_LEVEL),
    missLimit: ONLINE_MISS_LIMIT,
    goalPct: 50,
    seed,
  };
}

/** Advance the seeded generator without ever touching Math.random. */
function nextSeed(seed: number): number {
  return Math.floor(mulberry32(seed)() * 0x1_0000_0000) >>> 0;
}

function startNextWave(state: WhackOnlineState): void {
  state.waveIndex += 1;
  state.seed = nextSeed(state.seed);
  state.board = createWaveState(
    state.waveIndex,
    generateWave(onlineRules(state.seed, state.waveIndex), 0),
    ONLINE_MISS_LIMIT,
  );
  refreshGrid(state);
}

function roundWinner(scores: readonly number[]): number | null {
  let best = -1;
  let winner: number | null = null;
  let tied = false;
  for (let seat = 0; seat < scores.length; seat += 1) {
    const score = scores[seat] ?? 0;
    if (score > best) {
      best = score;
      winner = seat;
      tied = false;
    } else if (score === best) {
      tied = true;
    }
  }
  return tied ? null : winner;
}

/** Fresh online round with the first shared wave already generated. */
export function createOnlineState(options: WhackOnlineOptions = {}): WhackOnlineState {
  const seats = clamp(Math.floor(options.seats ?? ONLINE_MAX_PLAYERS), 1, ONLINE_MAX_PLAYERS);
  const roundMs = Math.max(1, Math.floor(options.roundMs ?? ONLINE_ROUND_MS));
  const seed = (options.seed ?? DEFAULT_SEED) >>> 0;
  const state: WhackOnlineState = {
    tick: 0,
    elapsedMs: 0,
    roundMs,
    over: false,
    winner: null,
    scores: Array.from({ length: seats }, () => 0),
    waveIndex: 0,
    seed,
    board: createWaveState(0, generateWave(onlineRules(seed, 0), 0), ONLINE_MISS_LIMIT),
    grid: [],
  };
  refreshGrid(state);
  return state;
}

/**
 * One fixed step: advance the wave clock, apply valid whacks in arrival
 * order, roll the next wave when the board ends, then check the round timer.
 */
export function stepOnline(
  state: WhackOnlineState,
  inputs: readonly SeatInput<WhackInput>[],
  dtMs: number,
): WhackOnlineState {
  if (state.over) return state;
  const dt = isFiniteNumber(dtMs) ? Math.max(0, dtMs) : 0;
  state.tick += 1;
  state.elapsedMs = Math.min(state.roundMs, state.elapsedMs + dt);

  tickWave(state.board, state.board.elapsed + dt / 1000);

  for (const entry of inputs) {
    if (!Number.isInteger(entry.seat) || entry.seat < 0 || entry.seat >= state.scores.length) continue;
    if (!isWhackInput(entry.input)) continue;
    if (state.board.status !== "playing") break;
    const outcome = whackEvent(state.board, entry.input.hole, state.board.elapsed);
    if (outcome.kind === "mole") {
      state.scores[entry.seat] = (state.scores[entry.seat] ?? 0) + HIT_POINTS;
    } else if (outcome.kind === "decoy") {
      state.scores[entry.seat] = Math.max(0, (state.scores[entry.seat] ?? 0) + DECOY_POINTS);
    }
  }

  if (state.elapsedMs >= state.roundMs) {
    state.over = true;
    state.winner = roundWinner(state.scores);
    refreshGrid(state);
    return state;
  }

  while (state.board.status !== "playing") startNextWave(state);
  refreshGrid(state);
  return state;
}

/** Snapshot payload: a deep copy so the host can keep mutating its state. */
export function serializeOnline(state: WhackOnlineState): unknown {
  return JSON.parse(JSON.stringify(state)) as unknown;
}

export function deserializeOnline(data: unknown): WhackOnlineState {
  if (!isRecord(data)) return createOnlineState();
  const board = data.board;
  const scores = parseScores(data.scores);
  if (!isWaveState(board) || !scores) return createOnlineState();

  const roundMs = positiveNumber(data.roundMs, ONLINE_ROUND_MS);
  const elapsedMs = Math.min(roundMs, Math.max(0, numberOr(data.elapsedMs, 0)));
  const over = data.over === true;
  const rawWinner = over ? data.winner : null;
  const winner =
    typeof rawWinner === "number" &&
    Number.isInteger(rawWinner) &&
    rawWinner >= 0 &&
    rawWinner < scores.length
      ? rawWinner
      : null;

  return {
    tick: Math.max(0, Math.floor(numberOr(data.tick, 0))),
    elapsedMs,
    roundMs,
    over,
    winner,
    scores,
    waveIndex: Math.max(0, Math.floor(numberOr(data.waveIndex, 0))),
    seed: Math.floor(numberOr(data.seed, DEFAULT_SEED)) >>> 0,
    board,
    grid: buildGrid(board),
  };
}

function numberOr(value: unknown, fallback: number): number {
  return isFiniteNumber(value) ? value : fallback;
}

function positiveNumber(value: unknown, fallback: number): number {
  const number = numberOr(value, fallback);
  return number > 0 ? number : fallback;
}

function parseScores(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const scores: number[] = [];
  for (const entry of value) {
    if (!isFiniteNumber(entry)) return null;
    scores.push(Math.max(0, Math.floor(entry)));
  }
  return scores;
}

function isWaveState(value: unknown): value is WaveState {
  if (!isRecord(value)) return false;
  const wave = value.wave;
  if (!isRecord(wave) || !Array.isArray(wave.events)) return false;
  if (!isFiniteNumber(value.elapsed) || !isFiniteNumber(value.missLimit)) return false;
  if (!isRecord(value.resolved)) return false;
  return value.status === "playing" || value.status === "ended";
}

/**
 * Room controller: one RealtimeSession over the WebRTC mesh. The host steps
 * the shared state and broadcasts snapshots; guests send whacks and adopt the
 * latest snapshot into the scene's session.
 */
export class WhackAMoleOnline {
  readonly seat: SeatIndex;
  readonly isHost: boolean;
  readonly code: string;
  state: WhackOnlineState;

  private readonly mesh: MeshLike & { start?: () => Promise<void>; close?: () => void };
  private readonly session: WhackAMoleSession;
  private readonly loop: RealtimeSession<WhackOnlineState, WhackInput>;

  constructor(
    session: WhackAMoleSession,
    mesh: MeshLike & { start?: () => Promise<void>; close?: () => void },
    seat: SeatIndex,
    isHost: boolean,
    code: string,
    seats = ONLINE_MAX_PLAYERS,
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;

    this.loop = new RealtimeSession<WhackOnlineState, WhackInput>({
      transport: mesh,
      isHost,
      seat,
      createState: () => createOnlineState({ seats }),
      step: stepOnline,
      serialize: serializeOnline,
      deserialize: deserializeOnline,
      onState: (state) => {
        this.state = state;
        this.session.applyOnlineState(state);
      },
      stepMs: 16,
      snapshotEveryMs: 100,
    });
    this.state = this.loop.state;
  }

  start(): void {
    this.loop.start();
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
  }

  sendLocalInput(input: WhackInput): void {
    this.loop.sendInput(input);
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}
