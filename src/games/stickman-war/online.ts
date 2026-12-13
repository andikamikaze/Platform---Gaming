/*
 * Online Stickman War: host-authoritative realtime duel over the WebRTC mesh.
 *
 * The match is continuous - units walk, fight and die every tick, income
 * accrues with time - so it uses RealtimeSession (fixed-step host loop), not
 * the turn-based OnlineTurnRoom. The host steps the battle with a seeded RNG
 * and broadcasts plain-JSON snapshots; the guest renders the latest snapshot
 * and sends recruit intents. The Firestore room only carries the lobby.
 *
 * The whole battle is plain JSON (the RNG cursor lives in the state), so a
 * snapshot fully describes the match and a late guest catches up from the
 * next one. No Math.random is involved.
 */
import {
  RealtimeSession,
  type MeshLike,
  type SeatInput,
} from "../../core/rooms/realtime-session";
import {
  type Army,
  type SimState,
  type StickmanLevel,
  type UnitKey,
  UNIT_KEYS,
  createSim,
  makeLevel,
  spawnUnit,
  startPlay,
  stepSim,
} from "./logic";
import type { StickmanSession } from "./session";

/** Two armies, two bases: a room seats exactly one duel pair. */
export const ONLINE_SEATS = 2;
export const ONLINE_SEED = 0x51c0ffee;

const ONLINE_LEVEL: StickmanLevel = makeLevel(1, "Online Duel", {}, {});

export type StickmanOnlineInput =
  | { type: "start" }
  | { type: "buy"; key: UnitKey };

/** SimState without its RNG closure: everything else is plain JSON. */
export type SimSnapshot = Omit<SimState, "rnd">;

export interface StickmanOnlineState {
  /** mulberry32 cursor: the host advances it, guests only render. */
  rng: number;
  /** Fixed-step counter, for debugging and tests. */
  tick: number;
  /** Plain-JSON snapshot of the battle (rnd excluded). */
  sim: SimSnapshot;
}

