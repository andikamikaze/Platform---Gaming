/*
 * Online Arena Battle: host-authoritative realtime duel.
 *
 * The host runs the fixed-step physics with a seeded RNG and broadcasts JSON
 * snapshots; the guest only sends commands and renders the latest snapshot.
 * Two fighters share the arena, one per seat. Transport is the WebRTC mesh;
 * the lobby stays on Firestore.
 */
import {
  RealtimeSession,
  type MeshLike,
  type SeatInput,
} from "../../core/rooms/realtime-session";
import {
  type Command,
  type MatchPhase,
  type MatchState,
  type PlayerState,
  type RandomFn,
  buildArenaLayout,
  createMatch,
  defaultSettings,
  matchWinner,
  stepSim,
} from "./logic";
import type { ArenaSession } from "./session";

/** Arena Battle online is a 1v1 duel: one fighter per seat. */
export const ONLINE_SEATS = 2;
/** Fixed simulation step, matching the realtime session default. */
export const ONLINE_STEP_MS = 16;
/** Snapshot cadence over the mesh. */
export const ONLINE_SNAPSHOT_MS = 100;
export const ONLINE_SEED = 0x0a7e4a;

/* --------------------------------- input --------------------------------- */

/** Per-seat wire input; mapped onto the engine's Command struct. */
export interface ArenaOnlineInput {
  mx: number;
  my: number;
  ax: number | null;
  ay: number | null;
  atk: boolean;
  skl: boolean;
  dash: boolean;
  grab: boolean;
}

export const NO_ONLINE_INPUT: ArenaOnlineInput = {
  mx: 0,
  my: 0,
  ax: null,
  ay: null,
  atk: false,
  skl: false,
  dash: false,
  grab: false,
};

export function isArenaOnlineInput(value: unknown): value is ArenaOnlineInput {
  if (!isRecord(value)) return false;
  return (
    isNumber(value.mx) &&
    isNumber(value.my) &&
    (value.ax === null || isNumber(value.ax)) &&
    (value.ay === null || isNumber(value.ay)) &&
    isBoolean(value.atk) &&
    isBoolean(value.skl) &&
    isBoolean(value.dash) &&
    isBoolean(value.grab)
  );
}

export function toCommand(input: ArenaOnlineInput): Command {
  return {
    mx: input.mx,
    my: input.my,
    ax: input.ax,
    ay: input.ay,
    atk: input.atk,
    skl: input.skl,
    dash: input.dash,
    grab: input.grab,
  };
}

export function fromCommand(command: Command): ArenaOnlineInput {
  return {
    mx: command.mx,
    my: command.my,
    ax: command.ax,
    ay: command.ay,
    atk: command.atk,
    skl: command.skl,
    dash: command.dash,
    grab: command.grab,
  };
}

function sameInput(a: ArenaOnlineInput, b: ArenaOnlineInput): boolean {
  return (
    a.mx === b.mx &&
    a.my === b.my &&
    a.ax === b.ax &&
    a.ay === b.ay &&
    a.atk === b.atk &&
    a.skl === b.skl &&
    a.dash === b.dash &&
    a.grab === b.grab
  );
}

/* --------------------------------- state --------------------------------- */

/**
 * JSON-safe authoritative state: the match plus the host's RNG cursor and
 * match outcome. `match.random` is rebuilt from `seed` on deserialize.
 */
export interface ArenaOnlineState {
  match: MatchState;
  seed: number;
  tick: number;
  over: boolean;
  winner: number | null;
}

