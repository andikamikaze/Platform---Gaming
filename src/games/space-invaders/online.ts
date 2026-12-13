/*
 * Online Space Invaders: fixed-step, host-authoritative room play.
 *
 * The host owns the seeded RNG, steps one serialisable InvaderOnlineState per
 * tick and broadcasts snapshots. Guests only send move/fire input and render
 * the host's snapshots. The match rules stay in logic.ts (stepMatch); this file
 * adds the online wrapper: seat input validation, destructible shields, the
 * tick/over/winner bookkeeping, snapshot (de)serialisation and the mesh loop.
 */
import { RealtimeSession, type MeshLike, type SeatInput } from "../../core/rooms/realtime-session";
import {
  type InputState,
  type InvaderMatch,
  NO_INPUT,
  SHIP_Y,
  buildInvaderLevel,
  clamp,
  createMatch,
  seedForLevel,
  stepMatch,
} from "./logic";
import { levelConfig } from "./levels";
import type { InvaderSession } from "./session";

/* --------------------------------- shields -------------------------------- */

export const SHIELD_W = 64;
export const SHIELD_H = 20;
export const SHIELD_HP = 10;

const SHIELD_Y = SHIP_Y - 96;
const SHIELD_XS: readonly number[] = [112, 224, 336, 448];

export interface InvaderShield {
  /** Centre x in arena coordinates. */
  x: number;
  /** Top y in arena coordinates. */
  y: number;
  hp: number;
}

export function createShields(): InvaderShield[] {
  return SHIELD_XS.map((x) => ({ x, y: SHIELD_Y, hp: SHIELD_HP }));
}

/* ---------------------------------- input --------------------------------- */

export type OnlineSeat = 0 | 1;
export type InvaderMove = -1 | 0 | 1;

/** One player's per-tick intent: steer the ship and/or fire. */
export interface InvaderInput {
  move: InvaderMove;
  fire: boolean;
}

export const NO_INVADER_INPUT: InvaderInput = { move: 0, fire: false };

export function isSeat(value: unknown): value is OnlineSeat {
  return value === 0 || value === 1;
}

export function isInvaderInput(value: unknown): value is InvaderInput {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  const move = record.move;
  return (move === -1 || move === 0 || move === 1) && typeof record.fire === "boolean";
}

/** Scene input (keyboard/pointer/pad) to the wire format. */
export function toInvaderInput(input: InputState): InvaderInput {
  const move: InvaderMove = input.left ? -1 : input.right ? 1 : 0;
  return { move, fire: input.fire };
}

/** Wire format to the legacy match input. */
function toLogicInput(input: InvaderInput): InputState {
  return { left: input.move < 0, right: input.move > 0, fire: input.fire, tx: null };
}

/* ---------------------------------- state --------------------------------- */

/**
 * Serialisable online snapshot. `match` carries the ships per seat (slots),
 * the invader formation (lvl.cells), bullets, bombs, score/lives and the RNG;
 * shields, tick and the terminal result are layered on top.
 */
export interface InvaderOnlineState {
  tick: number;
  over: boolean;
  winner: number;
  match: InvaderMatch;
  shields: InvaderShield[];
}

export interface OnlineStateOptions {
  levelIndex: number;
  /** Host-only seed; guests never advance the RNG. */
  seed?: number;
}

export function createOnlineState(options: OnlineStateOptions): InvaderOnlineState {
  const levelIndex = Math.max(1, Math.floor(options.levelIndex));
  const match = createMatch({
    mode: "duel",
    levelIndex,
    level: levelConfig(levelIndex),
    seed: options.seed ?? seedForLevel(levelIndex),
  });
  return {
    tick: 0,
    over: match.phase === "over",
    winner: match.phase === "over" ? match.winner : -1,
    match,
    shields: createShields(),
  };
}

/* ----------------------------------- step ---------------------------------- */

/**
 * Advances one fixed online tick. Only the active seat's input drives the
 * match (the duel turn rules in logic.ts); unknown seats and malformed input
 * are ignored. Mutates and returns the same state on the host.
 */
