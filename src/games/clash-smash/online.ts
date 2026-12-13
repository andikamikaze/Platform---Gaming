/*
 * Clash Smash online: host-authoritative realtime co-op run over the WebRTC
 * mesh (the lobby stays on Firestore).
 *
 * The arena is a continuous simulation (dash windows, chasing enemies, timers,
 * boss phases), so this uses the realtime model, not the turn model: the host
 * runs a fixed 16 ms step, applies every dash intent and broadcasts snapshots;
 * guests only send intents and render the latest snapshot.
 *
 * The state below is plain JSON so a snapshot fully describes the run and a
 * late guest catches up from the next one. The seeded RNG cursor is part of the
 * state, so only the host ever advances randomness.
 */
import { RealtimeSession, type MeshLike, type SeatInput } from "../../core/rooms/realtime-session";
import {
  type ClashLevel,
  type EnemyState,
  type Floater,
  type HeroState,
  type ObstacleState,
  type Particle,
  type RandomFn,
  type RunState,
  beginDash,
  clamp,
  createRun,
  isEnemyType,
  makeRng,
  stepRun,
} from "./logic";
import { levelConfig } from "./levels";
import type { ClashSession } from "./session";

/** Fixed simulation step, matching the shared realtime loop. */
export const ONLINE_STEP_MS = 16;
/** Snapshot cadence, matching the shared realtime loop. */
export const ONLINE_SNAPSHOT_MS = 100;

/** RunState without the RNG closure, so it can be published as JSON. */
export type ClashRunSnapshot = Omit<RunState, "random">;

export interface ClashOnlineState {
  /** Cursor of the seeded mulberry32 stream (host-only field to advance). */
  rng: number;
  tick: number;
  levelNum: number;
  over: boolean;
  run: ClashRunSnapshot;
}

export interface ClashOnlineInput {
  dx: number;
  dy: number;
  power: number;
}

/** Per-tick mesh input: a dash intent, or a host-authoritative restart. */
export type ClashOnlineMessage =
  | { type: "dash"; dx: number; dy: number; power: number }
  | { type: "restart" };

export interface ClashSeatInput {
  seat: number;
  input: ClashOnlineInput;
}

export interface ClashApplyResult {
  state: ClashOnlineState;
  accepted: boolean;
}

/* --------------------------------- helpers -------------------------------- */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

/**
 * One step of the same mulberry32 stream logic.ts makeRng uses, but with the
 * internal cursor returned so it can live in a serialisable snapshot.
 */
function nextRandom(cursor: number): { cursor: number; value: number } {
  const t = (cursor + 0x6d2b79f5) >>> 0;
  let x = Math.imul(t ^ (t >>> 15), t | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return { cursor: t, value: ((x ^ (x >>> 14)) >>> 0) / 4294967296 };
}

export function createRngCursor(seed: number): number {
  return (seed >>> 0) || 1;
}

interface RngCursor {
  random: RandomFn;
  cursor(): number;
}

function rngCursor(cursor: number): RngCursor {
  let current = createRngCursor(cursor);
  return {
    random: () => {
      const next = nextRandom(current);
      current = next.cursor;
      return next.value;
    },
    cursor: () => current,
  };
}

function withoutRandom(run: RunState): ClashRunSnapshot {
  const { random, ...snapshot } = run;
  void random;
  return snapshot;
}

function withRandom(snapshot: ClashRunSnapshot, random: RandomFn): RunState {
  return { ...snapshot, random };
}

function cloneRun(run: ClashRunSnapshot): ClashRunSnapshot {
  return structuredClone(run);
}

function normalizeInput(input: ClashOnlineInput): ClashOnlineInput {
  return { dx: input.dx, dy: input.dy, power: clamp(input.power, 0, 1) };
}

export function isOnlineInput(value: unknown): value is ClashOnlineInput {
  if (!isRecord(value)) return false;
  if (!isFiniteNumber(value.dx) || !isFiniteNumber(value.dy) || !isFiniteNumber(value.power)) return false;
  const length = Math.hypot(value.dx, value.dy);
  return Number.isFinite(length) && length > 0;
}

/* ---------------------------------- state --------------------------------- */

/** Host-only factory: the seed is chosen on the host, never with Math.random. */
export function createClashOnlineState(levelNum: number, seed: number): ClashOnlineState {
  const level = levelConfig(levelNum);
  const rng = rngCursor(createRngCursor(seed));
  const run = createRun(level, { random: rng.random });
  return {
    rng: rng.cursor(),
    tick: 0,
    levelNum: level.id,
    over: run.phase !== "play",
    run: withoutRandom(run),
  };
}

/**
 * Applies one seat intent to the authoritative state. Dash rules (cooldown,
 * phase, in-flight dash) come from logic.ts beginDash, so this never invents
 * its own rules.
 */
export function applyClashInput(
  state: ClashOnlineState,
  seat: number,
  input: ClashOnlineInput,
): ClashApplyResult {
  if (seat !== 0 && seat !== 1) return { state, accepted: false };
  if (state.over || state.run.phase !== "play") return { state, accepted: false };
  if (!isOnlineInput(input)) return { state, accepted: false };
  const normalized = normalizeInput(input);
  const rng = rngCursor(state.rng);
  const run = withRandom(cloneRun(state.run), rng.random);
  if (!beginDash(run, normalized.dx, normalized.dy, normalized.power)) {
    return { state, accepted: false };
  }
  return {
    state: { ...state, rng: rng.cursor(), run: withoutRandom(run) },
    accepted: true,
  };
}

/** One fixed host step: apply queued intents, then advance the arena. */
export function stepClashOnline(
  state: ClashOnlineState,
  inputs: readonly ClashSeatInput[],
  dtMs: number,
): ClashOnlineState {
  if (state.over || !(dtMs > 0)) return state;
  const dt = Math.min(50, dtMs) / 1000;
  const rng = rngCursor(state.rng);
  const run = withRandom(cloneRun(state.run), rng.random);
  for (const entry of inputs) {
    if (entry.seat !== 0 && entry.seat !== 1) continue;
    if (!isOnlineInput(entry.input)) continue;
    const normalized = normalizeInput(entry.input);
    beginDash(run, normalized.dx, normalized.dy, normalized.power);
  }
  stepRun(run, dt);
  return {
    ...state,
    rng: rng.cursor(),
    tick: state.tick + 1,
    over: run.phase !== "play",
    run: withoutRandom(run),
  };
}

/* ------------------------------- validation ------------------------------ */

function isTrailPoint(value: unknown): boolean {
  return isRecord(value) && isFiniteNumber(value.x) && isFiniteNumber(value.y) && isFiniteNumber(value.life);
}

function isHero(value: unknown): value is HeroState {
  return (
    isRecord(value) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.r) &&
    isFiniteNumber(value.hp) &&
    isFiniteNumber(value.maxHp) &&
    isFiniteNumber(value.dmg) &&
    isFiniteNumber(value.vx) &&
    isFiniteNumber(value.vy) &&
    isFiniteNumber(value.dashCd) &&
    isFiniteNumber(value.dashTime) &&
    isBoolean(value.dashing) &&
    isFiniteNumber(value.iframe) &&
    isFiniteNumber(value.face) &&
    Array.isArray(value.trail) &&
    value.trail.every(isTrailPoint) &&
    isBoolean(value.inBush) &&
    isFiniteNumber(value.bushBoost)
  );
}