/** One mulberry32 step with the cursor kept in the state (no Math.random). */
function nextRandom(seed: number): { seed: number; value: number } {
  const state = (seed + 0x6d2b79f5) | 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return { seed: state, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
}

function cursorRandom(state: ArenaOnlineState): RandomFn {
  return () => {
    const next = nextRandom(state.seed);
    state.seed = next.seed;
    return next.value;
  };
}

/** Fresh 1v1 match on the first arena with a deterministic layout. */
export function createOnlineState(seed = ONLINE_SEED): ArenaOnlineState {
  const settings = defaultSettings();
  settings.humans = ONLINE_SEATS;
  const arena = buildArenaLayout(0, 0, 0.5);
  const match = createMatch({
    settings,
    picks: [0, 1],
    levelDef: null,
    arena,
    random: () => 0.5,
  });
  match.players = match.players.slice(0, ONLINE_SEATS);
  const state: ArenaOnlineState = {
    match: { ...match, random: () => 0.5 },
    seed,
    tick: 0,
    over: false,
    winner: null,
  };
  state.match.random = cursorRandom(state);
  return state;
}

/**
 * One fixed host step: map seat inputs to commands, reuse stepSim, advance the
 * tick and settle the winner once the match reaches `done`. Mutates and
 * returns the host state (guests never call this).
 */
export function stepOnline(
  state: ArenaOnlineState,
  inputs: readonly SeatInput<ArenaOnlineInput>[],
  dtMs: number,
): ArenaOnlineState {
  if (state.over || dtMs <= 0) return state;
  const commands: [Command | null, Command | null] = [null, null];
  for (const entry of inputs) {
    if (!isArenaOnlineInput(entry.input)) continue;
    if (entry.seat === 0) commands[0] = toCommand(entry.input);
    else if (entry.seat === 1) commands[1] = toCommand(entry.input);
  }
  stepSim(state.match, dtMs / 1000, commands);
  state.tick += 1;
  if (state.match.phase === "done") {
    state.over = true;
    state.winner = matchWinner(state.match);
  }
  return state;
}

export function serializeOnlineState(state: ArenaOnlineState): unknown {
  const { random, ...match } = state.match;
  void random;
  const payload = {
    match,
    seed: state.seed,
    tick: state.tick,
    over: state.over,
    winner: state.winner,
  };
  // Detach the snapshot from the live state and guarantee JSON-safe data.
  return JSON.parse(JSON.stringify(payload)) as unknown;
}

/** Malformed snapshots fall back to a fresh deterministic state. */
export function deserializeOnlineState(data: unknown): ArenaOnlineState {
  if (!isOnlineSnapshot(data)) return createOnlineState();
  const state: ArenaOnlineState = {
    match: { ...data.match, random: () => 0.5 },
    seed: data.seed,
    tick: data.tick,
    over: data.over,
    winner: data.winner,
  };
  state.match.random = cursorRandom(state);
  return state;
}

/* ------------------------------- validation ------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function hasNumbers(record: Record<string, unknown>, keys: readonly string[]): boolean {
  return keys.every((key) => isNumber(record[key]));
}

function hasBooleans(record: Record<string, unknown>, keys: readonly string[]): boolean {
  return keys.every((key) => isBoolean(record[key]));
}

function isVec(value: unknown): boolean {
  return isRecord(value) && hasNumbers(value, ["x", "y"]);
}

function isPairOfNumbers(value: unknown): boolean {
  return Array.isArray(value) && value.length === 2 && value.every(isNumber);
}

function isBarrier(value: unknown): boolean {
  return isRecord(value) && hasNumbers(value, ["x", "y", "ang", "w", "h", "hh", "max", "hp"]);
}

const PLAYER_NUMBERS = [
  "slot",
  "team",
  "f",
  "x",
  "y",
  "vx",
  "vy",
  "aim",
  "hp",
  "maxHp",
  "en",
  "cdA",
  "cdS",
  "cdD",
  "dashT",
  "dashX",
  "dashY",
  "rushT",
  "rushX",
  "rushY",
  "stunT",
  "koT",
  "invulnT",
  "flashT",
  "carryT",
  "campT",
  "burstN",
  "burstT",
  "spdMul",
  "dmgMul",
  "bt",
  "btx",
  "bty",
  "bax",
  "bay",
] as const;

const PLAYER_BOOLEANS = [
  "bot",
  "auto",
  "campWarned",
  "bAtk",
  "bSkl",
  "bDash",
  "bGrab",
] as const;

function isPlayerState(value: unknown): value is PlayerState {
  if (!isRecord(value)) return false;
  if (!hasNumbers(value, PLAYER_NUMBERS) || !hasBooleans(value, PLAYER_BOOLEANS)) return false;
  if (!Array.isArray(value.rushHit) || !value.rushHit.every(isNumber)) return false;
  if (!isRecord(value.stats) || !hasNumbers(value.stats, ["g", "k", "d", "a"])) return false;
  if (value.lastHitBy !== null) {
    if (!isRecord(value.lastHitBy) || !hasNumbers(value.lastHitBy, ["i", "t"])) return false;
  }
  return typeof value.bmode === "string";
}

function isBallState(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (!hasNumbers(value, ["x", "y", "vx", "vy", "carrier", "noCatchT", "stuckT"])) return false;
  return Array.isArray(value.trail) && value.trail.every(isVec);
}

function isArenaLayout(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if (!hasNumbers(value, ["index", "patternIndex", "seed", "A", "B", "C", "GH", "GD"])) return false;
  if (typeof value.patternName !== "string") return false;
  if (!Array.isArray(value.poly) || value.poly.length === 0 || !value.poly.every(isVec)) return false;
  if (
    !Array.isArray(value.edges) ||
    !value.edges.every(
      (edge) =>
        isRecord(edge) &&
        isVec(edge.a) &&
        isVec(edge.b) &&
        hasNumbers(edge, ["nx", "ny", "goal"]),
    )
  ) {
    return false;
  }
  if (!Array.isArray(value.bars) || !value.bars.every(isBarrier)) return false;
  if (!Array.isArray(value.spawns) || !value.spawns.every(isVec)) return false;
  const def = value.def;
  return (
    isRecord(def) &&
    typeof def.id === "string" &&
    typeof def.name === "string" &&
    typeof def.edge === "string" &&
    Array.isArray(def.floor) &&
    def.floor.every((entry) => typeof entry === "string")
  );
}

function isSettings(value: unknown): boolean {
  return (
    isRecord(value) &&
    hasNumbers(value, [
      "humans",
      "diff",
      "roundLen",
      "roundsToWin",
      "aiLevel",
      "enemyHpMul",
      "enemySpdMul",
      "enemyDmgMul",
      "barrierHpMul",
    ])
  );
}

function isProjectile(value: unknown): boolean {
  return (
    isRecord(value) &&
    hasNumbers(value, ["x", "y", "vx", "vy", "r", "dmg", "kb", "team", "owner", "life"]) &&
    (value.type === "shot" || value.type === "burst") &&
    typeof value.col === "string"
  );
}

function isTouch(value: unknown): boolean {
  return isRecord(value) && hasNumbers(value, ["i", "t"]);
}

const PHASES: readonly MatchPhase[] = [
  "countdown",
  "play",
  "goal",
  "roundend",
  "matchend",
  "done",
];

function isMatchSnapshot(value: unknown): value is Omit<MatchState, "random"> {
  if (!isRecord(value)) return false;
  return (
    isSettings(value.settings) &&
    Array.isArray(value.picks) &&
    value.picks.every(isNumber) &&
    typeof value.phase === "string" &&
    (PHASES as readonly string[]).includes(value.phase) &&
    hasNumbers(value, [
      "phaseT",
      "lastCount",
      "timer",
      "round",
      "goalTeam",
      "time",
      "sdT",
      "ballMult",
      "baseBallMult",
    ]) &&
    isPairOfNumbers(value.score) &&
    isPairOfNumbers(value.wins) &&
    isBoolean(value.sd) &&
    isBoolean(value.sdBoost) &&
    (value.levelDef === null || isRecord(value.levelDef)) &&
    Array.isArray(value.players) &&
    value.players.length === ONLINE_SEATS &&
    value.players.every(isPlayerState) &&
    isBallState(value.ball) &&
    Array.isArray(value.barriers) &&
    value.barriers.every(isBarrier) &&
    Array.isArray(value.proj) &&
    value.proj.every(isProjectile) &&
    Array.isArray(value.touches) &&
    value.touches.every(isTouch) &&
    isArenaLayout(value.arena) &&
    Array.isArray(value.events) &&
    value.events.every((event) => isRecord(event) && typeof event.type === "string")
  );
}

interface OnlineSnapshot {
  match: Omit<MatchState, "random">;
  seed: number;
  tick: number;
  over: boolean;
  winner: number | null;
}

function isOnlineSnapshot(value: unknown): value is OnlineSnapshot {
  if (!isRecord(value)) return false;
  return (
    isMatchSnapshot(value.match) &&
    isNumber(value.seed) &&
    isNumber(value.tick) &&
    isBoolean(value.over) &&
    (value.winner === null || value.winner === 0 || value.winner === 1)
  );
}

/* -------------------------------- session -------------------------------- */

type OnlineMesh = MeshLike & { start?: () => Promise<void>; close?: () => void };

/**
 * RealtimeSession wiring for one seat: the host steps and broadcasts, the
 * guest sends inputs and adopts snapshots into the play session.
 */
export class ArenaOnline {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: OnlineMesh;
  private readonly session: ArenaSession;
  private readonly loop: RealtimeSession<ArenaOnlineState, ArenaOnlineInput>;
  private readonly lastInputs = new Map<number, ArenaOnlineInput>();
  private lastSent: ArenaOnlineInput | null = null;

  constructor(
    session: ArenaSession,
    mesh: OnlineMesh,
    seat: 0 | 1,
    isHost: boolean,
    code: string,
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;

    this.loop = new RealtimeSession<ArenaOnlineState, ArenaOnlineInput>({
      transport: mesh,
      isHost,
      seat,
      createState: () => createOnlineState(),
      step: (state, inputs, dtMs) => {
        for (const entry of inputs) {
          if (entry.seat !== 0 && entry.seat !== 1) continue;
          if (!isArenaOnlineInput(entry.input)) continue;
          this.lastInputs.set(entry.seat, entry.input);
        }
        const merged: SeatInput<ArenaOnlineInput>[] = [];
        for (const [inputSeat, input] of this.lastInputs) {
          merged.push({ seat: inputSeat, input });
        }
        return stepOnline(state, merged, dtMs);
      },
      serialize: serializeOnlineState,
      deserialize: deserializeOnlineState,
      onState: (state) => this.session.applyOnlineState(state.match),
      stepMs: ONLINE_STEP_MS,
      snapshotEveryMs: ONLINE_SNAPSHOT_MS,
    });
  }

  start(): void {
    this.loop.start();
    this.session.applyOnlineState(this.loop.state.match);
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
  }

  /** Sends only when the command changes; the host keeps the last input. */
  sendLocalInput(input: ArenaOnlineInput): void {
    if (this.lastSent && sameInput(this.lastSent, input)) return;
    this.lastSent = input;
    this.loop.sendInput(input);
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}
