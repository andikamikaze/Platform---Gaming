/*
 * Car Driving Simulator play session: campaign progress, the live run and the
 * fixed-step simulation. Rules and physics live in logic.ts; the scene only
 * renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace. The legacy campaign keys are
 * intentionally ignored (the migration resets progress).
 */
import {
  CAMPAIGN_LEVELS,
  type CarDrivingLevel,
  type DriveInput,
  type DriveState,
  FIXED_DT,
  clampLevel,
  createDriveState,
  mulberry32,
  seedForLevel,
  stepDrive,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.car-driving-simulator";
const SCHEMA = 1;
/** Legacy level numbers are clamped to 1..9999. */
const UNLOCKED_CAP = 9999;

export interface CarProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
  clears: number;
}

export interface ProgressUpdate {
  progress: CarProgress;
  /** True when the run beat the saved best score. */
  best: boolean;
}

export type RunPhase = "ready" | "running" | "won" | "lost";
export type FinishReason = "target" | "crash" | "time";

export interface RunResult {
  level: number;
  name: string;
  won: boolean;
  reason: FinishReason;
  score: number;
  targetScore: number;
  timeLeftSec: number;
  bestScore: number;
  best: boolean;
  endless: boolean;
  campaignComplete: boolean;
}

export interface CarDrivingEvents {
  onHud?: () => void;
  onResult?: (result: RunResult) => void;
}

export function freshProgress(): CarProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, clears: 0 };
}

function loadProgress(): CarProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<CarProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.min(9999, Math.floor(Number(raw.bestLevel) || 0))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      clears: Math.max(0, Math.floor(Number(raw.clears) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: CarProgress): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: SCHEMA,
        unlocked: clampLevel(progress.unlocked),
        bestLevel: Math.max(0, Math.min(9999, Math.floor(progress.bestLevel))),
        bestScore: Math.max(0, Math.floor(progress.bestScore)),
        clears: Math.max(0, Math.floor(progress.clears)),
      }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/**
 * Pure progress bookkeeping for a finished run. A win unlocks the next level;
 * every finished run can raise the saved best score (legacy rule).
 */
export function updateProgress(
  progress: CarProgress,
  round: { level: number; score: number; won: boolean },
): ProgressUpdate {
  const next: CarProgress = { ...progress };
  let best = false;
  if (round.score > next.bestScore) {
    next.bestScore = round.score;
    best = true;
  }
  if (round.won) {
    next.unlocked = Math.max(next.unlocked, Math.min(UNLOCKED_CAP, round.level + 1));
    next.bestLevel = Math.max(next.bestLevel, round.level);
    next.clears += 1;
  }
  return { progress: next, best };
}

export class CarDrivingSession {
  levelIndex = 1;
  level: CarDrivingLevel;
  phase: RunPhase = "ready";
  state: DriveState | null = null;

  private progress: CarProgress;
  private random: () => number;
  private acc = 0;
  private practice = false;
  private readonly events: CarDrivingEvents;

  constructor(events: CarDrivingEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(1);
    this.random = mulberry32(seedForLevel(1));
    // load() emits nothing: the scene's session field is not assigned yet.
    this.load(this.progress.unlocked);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  /** Loads a level in the ready state. Emits nothing. */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.phase = "ready";
    this.state = null;
    this.random = mulberry32(seedForLevel(this.level.id));
    this.acc = 0;
    this.practice = false;
  }

  /** Loads any level for practice; the run never saves progress or a best. */
  cheatJump(index: number): void {
    this.load(index);
    this.practice = true;
  }

  start(): boolean {
    if (this.phase !== "ready") return false;
    this.state = createDriveState(this.level);
    this.random = mulberry32(seedForLevel(this.level.id));
    this.phase = "running";
    this.acc = 0;
    this.events.onHud?.();
    return true;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  previous(): void {
    this.load(Math.max(1, this.levelIndex - 1));
    this.events.onHud?.();
  }

  canNavigate(index: number): boolean {
    if (!Number.isInteger(index) || index < 1) return false;
    if (index <= CAMPAIGN_LEVELS) return true;
    return index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    this.events.onHud?.();
    return true;
  }

  /** Advances the fixed-step simulation with the current steering input. */
  advance(dtReal: number, input: DriveInput): void {
    if (this.phase !== "running") return;
    let state = this.state;
    if (!state) return;
    const stepMs = FIXED_DT * 1000;
    this.acc += Math.max(0, dtReal) * 1000;

    let steps = 0;
    while (this.acc >= stepMs && steps < 8 && this.phase === "running") {
      state = stepDrive(this.level, state, this.random, input, stepMs);
      this.state = state;
      this.acc -= stepMs;
      steps += 1;
      if (state.crashed) {
        this.finish(false, "crash");
        return;
      }
      if (state.score >= this.level.targetScore) {
        this.finish(true, "target");
        return;
      }
      if (state.timeLeftMs <= 0) {
        this.finish(false, "time");
        return;
      }
    }
    this.state = state;
  }

  private finish(won: boolean, reason: FinishReason): void {
    if (this.phase !== "running") return;
    this.phase = won ? "won" : "lost";
    const score = this.state?.score ?? 0;
    const update = this.practice
      ? { progress: this.progress, best: false }
      : updateProgress(this.progress, { level: this.levelIndex, score, won });
    this.progress = update.progress;
    if (!this.practice) saveProgress(this.progress);
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      reason,
      score,
      targetScore: this.level.targetScore,
      timeLeftSec: Math.max(0, Math.ceil((this.state?.timeLeftMs ?? 0) / 1000)),
      bestScore: this.progress.bestScore,
      best: update.best,
      endless: this.endless,
      campaignComplete: won && !this.practice && this.levelIndex === CAMPAIGN_LEVELS,
    });
  }
}