export function stepOnline(
  state: InvaderOnlineState,
  inputs: readonly SeatInput<InvaderInput>[],
  dtMs: number,
): InvaderOnlineState {
  if (state.over) return state;
  if (!Number.isFinite(dtMs) || dtMs <= 0) return state;
  const dt = clamp(dtMs / 1000, 0, 0.05);
  if (dt <= 0) return state;

  const active = state.match.active;
  let chosen: InvaderInput | null = null;
  for (const entry of inputs) {
    if (!isSeat(entry.seat) || !isInvaderInput(entry.input)) continue;
    if (entry.seat === active) chosen = entry.input;
  }

  stepMatch(state.match, dt, chosen ? toLogicInput(chosen) : NO_INPUT);
  if (state.match.cleared) advanceFormation(state);
  damageShields(state);

  state.tick += 1;
  state.over = state.match.phase === "over";
  state.winner = state.over ? state.match.winner : -1;
  return state;
}

/** Rebuilds the fleet after a clear, mirroring the offline session. */
function advanceFormation(state: InvaderOnlineState): void {
  const match = state.match;
  const lvl = buildInvaderLevel(levelConfig(match.level));
  match.lvl = lvl;
  match.aliveN = lvl.count;
  match.ox = 0;
  match.oy = 0;
  match.dir = 1;
  match.bullets.length = 0;
  match.bombs.length = 0;
  match.bombT = 0.9;
  match.cleared = false;
  match.msg = `LEVEL ${match.level}`;
  match.msg2 = `Level ${match.level} \u00b7 ${lvl.name}`;
  match.msgT = Math.max(match.msgT, 1.1);
  state.shields = createShields();
}

function damageShields(state: InvaderOnlineState): void {
  const match = state.match;
  for (let index = match.bullets.length - 1; index >= 0; index -= 1) {
    const bullet = match.bullets[index];
    if (!bullet || !hitShield(state.shields, bullet.x, bullet.y)) continue;
    match.bullets.splice(index, 1);
  }
  for (let index = match.bombs.length - 1; index >= 0; index -= 1) {
    const bomb = match.bombs[index];
    if (!bomb || !hitShield(state.shields, bomb.x, bomb.y)) continue;
    match.bombs.splice(index, 1);
  }
  state.shields = state.shields.filter((shield) => shield.hp > 0);
}

function hitShield(shields: InvaderShield[], x: number, y: number): boolean {
  for (const shield of shields) {
    if (Math.abs(x - shield.x) <= SHIELD_W / 2 && y >= shield.y && y <= shield.y + SHIELD_H) {
      shield.hp -= 1;
      return true;
    }
  }
  return false;
}

/* ------------------------------ serialisation ------------------------------ */

export function serializeOnlineState(state: InvaderOnlineState): unknown {
  return cloneOnlineState(state);
}

export function deserializeOnlineState(data: unknown): InvaderOnlineState {
  if (!isInvaderOnlineState(data)) throw new Error("Malformed Space Invaders online snapshot.");
  return cloneOnlineState(data);
}

function cloneOnlineState(state: InvaderOnlineState): InvaderOnlineState {
  const match = state.match;
  return {
    tick: state.tick,
    over: state.over,
    winner: state.winner,
    shields: state.shields.map((shield) => ({ ...shield })),
    match: {
      ...match,
      lvl: { ...match.lvl, cells: match.lvl.cells.slice(), mods: match.lvl.mods.slice() },
      slots: [{ ...match.slots[0] }, { ...match.slots[1] }],
      bullets: match.bullets.map((bullet) => ({ ...bullet })),
      bombs: match.bombs.map((bomb) => ({ ...bomb })),
      cheats: { ...match.cheats },
      rng: { ...match.rng },
      botInput: { ...match.botInput },
    },
  };
}

export function isInvaderOnlineState(value: unknown): value is InvaderOnlineState {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.tick !== "number" || !Number.isFinite(record.tick)) return false;
  if (typeof record.over !== "boolean") return false;
  if (typeof record.winner !== "number" || !Number.isFinite(record.winner)) return false;
  const shields = record.shields;
  if (!Array.isArray(shields) || !shields.every(isShield)) return false;
  return isInvaderMatch(record.match);
}

