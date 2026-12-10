/*
 * Pure Whack A Mole rules ported from Gaming/whack-a-mole.js. No Phaser, no DOM:
 * reused by the scene, the session, the level campaign and the unit tests.
 *
 * A wave is a deterministic list of critter events on the 3x3 board. Each event
 * pops out of one hole for `up` seconds, then sinks. Time is in seconds relative
 * to the start of the wave, matching the legacy requestAnimationFrame clock.
 */

/** Nine holes: index 0-8 in reading order (top-left to bottom-right). */
export const HOLES = 9;
/** Points for whacking a mole. */
export const HIT_POINTS = 10;
/** Points (penalty) for whacking a decoy doll. */
export const DECOY_POINTS = -15;
/** Difficulty cap used by the legacy wave generator. */
export const MAX_WAVE_LEVEL = 10;

/** Seconds for a critter to rise out of its hole. */
export const RISE = 0.14;
/** Seconds for a critter to sink back in. */
export const SINK = 0.18;
/** A whack counts once the critter is at least this share out of the hole. */
export const HIT_K = 0.5;
/** Quiet tail after the last critter sinks before the wave ends. */
export const WAVE_TAIL = 0.45;
/** Grace period before the clock ends the wave (legacy +0.35s). */
export const WAVE_GRACE = 0.35;

/** Cheat multipliers from the legacy runtime. */
export const SLOW_MOTION = 0.55;
export const LONG_UPTIME = 2.2;

export type CritterKind = "m" | "d";

/** One critter popping out of a hole. */
export interface WaveEvent {
  id: number;
  /** Seconds after the wave start when the critter starts rising. */
  t: number;
  hole: number;
  kind: CritterKind;
  /** Seconds the critter stays fully up. */
  up: number;
}

/** A complete, deterministic wave layout. */
export interface Wave {
  events: WaveEvent[];
  /** Legacy duration estimate: last event end + sink + tail. */
  duration: number;
  moleCount: number;
  decoyCount: number;
  /** Legacy "par": six points per mole. */
  par: number;
  maxUp: number;
}

/** Only the level fields the rules need (keeps logic.ts free of levels.ts). */
export interface WhackLevelRules {
  /** Wave-generator difficulty, 1-10. */
  diff: number;
  /** Empty whacks allowed in one wave. */
  missLimit: number;
  /** Share of the wave's mole points needed to clear the level. */
  goalPct: number;
  /** Deterministic wave seed. */
  seed: number;
}

export interface WhackOptions {
  /** Decoy dolls become safe when the shield cheat is on. */
  shield?: boolean;
  /** Long-uptime cheat multiplier. */
  upScale?: number;
}

export type WhackKind = "mole" | "decoy" | "shield" | "miss";

export interface WhackOutcome {
  ok: boolean;
  kind: WhackKind | null;
  points: number;
  event: WaveEvent | null;
}

export interface ResolvedWhack {
  result: "hit" | "decoy" | "shield";
  at: number;
}

export type WaveStatus = "playing" | "ended";
export type WaveEndReason = "time" | "misses";

