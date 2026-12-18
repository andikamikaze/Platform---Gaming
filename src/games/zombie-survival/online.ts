/*
 * Online Zombie Survival: host-authoritative realtime co-op.
 *
 * The match is continuous (60 Hz movement, attacks, zombie AI), so per-tick
 * input and snapshots ride the WebRTC mesh through RealtimeSession - never the
 * Firestore RoomContext, which stays a lobby. The host owns the seeded run
 * (logic.ts never calls Math.random) and steps one serialisable snapshot per
 * fixed tick; guests only send their survivor's input and render snapshots.
 */
import {
  RealtimeSession,
  type MeshLike,
  type SeatInput,
} from "../../core/rooms/realtime-session";
import {
  CELL,
  NO_INPUT,
  PADS,
  PLAYER_BASE,
  SKILLS,
  type AimMode,
  type RunState,
  type SkillId,
  completeDraft,
  computeStats,
  createRun,
  startLevel,
  stepRun,
  tryDash,
} from "./logic";
import { levelConfig } from "./levels";
import type { ZombieSession } from "./session";

/** Co-op seats: one survivor per player. */
export const ONLINE_SEATS = 2;
export const ONLINE_STEP_MS = 16;
export const ONLINE_SNAPSHOT_MS = 100;
const DEFAULT_SEED = 0x5a4e;

/* ---------------------------------- input --------------------------------- */

/** One seat's intent: steer/aim/attack the survivor, or pick a drafted skill. */
export type ZombieOnlineInput =
  | {
      type: "move";
      mx: number;
      my: number;
      aim: number | null;
      atk: boolean;
      aimMode: AimMode;
      dash: boolean;
      /** Ability slot pressed this tick (0-2), or null. */
      cast?: number | null;
    }
  | { type: "draft"; skill: SkillId };

export function isZombieOnlineInput(value: unknown): value is ZombieOnlineInput {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record.type === "draft") {
    return typeof record.skill === "string" && SKILLS.some((skill) => skill.id === record.skill);
  }
  if (record.type !== "move") return false;
  const aim = record.aim;
  const cast = record.cast;
  return (
    typeof record.mx === "number" &&
    Number.isFinite(record.mx) &&
    typeof record.my === "number" &&
    Number.isFinite(record.my) &&
    (aim === null || (typeof aim === "number" && Number.isFinite(aim))) &&
    typeof record.atk === "boolean" &&
    (record.aimMode === "auto" || record.aimMode === "mouse") &&
    typeof record.dash === "boolean" &&
    (cast === undefined ||
      cast === null ||
      (typeof cast === "number" && Number.isInteger(cast) && cast >= 0 && cast <= 2))
  );
}

/* ---------------------------------- state --------------------------------- */

/** JSON-safe authoritative snapshot: the legacy run plus a step counter. */
export interface ZombieOnlineState {
  tick: number;
  run: RunState;
}

export interface ZombieOnlineStateOptions {
  levelIndex?: number;
  seed?: number;
}

/**
 * Deterministic room seed shared by host and guest from the room code, so a
 * guest's provisional state matches the host's until the first snapshot.
 */
export function seedFromRoom(code: string, levelIndex = 1): number {
  const text = `${code}:${levelIndex}:zombie-survival`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Adds the second survivor to a fresh run, reusing the legacy PlayerState shape. */
function addCoopPlayer(run: RunState): void {
  if (run.players.length >= ONLINE_SEATS) return;
  const first = run.players[0];
  if (!first) return;
  const corner = (first.corner + 1) % PADS.length;
  const pad = PADS[corner] ?? PADS[0]!;
  run.players.push({
    ...first,
    id: 1,
    owner: 1,
    corner,
    color: 1,
    name: "P2",
    x: pad[0] * CELL + CELL / 2,
    y: pad[1] * CELL + CELL / 2,
    hp: PLAYER_BASE.hp,
    maxHp: PLAYER_BASE.hp,
    alive: true,
    weapon: "bat",
    ammo: 0,
    cd: 0,
    swingT: 0,
    dashCd: 0,
    dashT: 0,
    dashDx: 0,
    dashDy: 0,
    inv: 1,
    shield: 0,
    coffee: 0,
    skills: {},
    stats: computeStats({}),
    rage: 0,
    rageT: 0,
    combo: 0,
    comboT: 0,
    momentum: 0,
    chaosT: 0,
    charge: 0,
    soul: 0,
    soulT: 0,
    companionT: 0,
    adapt: 0,
    furyT: 0,
    furyMul: 1,
    cloakT: 0,
    counterT: 0,
    orbitT: 0,
    orbitBonus: 0,
    summons: [],
    abilities: [],
    abilityCd: {},
    input: { ...NO_INPUT },
  });
}

export function createOnlineState(options: ZombieOnlineStateOptions = {}): ZombieOnlineState {
  const levelIndex = Math.max(1, Math.floor(options.levelIndex ?? 1));
  const seed = (options.seed ?? DEFAULT_SEED) >>> 0;
  const run = createRun({ level: levelConfig(levelIndex), levelNum: levelIndex, seed });
  addCoopPlayer(run);
  return { tick: 0, run };
}

/* ------------------------------ serialisation ------------------------------ */

/**
 * RunState is plain JSON data, so a round-trip gives the mesh a detached copy:
 * the host keeps mutating its live state while guests own immutable snapshots.
 */
export function serializeOnlineState(state: ZombieOnlineState): unknown {
  const copy: unknown = JSON.parse(JSON.stringify(state));
  return copy;
}

function isZombieOnlineState(value: unknown): value is ZombieOnlineState {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.tick !== "number" || !Number.isFinite(record.tick)) return false;
  const run = record.run;
  if (typeof run !== "object" || run === null) return false;
  const data = run as Record<string, unknown>;
  if (data.phase !== "fight" && data.phase !== "draft" && data.phase !== "over") return false;
  if (typeof data.rngState !== "number" || !Number.isFinite(data.rngState)) return false;
  if (!Array.isArray(data.players) || data.players.length < 1) return false;
  if (!Array.isArray(data.zombies) || !Array.isArray(data.items) || !Array.isArray(data.shots)) return false;
  if (!Array.isArray(data.open) || data.open.length === 0) return false;
  if (typeof data.levelDef !== "object" || data.levelDef === null) return false;
  if (data.draft !== null && typeof data.draft !== "object") return false;
  if (data.over !== null && typeof data.over !== "object") return false;
  return true;
}