function isEnemy(value: unknown): value is EnemyState {
  return (
    isRecord(value) &&
    isEnemyType(isString(value.type) ? value.type : "") &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.hp) &&
    isFiniteNumber(value.maxHp) &&
    isBoolean(value.dead)
  );
}

function isObstacle(value: unknown): value is ObstacleState {
  return (
    isRecord(value) &&
    (value.type === "bush" || value.type === "wall" || value.type === "block") &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isBoolean(value.dead)
  );
}

function isRunPhase(value: unknown): value is RunState["phase"] {
  return value === "play" || value === "win" || value === "lose";
}

function isParticle(value: unknown): value is Particle {
  return (
    isRecord(value) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.life) &&
    isFiniteNumber(value.max) &&
    isString(value.color)
  );
}

function isFloater(value: unknown): value is Floater {
  return (
    isRecord(value) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isString(value.text) &&
    isString(value.color) &&
    isFiniteNumber(value.life) &&
    isFiniteNumber(value.vy)
  );
}

function isGate(value: unknown): boolean {
  return (
    isRecord(value) &&
    isFiniteNumber(value.x) &&
    isFiniteNumber(value.y) &&
    isFiniteNumber(value.w) &&
    isFiniteNumber(value.h)
  );
}

function isLevel(value: unknown): value is ClashLevel {
  return (
    isRecord(value) &&
    Number.isInteger(value.id) &&
    isString(value.name) &&
    isFiniteNumber(value.timeTarget) &&
    isBoolean(value.gate) &&
    Array.isArray(value.waves) &&
    Array.isArray(value.obstacles)
  );
}

function isRunSnapshot(value: unknown): value is ClashRunSnapshot {
  return (
    isRecord(value) &&
    isFiniteNumber(value.levelNum) &&
    isLevel(value.level) &&
    value.level.id === value.levelNum &&
    isRunPhase(value.phase) &&
    isFiniteNumber(value.time) &&
    isFiniteNumber(value.score) &&
    isFiniteNumber(value.coinsRun) &&
    isFiniteNumber(value.combo) &&
    isFiniteNumber(value.comboTimer) &&
    isFiniteNumber(value.comboHits) &&
    isFiniteNumber(value.waveIndex) &&
    Array.isArray(value.enemies) &&
    value.enemies.every(isEnemy) &&
    Array.isArray(value.obstacles) &&
    value.obstacles.every(isObstacle) &&
    Array.isArray(value.particles) &&
    value.particles.every(isParticle) &&
    Array.isArray(value.floaters) &&
    value.floaters.every(isFloater) &&
    isBoolean(value.gateOpen) &&
    isGate(value.gate) &&
    isBoolean(value.cheated) &&
    isBoolean(value.god) &&
    isHero(value.hero) &&
    isFiniteNumber(value.starsEarned) &&
    isString(value.overReason)
  );
}