/** One mulberry32 step, exactly like logic.rng, with the cursor kept in the state. */
function nextRandom(cursor: { rng: number }): number {
  let a = cursor.rng | 0;
  a = (a + 0x6d2b79f5) | 0;
  cursor.rng = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function withoutRng(sim: SimState): SimSnapshot {
  const snapshot: SimSnapshot = {
    level: sim.level,
    seed: sim.seed,
    L: sim.L,
    bot: sim.bot,
    sides: sim.sides,
    initiative: sim.initiative,
    phase: sim.phase,
    winner: sim.winner,
    speed: sim.speed,
    bases: sim.bases,
    gold: sim.gold,
    incT: sim.incT,
    units: sim.units,
    arrows: sim.arrows,
    fx: sim.fx,
    time: sim.time,
    nextId: sim.nextId,
    kills: sim.kills,
    earned: sim.earned,
    cheats: sim.cheats,
    cheated: sim.cheated,
  };
  return snapshot;
}

function cloneSim(sim: SimSnapshot): SimSnapshot {
  return {
    ...sim,
    // L never mutates during a step, so it can be shared.
    sides: [sim.sides[0], sim.sides[1]],
    bases: [{ ...sim.bases[0] }, { ...sim.bases[1] }],
    gold: [sim.gold[0], sim.gold[1]],
    incT: [sim.incT[0], sim.incT[1]],
    units: sim.units.map((unit) => ({ ...unit })),
    arrows: sim.arrows.map((arrow) => ({ ...arrow })),
    fx: sim.fx.map((effect) => ({ ...effect })),
    kills: [sim.kills[0], sim.kills[1]],
    earned: [sim.earned[0], sim.earned[1]],
    cheats: { ...sim.cheats },
  };
}

function cloneOnlineState(state: StickmanOnlineState): StickmanOnlineState {
  return { rng: state.rng, tick: state.tick, sim: cloneSim(state.sim) };
}

/** Both seats open with one free swordman so neither side starts a unit behind. */
function beginDuel(sim: SimState): void {
  startPlay(sim);
  if (sim.phase !== "play") return;
  spawnUnit(sim, (1 - sim.initiative) as Army, "sword", true);
}

export function createOnlineState(seed = ONLINE_SEED): StickmanOnlineState {
  const sim = createSim({ level: ONLINE_LEVEL, seed, sides: [0, 1], initiative: 0, duel: true });
  return { rng: seed >>> 0, tick: 0, sim: withoutRng(sim) };
}

/**
 * One fixed step. Never mutates the incoming state: the host applies each
 * seat's intent to that seat's army, then advances the shared simulation.
 */
export function stepOnline(
  state: StickmanOnlineState,
  inputs: readonly SeatInput<StickmanOnlineInput>[],
  dtMs: number,
): StickmanOnlineState {
  if (dtMs <= 0 || state.sim.phase === "ended") return state;
  const next = cloneOnlineState(state);
  const cursor = { rng: next.rng };
  const sim: SimState = { ...next.sim, rnd: () => nextRandom(cursor) };

  for (const entry of inputs) {
    if (entry.seat !== 0 && entry.seat !== 1) continue;
    const army: Army = entry.seat === 0 ? 0 : 1;
    const input = entry.input;
    if (!isStickmanOnlineInput(input)) continue;
    if (sim.phase === "ready") beginDuel(sim);
    if (input.type === "buy" && sim.phase === "play") spawnUnit(sim, army, input.key);
  }

  if (sim.phase === "play") stepSim(sim, dtMs / 1000);

  next.rng = cursor.rng;
  next.tick += 1;
  next.sim = withoutRng(sim);
  return next;
}

export function isStickmanOnlineInput(value: unknown): value is StickmanOnlineInput {
  if (!isRecord(value)) return false;
  if (value.type === "start") return true;
  if (value.type !== "buy") return false;
  return typeof value.key === "string" && (UNIT_KEYS as readonly string[]).includes(value.key);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNumberPair(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number"
  );
}

function isSimSnapshot(value: unknown): value is SimSnapshot {
  if (!isRecord(value)) return false;
  const phase = value.phase;
  if (phase !== "ready" && phase !== "play" && phase !== "ended") return false;
  return (
    typeof value.winner === "number" &&
    typeof value.time === "number" &&
    typeof value.nextId === "number" &&
    typeof value.level === "number" &&
    typeof value.seed === "number" &&
    typeof value.bot === "number" &&
    typeof value.speed === "number" &&
    typeof value.initiative === "number" &&
    typeof value.cheated === "boolean" &&
    isNumberPair(value.sides) &&
    isNumberPair(value.gold) &&
    isNumberPair(value.incT) &&
    isNumberPair(value.kills) &&
    isNumberPair(value.earned) &&
    Array.isArray(value.bases) &&
    value.bases.length === 2 &&
    value.bases.every(
      (base) => isRecord(base) && typeof base.hp === "number" && typeof base.max === "number",
    ) &&
    Array.isArray(value.units) &&
    Array.isArray(value.arrows) &&
    Array.isArray(value.fx) &&
    isRecord(value.cheats) &&
    isRecord(value.L) &&
    isRecord(value.L.objective) &&
    isRecord(value.L.weights)
  );
}

export function serializeOnlineState(state: StickmanOnlineState): unknown {
  return cloneOnlineState(state);
}

/** Malformed snapshots fall back to a fresh deterministic state. */
export function deserializeOnlineState(data: unknown): StickmanOnlineState {
  if (
    !isRecord(data) ||
    typeof data.rng !== "number" ||
    typeof data.tick !== "number" ||
    !isSimSnapshot(data.sim)
  ) {
    return createOnlineState();
  }
  return cloneOnlineState({ rng: data.rng, tick: data.tick, sim: data.sim });
}

/**
 * Bridges the battle to the room mesh. The host owns the simulation; the
 * guest only sends intents and renders snapshots.
 */
export class StickmanOnline {
  readonly seat: 0 | 1;
  readonly isHost: boolean;
  readonly code: string;

  private readonly mesh: MeshLike & { start?: () => Promise<void>; close?: () => void };
  private readonly session: StickmanSession;
  private readonly loop: RealtimeSession<StickmanOnlineState, StickmanOnlineInput>;

  constructor(
    session: StickmanSession,
    mesh: MeshLike & { start?: () => Promise<void>; close?: () => void },
    seat: 0 | 1,
    isHost: boolean,
    code: string,
  ) {
    this.session = session;
    this.mesh = mesh;
    this.seat = seat;
    this.isHost = isHost;
    this.code = code;

    this.loop = new RealtimeSession<StickmanOnlineState, StickmanOnlineInput>({
      transport: mesh,
      isHost,
      seat,
      createState: () => createOnlineState(),
      step: stepOnline,
      serialize: serializeOnlineState,
      deserialize: deserializeOnlineState,
      onState: (state) => this.session.applyOnlineState(state),
      stepMs: 16,
      snapshotEveryMs: 100,
    });
  }

  start(): void {
    this.loop.start();
    this.session.applyOnlineState(this.loop.state);
    if (this.isHost) {
      this.loop.sendInput({ type: "start" });
      void this.mesh.start?.();
    }
  }

  /** Local action: open the battle or recruit one unit for this seat. */
  startMatch(): void {
    this.loop.sendInput({ type: "start" });
  }

  buy(key: UnitKey): void {
    this.loop.sendInput({ type: "buy", key });
  }

  update(): void {
    this.loop.update();
  }

  destroy(): void {
    this.loop.close();
    this.mesh.close?.();
  }
}