/** Mutable state of one wave (serialisable, no Phaser objects). */
export interface WaveState {
  levelIndex: number;
  wave: Wave;
  elapsed: number;
  waveGain: number;
  waveHits: number;
  waveDecoys: number;
  waveMisses: number;
  missLimit: number;
  resolved: Record<number, ResolvedWhack>;
  status: WaveStatus;
  endReason: WaveEndReason | null;
  lastHit: { hole: number; kind: "m" | "d" | "s"; seq: number } | null;
  lastMiss: { hole: number; seq: number } | null;
  seq: number;
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Deterministic 32-bit PRNG used by the legacy wave generator. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable per-level seed (legacy endless multiplier, no Math.random). */
export function levelSeed(index: number): number {
  return Math.imul(Math.max(1, Math.trunc(index)), 2654435761) >>> 0;
}

/** Effective uptime of an event under the long-uptime cheat. */
export function eventUp(event: WaveEvent, upScale = 1): number {
  return event.up * Math.max(0.1, upScale);
}

/** Seconds when an event has fully sunk again. */
export function eventEnd(event: WaveEvent, upScale = 1): number {
  return event.t + RISE + eventUp(event, upScale) + SINK;
}

/** Window in which a whack on this event counts (legacy hit test). */
export function hitWindow(event: WaveEvent, upScale = 1): { start: number; end: number } {
  return {
    start: event.t + RISE * HIT_K,
    end: event.t + RISE + eventUp(event, upScale) + SINK * 0.5,
  };
}

/** How far out of the hole the critter is at time `t` (0 hidden, 1 fully up). */
export function eventRiseK(event: WaveEvent, t: number, upScale = 1): number {
  const up = eventUp(event, upScale);
  if (t < event.t) return 0;
  if (t < event.t + RISE) return (t - event.t) / RISE;
  if (t < event.t + RISE + up) return 1;
  if (t < event.t + RISE + up + SINK) return 1 - (t - event.t - RISE - up) / SINK;
  return 0;
}

/** Peak number of critters out at the same time. */
export function maxConcurrent(events: readonly WaveEvent[]): number {
  const points: Array<[number, number]> = [];
  for (const event of events) {
    points.push([event.t, 1], [eventEnd(event), -1]);
  }
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let current = 0;
  let maximum = 0;
  for (const [, delta] of points) {
    current += delta;
    if (current > maximum) maximum = current;
  }
  return maximum;
}

function holeBusy(events: readonly WaveEvent[], hole: number, t: number, up: number): boolean {
  const start = t;
  const end = t + RISE + up;
  for (const event of events) {
    if (event.hole !== hole) continue;
    if (start < eventEnd(event) && event.t < end) return true;
  }
  return false;
}

/**
 * Greedy "perfect human" simulator from the legacy game: 0.26s reaction and
 * 0.16s to move between holes. Used to prove a wave can reach its goal.
 */
export function simulatePerfect(events: readonly WaveEvent[]): number {
  const moles = events.filter((event) => event.kind === "m").sort((a, b) => a.t - b.t);
  let busy = 0;
  let hits = 0;
  for (const event of moles) {
    const at = Math.max(event.t + RISE + 0.26, busy);
    if (at <= eventEnd(event) - 0.02) {
      hits += 1;
      busy = at + 0.16;
    }
  }
  return hits;
}

function shuffledHoles(random: () => number): number[] {
  const holes = Array.from({ length: HOLES }, (_, index) => index);
  for (let i = holes.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = holes[i];
    holes[i] = holes[j] ?? 0;
    holes[j] = swap ?? 0;
  }
  return holes;
}

function makeWave(events: WaveEvent[]): Wave {
  const moles = events.filter((event) => event.kind === "m").length;
  const last = events[events.length - 1];
  return {
    events,
    duration: last ? round2(eventEnd(last) + WAVE_TAIL) : 0,
    moleCount: moles,
    decoyCount: events.length - moles,
    par: Math.round(moles * 6),
    maxUp: events.reduce((max, event) => Math.max(max, event.up), 0),
  };
}

/** Always-finishable fallback layout: one critter at a time, fixed rhythm. */
export function fallbackWave(diff: number): Wave {
  const level = clamp(Math.floor(diff), 1, MAX_WAVE_LEVEL);
  const total = 8 + 2 * level + Math.min(1 + level, 5);
  const cycle = [4, 0, 8, 2, 6, 1, 7, 3, 5];
  const events: WaveEvent[] = [];
  let t = 0.85;
  for (let i = 0; i < total; i += 1) {
    t += i % 5 === 4 ? 1.05 : 0.95;
    events.push({
      id: events.length,
      t: round2(t),
      hole: cycle[i % cycle.length] ?? 0,
      kind: i % 5 === 4 ? "d" : "m",
      up: 1.05,
    });
  }
  return makeWave(events);
}

/**
 * Deterministic wave generator ported from the legacy `generateLevel`.
 *
 * The legacy game accepted a layout when the perfect-human simulator could hit
 * 70% of its moles. The port additionally requires the layout to reach the
 * level goal, so endless levels with a higher goal share stay fair; if no
 * layout qualifies, the always-finishable fallback wave is used.
 */
export function generateWave(rules: WhackLevelRules, attempt = 0): Wave {
  const level = clamp(Math.floor(rules.diff), 1, MAX_WAVE_LEVEL);
  const goalShare = clamp(rules.goalPct, 1, 100) / 100;
  const seed = (rules.seed + Math.imul(attempt, 0x9e3779b9)) >>> 0;
  const moleQ = 8 + 2 * level;
  const decoyQ = Math.min(1 + level, 5);

  for (let tries = 0; tries < 24; tries += 1) {
    const random = mulberry32((seed + tries * 7919) >>> 0);
    const kinds: CritterKind[] = [];
    for (let i = 0; i < moleQ; i += 1) kinds.push("m");
    for (let i = 0; i < decoyQ; i += 1) kinds.push("d");
    for (let i = kinds.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      const swap = kinds[i];
      kinds[i] = kinds[j] ?? "m";
      kinds[j] = swap ?? "m";
    }
    if (kinds[0] !== "m") {
      // First pop is always a mole so the player learns the target.
      const at = kinds.indexOf("m");
      if (at > 0) {
        const swap = kinds[0];
        kinds[0] = kinds[at] ?? "m";
        kinds[at] = swap ?? "m";
      }
    }

    const baseGap = clamp(0.94 - 0.075 * level, 0.42, 2);
    const baseUp = clamp(1.34 - 0.11 * level, 0.58, 2);
    let t = 0.85;
    let previous = -1;
    const events: WaveEvent[] = [];

    for (const kind of kinds) {
      t += baseGap * (0.8 + random() * 0.55);
      const up = round2(baseUp * (0.9 + random() * 0.3));
      const order = shuffledHoles(random);
      for (let place = 0; place < 26; place += 1) {
        let hole = -1;
        for (const candidate of order) {
          if (candidate !== previous && !holeBusy(events, candidate, t, up)) {
            hole = candidate;
            break;
          }
        }
        if (hole < 0) {
          for (const candidate of order) {
            if (!holeBusy(events, candidate, t, up)) {
              hole = candidate;
              break;
            }
          }
        }
        if (hole < 0) {
          t += 0.25;
          continue;
        }
        const event: WaveEvent = { id: events.length, t: round2(t), hole, kind, up };
        if (maxConcurrent([...events, event]) <= 2) {
          events.push(event);
          previous = hole;
          break;
        }
        // Never more than two critters up at once -> humanly clearable.
        t += 0.22;
      }
    }

    const moles = events.filter((event) => event.kind === "m").length;
    if (events.length === 0 || moles < moleQ - 2) continue;
    const last = events[events.length - 1];
    if (!last) continue;
    const duration = round2(eventEnd(last) + WAVE_TAIL);
    const simulated = simulatePerfect(events);
    const required = Math.ceil(moles * Math.max(0.7, goalShare));
    if (duration <= 20 && simulated >= required) return makeWave(events);
  }

  return fallbackWave(level);
}

/** Effective wave length under the long-uptime cheat. */
export function waveDuration(wave: Wave, upScale = 1): number {
  const last = wave.events[wave.events.length - 1];
  if (!last) return 0;
  return round2(eventEnd(last, upScale) + WAVE_TAIL);
}

/** Points needed to clear a level, from its wave and goal share. */
export function goalPoints(wave: Wave, goalPct: number): number {
  return Math.ceil((wave.moleCount * HIT_POINTS * clamp(goalPct, 0, 100)) / 100);
}

export function createWaveState(levelIndex: number, wave: Wave, missLimit: number): WaveState {
  return {
    levelIndex,
    wave,
    elapsed: 0,
    waveGain: 0,
    waveHits: 0,
    waveDecoys: 0,
    waveMisses: 0,
    missLimit: Math.max(1, Math.floor(missLimit)),
    resolved: {},
    status: "playing",
    endReason: null,
    lastHit: null,
    lastMiss: null,
    seq: 0,
  };
}

const NO_WHACK: WhackOutcome = { ok: false, kind: null, points: 0, event: null };

/**
 * Whacks one hole at wave time `at`. Mirrors the legacy `handleWhack`: the
 * first unresolved event in that hole inside its hit window resolves, an empty
 * whack is a miss, and the miss limit ends the wave.
 */
export function whackEvent(
  state: WaveState,
  hole: number,
  at: number,
  options: WhackOptions = {},
): WhackOutcome {
  if (state.status !== "playing") return { ...NO_WHACK };
  if (!Number.isInteger(hole) || hole < 0 || hole >= HOLES) return { ...NO_WHACK };

  const time = Math.max(0, at);
  const upScale = options.upScale ?? 1;
  let found: WaveEvent | null = null;
  for (const event of state.wave.events) {
    if (event.hole !== hole || state.resolved[event.id]) continue;
    const window = hitWindow(event, upScale);
    if (time >= window.start && time <= window.end) {
      found = event;
      break;
    }
  }

  if (found) {
    if (found.kind === "m") {
      state.resolved[found.id] = { result: "hit", at: time };
      state.waveHits += 1;
      state.waveGain += HIT_POINTS;
      state.lastHit = { hole, kind: "m", seq: (state.seq += 1) };
      return { ok: true, kind: "mole", points: HIT_POINTS, event: found };
    }
    if (options.shield) {
      state.resolved[found.id] = { result: "shield", at: time };
      state.lastHit = { hole, kind: "s", seq: (state.seq += 1) };
      return { ok: true, kind: "shield", points: 0, event: found };
    }
    state.resolved[found.id] = { result: "decoy", at: time };
    state.waveDecoys += 1;
    state.waveGain += DECOY_POINTS;
    state.lastHit = { hole, kind: "d", seq: (state.seq += 1) };
    return { ok: true, kind: "decoy", points: DECOY_POINTS, event: found };
  }

  state.waveMisses += 1;
  state.lastMiss = { hole, seq: (state.seq += 1) };
  if (state.waveMisses >= state.missLimit) {
    state.status = "ended";
    state.endReason = "misses";
  }
  return { ok: false, kind: "miss", points: 0, event: null };
}

/** Advances the wave clock and ends the wave when its time is up. */
export function tickWave(state: WaveState, elapsed: number, upScale = 1): void {
  state.elapsed = Math.max(state.elapsed, elapsed);
  if (state.status !== "playing") return;
  if (state.elapsed >= waveDuration(state.wave, upScale) + WAVE_GRACE) {
    state.status = "ended";
    state.endReason = "time";
  }
}

/** Next mole worth whacking: the first unresolved one still (partly) up. */
export function findHint(state: WaveState): WaveEvent | null {
  for (const event of state.wave.events) {
    if (event.kind !== "m" || state.resolved[event.id]) continue;
    if (eventEnd(event) >= state.elapsed) return event;
  }
  return null;
}

/** Auto-whack plan: every mole at the moment it is safely out. */
export function buildAutoPlan(wave: Wave, fromT: number): Array<{ at: number; hole: number }> {
  return wave.events
    .filter((event) => event.kind === "m")
    .map((event) => ({ at: round2(event.t + RISE + 0.06), hole: event.hole }))
    .filter((entry) => entry.at > fromT)
    .sort((a, b) => a.at - b.at);
}