/** Malformed snapshots fall back to a fresh deterministic run. */
export function deserializeOnlineState(data: unknown): ZombieOnlineState {
  if (!isZombieOnlineState(data)) return createOnlineState();
  return data;
}

/* ----------------------------------- step ---------------------------------- */

function playerForSeat(run: RunState, seat: number) {
  return run.players.find((player) => player.owner === seat);
}

/**
 * Advances one fixed online tick. The host owns `state` and mutates it in
 * place (like stepRun); guests never call this. Every random draw comes from
 * the run's seeded RNG inside logic.ts, so two hosts fed the same inputs and
 * seed produce identical snapshots.
 */
export function stepOnline(
  state: ZombieOnlineState,
  inputs: readonly SeatInput<ZombieOnlineInput>[],
  dtMs: number,
): ZombieOnlineState {
  const run = state.run;
  if (run.phase === "over" || !Number.isFinite(dtMs) || dtMs <= 0) return state;

  const bySeat = new Map<number, ZombieOnlineInput>();
  for (const entry of inputs) {
    if (entry.seat !== 0 && entry.seat !== 1) continue;
    if (!isZombieOnlineInput(entry.input)) continue;
    bySeat.set(entry.seat, entry.input);
  }

  const draft = run.draft;
  if (run.phase === "draft" && draft) {
    for (const [seat, input] of bySeat) {
      if (input.type !== "draft") continue;
      const player = playerForSeat(run, seat);
      if (!player || draft.picks[player.owner] !== undefined) continue;
      if (!draft.options.includes(input.skill)) continue;
      draft.picks[player.owner] = input.skill;
    }
    if (run.players.every((player) => draft.picks[player.owner] !== undefined)) completeDraft(run);
  } else if (run.phase === "fight") {
    for (const [seat, input] of bySeat) {
      if (input.type !== "move") continue;
      const player = playerForSeat(run, seat);
      if (!player) continue;
      player.input = {
        mx: input.mx,
        my: input.my,
        aim: input.aim,
        atk: input.atk,
        aimMode: input.aimMode,
        cast: input.cast ?? null,
      };
      if (input.dash) tryDash(run, player);
    }
  }

  stepRun(run, dtMs / 1000, run.players[0]?.input ?? NO_INPUT);

  if (run.pendingLevel !== null) {
    const levelNum = run.pendingLevel;
    startLevel(run, levelConfig(levelNum), levelNum);
  }
  state.tick += 1;
  return state;
}

/* -------------------------------- room loop -------------------------------- */

type OnlineMesh = MeshLike & { start?: () => Promise<void>; close?: () => void };

export interface ZombieOnlineOptions extends ZombieOnlineStateOptions {
  now?: () => number;
}

/**
 * Bridges the play session to one room seat: the host steps and broadcasts,
 * the guest sends input and adopts snapshots. Mirrors the Pong/Snake online
 * controllers while keeping the Firestore room lobby-only.
 */
export class ZombieOnline {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: OnlineMesh;
  private readonly session: ZombieSession;
  private readonly loop: RealtimeSession<ZombieOnlineState, ZombieOnlineInput>;
  private lastSent: ZombieOnlineInput | null = null;

  constructor(
    session: ZombieSession,
    mesh: OnlineMesh,
    seat: 0 | 1,
    isHost: boolean,
    code: string,
    options: ZombieOnlineOptions = {},
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;
    const levelIndex = Math.max(1, Math.floor(options.levelIndex ?? 1));
    const seed = options.seed ?? seedFromRoom(code, levelIndex);

    this.loop = new RealtimeSession<ZombieOnlineState, ZombieOnlineInput>({
      transport: mesh,
      isHost,
      seat,
      createState: () => createOnlineState({ levelIndex, seed }),
      step: (state, inputs, dtMs) => {
        const next = stepOnline(state, inputs, dtMs);
        this.session.applyOnlineState(next, false);
        return next;
      },
      serialize: serializeOnlineState,
      deserialize: deserializeOnlineState,
      onState: (state) => {
        if (!isHost) this.session.applyOnlineState(state);
      },
      stepMs: ONLINE_STEP_MS,
      snapshotEveryMs: ONLINE_SNAPSHOT_MS,
      now: options.now,
    });
  }

  start(): void {
    this.loop.start();
    this.session.applyOnlineState(this.loop.state);
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
  }

  /** Sends movement only when it changes; one-shot draft picks always go. */
  sendLocalInput(input: ZombieOnlineInput): void {
    if (input.type === "move" && sameMove(this.lastSent, input)) return;
    this.lastSent = input;
    this.loop.sendInput(input);
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}

function sameMove(a: ZombieOnlineInput | null, b: ZombieOnlineInput): boolean {
  if (!a || a.type !== "move" || b.type !== "move") return false;
  return (
    a.mx === b.mx &&
    a.my === b.my &&
    a.aim === b.aim &&
    a.atk === b.atk &&
    a.aimMode === b.aimMode &&
    a.dash === b.dash
  );
}
