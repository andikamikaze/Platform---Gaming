/*
 * Truck Simulator play session: campaign progress, the live run and the
 * per-frame rules. Physics lives in logic.ts; the Phaser scene renders this
 * state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace. The legacy truckSimulatorCampaignV1
 * key is intentionally ignored (the migration resets progress).
 */
import {
  MAX_LEVEL,
  type Point,
  type TruckInput,
  type TruckLevelDef,
  type TruckPose,
  cargoInRange,
  clampLevel,
  createTruckPose,
  destinationInRange,
  stepTruck,
} from "./logic";
import { CAMPAIGN_LEVELS, isEndless, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.truck-simulator";
const SCHEMA = 1;

export interface TruckProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
  bestLevel: number;
  clears: number;
}

export type RunPhase = "intro" | "running" | "won" | "lost";
export type FinishReason = "delivered" | "time";

export interface CargoPoint extends Point {
  collected: boolean;
}

export interface TruckRunState {
  truck: TruckPose;
  jobIndex: number;
  cargo: CargoPoint;
  destination: Point;
  delivered: number;
  score: number;
  timeLeftSec: number;
}

export interface TruckResult {
  level: number;
  name: string;
  won: boolean;
  reason: FinishReason;
  delivered: number;
  target: number;
  score: number;
  timeLeftSec: number;
  bestScore: number;
  best: boolean;
  endless: boolean;
  campaignComplete: boolean;
}

export interface TruckSessionEvents {
  onHud?: () => void;
  onResult?: (result: TruckResult) => void;
}

/** "m:ss" like the legacy fmtTime (ceil, never negative). */
export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function freshProgress(): TruckProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 0, clears: 0 };
}

function loadProgress(): TruckProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<TruckProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      clears: Math.max(0, Math.floor(Number(raw.clears) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: TruckProgress): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: SCHEMA,
        unlocked: clampLevel(progress.unlocked),
        bestScore: Math.max(0, Math.floor(progress.bestScore)),
        bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(progress.bestLevel))),
        clears: Math.max(0, Math.floor(progress.clears)),
      }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

function createRunState(level: TruckLevelDef): TruckRunState {
  const first = level.jobs[0] ?? { cargo: { x: 80, y: 80 }, drop: { x: 80, y: 80 } };
  return {
    truck: createTruckPose(),
    jobIndex: 0,
    cargo: { ...first.cargo, collected: false },
    destination: { ...first.drop },
    delivered: 0,
    score: 0,
    timeLeftSec: level.timeLimitSec,
  };
}

export class TruckSession {
  levelIndex: number;
  level: TruckLevelDef;
  phase: RunPhase = "intro";
  state: TruckRunState;

  private progress: TruckProgress;
  private readonly events: TruckSessionEvents;

  constructor(events: TruckSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    // createRunState never emits: the scene's session field is not assigned yet.
    this.state = createRunState(this.level);
  }

  /* ------------------------------- getters ------------------------------- */

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get clears(): number {
    return this.progress.clears;
  }

  get endless(): boolean {
    return isEndless(this.levelIndex);
  }

  get target(): number {
    return this.level.target.deliveries;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  /** Starts the current intro level. */
  start(): boolean {
    if (this.phase !== "intro") return false;
    this.phase = "running";
    this.events.onHud?.();
    return true;
  }

  /** Reloads the current level and starts it immediately. */
  restart(): void {
    this.load(this.levelIndex, true);
  }

  /** Alias used by the end dialog's retry action. */
  retry(): void {
    this.restart();
  }

  /** Advances to the next level and starts it immediately. */
  next(): void {
    this.load(this.levelIndex + 1, true);
  }

  /** Loads a level; `autoStart` skips the intro overlay. */
  load(index: number, autoStart = false): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = createRunState(this.level);
    this.phase = autoStart ? "running" : "intro";
    this.events.onHud?.();
  }

  /* ----------------------------- simulation ------------------------------ */

  /** One frame of driving; `dt` is in seconds (clamped like the legacy loop). */
  advance(dt: number, input: TruckInput): void {
    if (this.phase !== "running") return;
    const step = Math.max(0, Math.min(dt, 0.1));
    if (step <= 0) return;
    const state = this.state;

    state.truck = stepTruck(
      state.truck,
      input,
      this.level.traffic,
      this.level.speedMul,
      this.level.mods.turn,
      step,
    );

    state.timeLeftSec = Math.max(0, state.timeLeftSec - step);
    if (state.timeLeftSec <= 0) {
      this.finish(false, "time");
      return;
    }

    if (!state.cargo.collected && cargoInRange(state.truck, state.cargo)) {
      state.cargo.collected = true;
    }

    if (state.cargo.collected && destinationInRange(state.truck, state.destination)) {
      state.delivered += 1;
      state.score += 100;
      if (state.delivered >= this.level.target.deliveries) {
        this.finish(true, "delivered");
        return;
      }
      const job = this.level.jobs[state.jobIndex + 1];
      if (!job) {
        this.finish(true, "delivered");
        return;
      }
      state.jobIndex += 1;
      state.cargo = { ...job.cargo, collected: false };
      state.destination = { ...job.drop };
      this.events.onHud?.();
    }
  }

  /* ------------------------------- internals ----------------------------- */

  private finish(won: boolean, reason: FinishReason): void {
    if (this.phase !== "running") return;
    const state = this.state;
    if (won) state.score += Math.max(0, Math.floor(state.timeLeftSec)) * 5;
    this.phase = won ? "won" : "lost";

    const best = won && state.score > this.progress.bestScore;
    if (won) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(MAX_LEVEL, this.levelIndex + 1),
      );
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.clears += 1;
      if (best) this.progress.bestScore = state.score;
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      reason,
      delivered: state.delivered,
      target: this.level.target.deliveries,
      score: state.score,
      timeLeftSec: Math.max(0, Math.ceil(state.timeLeftSec)),
      bestScore: this.progress.bestScore,
      best,
      endless: this.endless,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
    });
  }
}