export function isClashOnlineState(value: unknown): value is ClashOnlineState {
  return (
    isRecord(value) &&
    isFiniteNumber(value.rng) &&
    isFiniteNumber(value.tick) &&
    isFiniteNumber(value.levelNum) &&
    isBoolean(value.over) &&
    isRunSnapshot(value.run) &&
    value.run.levelNum === value.levelNum
  );
}

/* ------------------------------ serialisation ---------------------------- */

export function serializeClashOnline(state: ClashOnlineState): string {
  return JSON.stringify(state);
}

export function deserializeClashOnline(data: unknown): ClashOnlineState {
  const parsed: unknown = typeof data === "string" ? JSON.parse(data) : data;
  if (!isClashOnlineState(parsed)) throw new Error("Invalid Clash Smash online snapshot.");
  return parsed;
}

/* -------------------------------- controller ----------------------------- */

export interface ClashOnlineOptions {
  /** Level to start on; defaults to the host's current campaign level. */
  levelNum?: number;
  /** Fixed seed for tests; production derives it from the room code. */
  seed?: number;
}

function seedFromCode(code: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < code.length; index += 1) {
    hash ^= code.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) || 1;
}

/**
 * Bridges the play session to the WebRTC mesh through RealtimeSession. The
 * host steps the authoritative arena and broadcasts snapshots; guests send
 * dash/restart intents and adopt snapshots.
 */
export class ClashSmashOnline {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: MeshLike & { start?: () => Promise<void>; close?: () => void };
  private readonly session: ClashSession;
  private readonly loop: RealtimeSession<ClashOnlineState, ClashOnlineMessage>;
  private clock = 0;

  constructor(
    session: ClashSession,
    mesh: MeshLike & { start?: () => Promise<void>; close?: () => void },
    seat: 0 | 1,
    isHost: boolean,
    code: string,
    options: ClashOnlineOptions = {},
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;
    const levelNum = options.levelNum ?? session.levelIndex;
    const seed = options.seed ?? seedFromCode(code);

    this.loop = new RealtimeSession<ClashOnlineState, ClashOnlineMessage>({
      transport: mesh,
      isHost,
      seat,
      createState: () => createClashOnlineState(levelNum, seed),
      step: (state, inputs, dtMs) => this.step(state, inputs, dtMs),
      serialize: serializeClashOnline,
      deserialize: deserializeClashOnline,
      onState: (state) => this.adopt(state),
      stepMs: ONLINE_STEP_MS,
      snapshotEveryMs: ONLINE_SNAPSHOT_MS,
      // The scene owns the frame clock; start() and update() share it.
      now: () => this.clock,
    });
  }

  get state(): ClashOnlineState {
    return this.loop.state;
  }

  start(): void {
    this.loop.start();
    this.adopt(this.loop.state);
    if (this.isHost) void this.mesh.start?.();
  }

  /** Call every rendered frame with the frame timestamp in ms. */
  update(now?: number): void {
    if (now !== undefined) this.clock = now;
    this.loop.update();
  }

  /** Local slingshot release: the host applies it, guests send it to the host. */
  sendDash(dx: number, dy: number, power: number): void {
    const input: ClashOnlineInput = { dx, dy, power };
    if (!isOnlineInput(input) || this.loop.state.over) return;
    this.loop.sendInput({ type: "dash", ...normalizeInput(input) });
  }

  /** Restart is host-authoritative so both seats start from the same state. */
  requestRestart(): void {
    this.loop.sendInput({ type: "restart" });
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }

  /** Runs on the host only: validates intents, then steps the shared arena. */
  private step(
    state: ClashOnlineState,
    inputs: readonly SeatInput<ClashOnlineMessage>[],
    dtMs: number,
  ): ClashOnlineState {
    const dashes: ClashSeatInput[] = [];
    let restart = false;
    for (const entry of inputs) {
      if (entry.seat !== 0 && entry.seat !== 1) continue;
      const input: unknown = entry.input;
      if (!isRecord(input)) continue;
      if (input.type === "restart") {
        restart = true;
        continue;
      }
      if (input.type !== "dash" || !isOnlineInput(input)) continue;
      dashes.push({ seat: entry.seat, input: normalizeInput(input) });
    }
    if (restart) {
      const fresh = createClashOnlineState(state.levelNum, state.rng);
      this.adopt(fresh);
      return fresh;
    }
    const next = stepClashOnline(state, dashes, dtMs);
    this.adopt(next);
    return next;
  }

  /** Mirrors the host state into the play session for the scene to render. */
  private adopt(state: ClashOnlineState): void {
    const run = withRandom(cloneRun(state.run), makeRng(state.rng));
    this.session.applyOnlineRun(run, state.run.level);
  }
}
