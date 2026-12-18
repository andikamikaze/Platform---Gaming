/*
 * Slot Cars play session: level select, countdown, fixed-step race against
 * bots, cheats, hint, sound preference and campaign progress. Track geometry
 * and car physics live in logic.ts; the Phaser scene only renders this state
 * and forwards input.
 *
 * Progress uses the gamespace.v2 namespace on purpose: the legacy
 * slotCarsCampaignV1 storage is ignored so old progress starts fresh.
 */
import {
  type BuiltTrack,
  type Car,
  type SlotCarsLevelData,
  BOT_NAMES,
  CRASH_TOL,
  LANES,
  RACE_TIMEOUT_MS,
  STEP_MS,
  TOP_SPEED,
  autoGas,
  buildTrackPath,
  clamp,
  makeCar,
  mulberry32,
  nextCurve,
  progressOf,
  stepCar,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.slot-cars";
const SCHEMA = 1;
const UNLOCKED_CAP = 99999;

export type Phase = "setup" | "count" | "race" | "over";
export type CheatKey = "assist" | "slow" | "auto";
export type Cheats = Record<CheatKey, boolean>;
export type SoundCue = "count" | "green" | "crash" | "lap" | "clear" | "fail";

export const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string, string]> = [
  ["assist", "No-deslot assist", "Never deslot on a curve"],
  ["slow", "Slow bots", "Rival top speed drops 15%"],
  ["auto", "Autopilot", "The game feeds the gas for you"],
];

export function emptyCheats(): Cheats {
  return { assist: false, slow: false, auto: false };
}

export interface SlotCarsProgress {
  schema: number;
  unlocked: number;
  cleared: number;
  bestByLevel: Record<string, number>;
  sound: boolean;
}

export interface SlotCarsResult {
  level: number;
  name: string;
  cleared: boolean;
  position: number;
  timeMs: number;
  finished: boolean;
  targetPosition: number;
  targetTime: number;
  deslots: number;
  bestLapMs: number | null;
  cheated: boolean;
  best: boolean;
  endless: boolean;
  order: number[];
}

export interface SlotCarsEvents {
  onHud?: () => void;
  onResult?: (result: SlotCarsResult) => void;
  onSound?: (cue: SoundCue) => void;
}

function freshProgress(): SlotCarsProgress {
  return { schema: SCHEMA, unlocked: 1, cleared: 0, bestByLevel: {}, sound: true };
}