function isShield(value: unknown): value is InvaderShield {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.x === "number" &&
    Number.isFinite(record.x) &&
    typeof record.y === "number" &&
    Number.isFinite(record.y) &&
    typeof record.hp === "number" &&
    Number.isFinite(record.hp)
  );
}

function isInvaderMatch(value: unknown): value is InvaderMatch {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.phase !== "string" || typeof record.mode !== "string") return false;
  if (!Array.isArray(record.slots) || record.slots.length < 2) return false;
  if (!Array.isArray(record.bullets) || !Array.isArray(record.bombs)) return false;
  if (typeof record.aliveN !== "number" || typeof record.ox !== "number" || typeof record.oy !== "number") {
    return false;
  }
  const lvl = record.lvl;
  if (typeof lvl !== "object" || lvl === null) return false;
  const level = lvl as Record<string, unknown>;
  return (
    Array.isArray(level.cells) &&
    typeof level.rows === "number" &&
    typeof level.cols === "number" &&
    typeof level.count === "number"
  );
}

/* --------------------------------- room loop -------------------------------- */

type OnlineMesh = MeshLike & { start?: () => Promise<void>; close?: () => void };

export interface InvaderOnlineOptions {
  levelIndex: number;
  seed?: number;
}

/** Deterministic room seed shared by host and guest from the room code. */
export function seedFromRoom(code: string, levelIndex: number): number {
  const text = `${code}:${levelIndex}`;
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Wires one seat into a room: the host steps and broadcasts, the guest sends
 * input and renders snapshots. Mirrors the Pong online controller.
 */
export class InvaderOnline {
  readonly seat: OnlineSeat;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: OnlineMesh;
  private readonly session: InvaderSession;
  private readonly loop: RealtimeSession<InvaderOnlineState, InvaderInput>;
  private readonly lastInputs = new Map<OnlineSeat, InvaderInput>();
  private lastSent: InvaderInput = NO_INVADER_INPUT;

  constructor(
    session: InvaderSession,
    mesh: OnlineMesh,
    seat: OnlineSeat,
    isHost: boolean,
    code: string,
    options: InvaderOnlineOptions = { levelIndex: 1 },
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;
    const seed = options.seed ?? seedFromRoom(code, options.levelIndex);

    this.loop = new RealtimeSession<InvaderOnlineState, InvaderInput>({
      transport: mesh,
      isHost,
      seat,
      createState: () => {
        const state = createOnlineState({ levelIndex: options.levelIndex, seed });
        this.session.applyOnlineState(state, false);
        return state;
      },
      step: (state, inputs, dtMs) => {
        for (const entry of inputs) {
          if (isSeat(entry.seat) && isInvaderInput(entry.input)) {
            this.lastInputs.set(entry.seat, entry.input);
          }
        }
        const merged: SeatInput<InvaderInput>[] = [];
        for (const [seatIndex, input] of this.lastInputs) merged.push({ seat: seatIndex, input });
        const next = stepOnline(state, merged, dtMs);
        this.session.applyOnlineState(next, false);
        return next;
      },
      serialize: serializeOnlineState,
      deserialize: deserializeOnlineState,
      onState: (state) => {
        if (!isHost) this.session.applyOnlineState(state);
      },
      stepMs: 16,
      snapshotEveryMs: 100,
    });
  }

  start(): void {
    this.loop.start();
    if (this.isHost) void this.mesh.start?.();
  }

  update(): void {
    this.loop.update();
  }

  /** Sends only when the local input changes, to keep the channel light. */
  sendLocalInput(input: InvaderInput): void {
    if (sameInput(input, this.lastSent)) return;
    this.lastSent = input;
    this.loop.sendInput(input);
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}

function sameInput(a: InvaderInput, b: InvaderInput): boolean {
  return a.move === b.move && a.fire === b.fire;
}