function loadProgress(): SlotCarsProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as
      | Partial<SlotCarsProgress>
      | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [key, value] of Object.entries(raw.bestByLevel)) {
        const seconds = Number(value);
        if (Number.isFinite(seconds) && seconds > 0) bestByLevel[key] = seconds;
      }
    }
    return {
      schema: SCHEMA,
      unlocked: clamp(Math.floor(Number(raw.unlocked) || 1), 1, UNLOCKED_CAP),
      cleared: clamp(Math.floor(Number(raw.cleared) || 0), 0, UNLOCKED_CAP),
      bestByLevel,
      sound: raw.sound !== false,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: SlotCarsProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** Legacy HUD time format: one decimal plus "s". */
export function formatMs(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

export class SlotCarsSession {
  levelIndex = 1;
  level: SlotCarsLevelData = levelConfig(1);
  track: BuiltTrack = buildTrackPath(this.level.track);
  phase: Phase = "setup";
  cars: Car[] = [];
  countMs = 0;
  raceMs = 0;
  paused = false;
  cleared = false;
  finalPos = 0;
  results: number[] | null = null;
  deslots = 0;
  cheats: Cheats = emptyCheats();
  hintOn = false;
  soundOn = true;

  private progress: SlotCarsProgress;
  private gasHeld = false;
  private cheated = false;
  private practice = false;
  private lastBest = false;
  private accumulator = 0;
  private raceCount = 0;
  private random: () => number = mulberry32(1);
  private readonly events: SlotCarsEvents;

  constructor(events: SlotCarsEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.soundOn = this.progress.sound;
    // No HUD emit here: the scene's session field is not assigned yet.
    this.levelIndex = clamp(this.progress.unlocked, 1, UNLOCKED_CAP);
    this.level = levelConfig(this.levelIndex);
    this.track = buildTrackPath(this.level.track);
  }

  /* ------------------------------- getters -------------------------------- */

  get player(): Car | null {
    return this.cars[0] ?? null;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get assisted(): boolean {
    return this.cheated || Object.values(this.cheats).some(Boolean);
  }

  bestForLevel(index = this.levelIndex): number | null {
    const value = this.progress.bestByLevel[String(index)];
    return value === undefined ? null : value;
  }

  position(): number {
    const T = this.track;
    const me = this.cars[0];
    if (!me) return 1;
    let pos = 1;
    for (let i = 1; i < this.cars.length; i += 1) {
      const car = this.cars[i];
      if (!car) continue;
      if (car.fin && (!me.fin || car.finMs < me.finMs)) pos += 1;
      else if (!car.fin && !me.fin && progressOf(car, T) > progressOf(me, T)) pos += 1;
    }
    return pos;
  }

  lapText(): string {
    const laps = this.level.laps;
    return `${Math.min((this.player?.lap ?? 0) + 1, laps)}/${laps}`;
  }

  curveText(): string {
    const me = this.cars[0];
    if (!me) return "–";
    const curve = nextCurve(this.track, me.s);
    if (!curve) return "–";
    return `${Math.round(curve.safeSpeed)}${curve.dist > 1 ? ` · ${Math.round(curve.dist)}` : " · now"}`;
  }

  targetText(): string {
    return `P${this.level.target.position} · ${this.level.target.timeSec.toFixed(1)}s`;
  }

  levelText(): string {
    return this.endless ? `E${this.levelIndex - CAMPAIGN_LEVELS}` : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  statusText(): string {
    if (this.phase === "setup") return "Ready";
    if (this.phase === "count") return "Set…";
    if (this.phase === "race") return this.paused ? "Paused" : "Racing";
    return "Finished";
  }

  carName(index: number): string {
    if (index === 0) return "You";
    return BOT_NAMES[(index - 1) % BOT_NAMES.length] ?? `Bot ${index}`;
  }

  /* ------------------------------- campaign -------------------------------- */

  /** Navigates the setup screen (or abandons a race) to another level. */
  goTo(index: number): boolean {
    const max = Math.max(this.progress.unlocked, this.levelIndex);
    const next = clamp(Math.floor(index), 1, max);
    this.levelIndex = next;
    this.level = levelConfig(next);
    this.track = buildTrackPath(this.level.track);
    this.resetToSetup();
    this.events.onHud?.();
    return true;
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatGoTo(index: number): void {
    const next = clamp(Math.floor(index), 1, UNLOCKED_CAP);
    this.levelIndex = next;
    this.level = levelConfig(next);
    this.track = buildTrackPath(this.level.track);
    this.resetToSetup();
    this.practice = true;
    this.events.onHud?.();
  }

  private resetToSetup(): void {
    this.phase = "setup";
    this.cars = [];
    this.countMs = 0;
    this.raceMs = 0;
    this.paused = false;
    this.cleared = false;
    this.results = null;
    this.finalPos = 0;
    this.deslots = 0;
    this.cheated = false;
    this.practice = false;
    this.lastBest = false;
    this.accumulator = 0;
    this.gasHeld = false;
  }

  startRace(): void {
    this.level = levelConfig(this.levelIndex);
    this.track = buildTrackPath(this.level.track);
    this.raceCount += 1;
    this.random = mulberry32(((this.levelIndex * 2654435761) ^ (this.raceCount * 0x9e3779b9)) >>> 0);
    this.cars = this.makeCars();
    this.phase = "count";
    this.countMs = 3000;
    this.raceMs = 0;
    this.paused = false;
    this.cleared = false;
    this.results = null;
    this.finalPos = 0;
    this.deslots = 0;
    this.cheated = Object.values(this.cheats).some(Boolean);
    this.lastBest = false;
    this.accumulator = 0;
    this.gasHeld = false;
    this.events.onHud?.();
  }

  restart(): void {
    this.startRace();
  }

  /** Pause menu: wipes saved progress and returns to the level 1 setup screen. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.soundOn = this.progress.sound;
    this.goTo(1);
  }

  /** Continue after the result overlay: next level when cleared, else retry. */
  next(): void {
    if (this.phase === "over" && this.cleared) {
      this.levelIndex = Math.min(this.levelIndex + 1, Math.max(this.progress.unlocked, this.levelIndex + 1));
    }
    this.startRace();
  }

  private makeCars(): Car[] {
    const slow = this.cheats.slow ? 0.85 : 1;
    const cars: Car[] = [makeCar(0, { lane: LANES[0], isPlayer: true, top: TOP_SPEED })];
    const count = clamp(Math.floor(this.level.bots.count) || 3, 1, 4);
    for (let i = 0; i < count; i += 1) {
      const skill = clamp(this.level.bots.skill ?? 0.9, 0.5, 1);
      cars.push(
        makeCar(i + 1, {
          lane: LANES[(i + 1) % LANES.length],
          top: TOP_SPEED * skill * slow,
          skill,
          deslotRate: clamp(this.level.bots.deslotRate ?? 0.05, 0, 0.5),
        }),
      );
    }
    return cars;
  }

  /* --------------------------------- input --------------------------------- */

  setGas(held: boolean): void {
    this.gasHeld = held;
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.gasHeld = false;
    this.accumulator = 0;
    this.events.onHud?.();
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key] && (this.phase === "count" || this.phase === "race")) this.cheated = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.cheats[key];
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  toggleSound(): boolean {
    this.soundOn = !this.soundOn;
    this.progress.sound = this.soundOn;
    saveProgress(this.progress);
    this.events.onHud?.();
    return this.soundOn;
  }

  /* ------------------------------- simulation ------------------------------ */

  /** Advances the fixed-step simulation by real elapsed milliseconds. */
  advance(dtMs: number): void {
    if (this.paused || this.phase === "setup" || this.phase === "over") return;
    this.accumulator += clamp(dtMs, 0, 100);
    let steps = 0;
    while (this.accumulator >= STEP_MS && steps < 20) {
      this.step(STEP_MS / 1000);
      this.accumulator -= STEP_MS;
      steps += 1;
      if (this.over) {
        this.accumulator = 0;
        break;
      }
    }
  }

  private step(dt: number): void {
    if (this.phase === "count") {
      const before = Math.ceil(this.countMs / 1000);
      this.countMs -= dt * 1000;
      const after = Math.ceil(this.countMs / 1000);
      if (after !== before && after > 0) this.events.onSound?.("count");
      if (this.countMs <= 0) {
        this.phase = "race";
        this.raceMs = 0;
        for (const car of this.cars) car.lapStartMs = 0;
        this.events.onSound?.("green");
        this.events.onHud?.();
      }
      return;
    }
    if (this.phase !== "race") return;
    this.stepRace(dt);
  }

  private stepRace(dt: number): void {
    this.raceMs += dt * 1000;
    const T = this.track;
    for (const car of this.cars) {
      if (car.fin) continue;
      let gas: boolean;
      if (car.isPlayer) gas = this.cheats.auto ? autoGas(car, T) : this.gasHeld;
      else gas = autoGas(car, T);
      stepCar(car, T, dt, gas, {
        nowMs: this.raceMs,
        shouldCrash: (candidate, span) => {
          if (candidate.isPlayer) {
            return !this.cheats.assist && candidate.speed > span.safeSpeed + CRASH_TOL;
          }
          const tooFast = candidate.speed > span.safeSpeed + CRASH_TOL;
          const unlucky = this.random() < candidate.deslotRate;
          return tooFast || unlucky;
        },
        onCrash: (candidate) => {
          if (candidate.isPlayer) this.events.onSound?.("crash");
        },
        onLap: (candidate) => {
          if (candidate.isPlayer) this.events.onSound?.("lap");
        },
      });
      if (car.lap >= this.level.laps) {
        car.fin = true;
        car.finMs = this.raceMs;
      }
    }
    if (this.cars[0]?.fin || this.raceMs >= RACE_TIMEOUT_MS) this.endRace();
  }

  private compareCars(a: Car, b: Car): number {
    const T = this.track;
    if (a.fin && b.fin) return a.finMs - b.finMs;
    if (a.fin) return -1;
    if (b.fin) return 1;
    return progressOf(b, T) - progressOf(a, T);
  }

  private endRace(): void {
    if (this.phase !== "race") return;
    this.phase = "over";
    const order = this.cars.slice().sort((a, b) => this.compareCars(a, b));
    this.results = order.map((car) => car.i);
    this.finalPos = order.findIndex((car) => car.i === 0) + 1;
    this.recordResult();
    this.events.onSound?.(this.cleared ? "clear" : "fail");
    this.events.onHud?.();
    this.events.onResult?.(this.resultInfo());
  }

  private recordResult(): void {
    const def = this.level;
    const me = this.cars[0];
    if (!me) return;
    const ms = me.fin ? me.finMs : this.raceMs;
    const cleared = Boolean(me.fin && this.finalPos <= def.target.position && ms <= def.target.timeSec * 1000);
    this.cleared = cleared;
    this.deslots = me.crashes;
    this.lastBest = false;
    if (this.cheated || !me.fin || this.practice) return;
    const key = String(def.id);
    const seconds = Math.round(ms / 100) / 10;
    const previous = Number(this.progress.bestByLevel[key]);
    if (!Number.isFinite(previous) || seconds < previous) {
      this.progress.bestByLevel[key] = seconds;
      this.lastBest = true;
    }
    if (cleared) {
      this.progress.cleared = Math.max(this.progress.cleared, def.id);
      this.progress.unlocked = Math.max(this.progress.unlocked, def.id + 1);
    }
    saveProgress(this.progress);
  }

  private resultInfo(): SlotCarsResult {
    const me = this.cars[0];
    const bestLap = me && Number.isFinite(me.bestLapMs) ? me.bestLapMs : null;
    return {
      level: this.levelIndex,
      name: this.level.name,
      cleared: this.cleared,
      position: this.finalPos,
      timeMs: me?.fin ? me.finMs : this.raceMs,
      finished: Boolean(me?.fin),
      targetPosition: this.level.target.position,
      targetTime: this.level.target.timeSec,
      deslots: this.deslots,
      bestLapMs: bestLap,
      cheated: this.cheated || this.practice,
      best: this.lastBest,
      endless: this.endless,
      order: this.results ?? [],
    };
  }
}
