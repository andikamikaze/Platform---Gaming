/*
 * Ship Simulator play session: campaign progress, the live run and the
 * fixed-step simulation. Rules and physics live in logic.ts; the scene only
 * renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace. The legacy shipSimulatorCampaignV1
 * / shipSimulatorBest keys are intentionally ignored (the migration resets
 * progress).
 */
import {
  CAMPAIGN_LEVELS,
  FIXED_DT,
  MAX_LEVEL,
  type ShipInput,
  type ShipLevelDef,
  type ShipRun,
  clamp,
  clampLevel,
  createCampaignRun,
  stepCampaign,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.ship-simulator";
const SCHEMA = 1;

export interface ShipProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
  clears: number;
}

export interface ProgressUpdate {
  progress: ShipProgress;
  /** True when the run beat the saved best score. */
  best: boolean;
}

export type RunPhase = "ready" | "running" | "won" | "lost";

export interface ShipResult {
  win: boolean;
  level: number;
  name: string;
  score: number;
  targetScore: number;
  timeLeftSec: number;
  lives: number;
  bestScore: number;
  best: boolean;
  endless: boolean;
  campaignComplete: boolean;
  cheated: boolean;
}

export interface ShipSessionEvents {
  onHud?: () => void;
  onResult?: (result: ShipResult) => void;
}

export function freshProgress(): ShipProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, clears: 0 };
}

function loadProgress(): ShipProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<ShipProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      clears: Math.max(0, Math.floor(Number(raw.clears) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: ShipProgress): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: SCHEMA,
        unlocked: clampLevel(progress.unlocked),
        bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(progress.bestLevel))),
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
 * a clean run can raise the saved best score (legacy rule).
 */
export function updateProgress(
  progress: ShipProgress,
  round: { level: number; score: number; won: boolean; cheated: boolean },
): ProgressUpdate {
  const next: ShipProgress = { ...progress };
  let best = false;
  if (!round.cheated && round.score > next.bestScore) {
    next.bestScore = round.score;
    best = true;
  }
  if (round.won) {
    next.unlocked = Math.max(next.unlocked, Math.min(MAX_LEVEL, round.level + 1));
    next.bestLevel = Math.max(next.bestLevel, round.level);
    next.clears += 1;
  }
  return { progress: next, best };
}

export class ShipSimulatorSession {
  levelIndex = 1;
  level: ShipLevelDef;
  run: ShipRun | null = null;
  cheated = false;

  private progress: ShipProgress;
  private acc = 0;
  private reported = false;
  private readonly events: ShipSessionEvents;

  constructor(events: ShipSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(1);
    // load() emits nothing: the scene's session field is not assigned yet.
    this.load(this.progress.unlocked);
  }

  /* ------------------------------- getters ------------------------------- */

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get phase(): RunPhase {
    if (!this.run) return "ready";
    if (this.run.isWin) return "won";
    if (this.run.isGameOver) return "lost";
    return "running";
  }

  /* ------------------------------ lifecycle ------------------------------ */

  /** Loads a level in the ready state. Emits nothing. */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.run = null;
    this.cheated = false;
    this.acc = 0;
    this.reported = false;
  }

  /** Starts the loaded level (or another index) with a fresh deterministic run. */
  start(index: number = this.levelIndex): void {
    this.load(index);
    this.run = createCampaignRun(this.level, this.levelIndex);
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  previous(): void {
    this.start(Math.max(1, this.levelIndex - 1));
  }

  canNavigate(index: number): boolean {
    if (!Number.isInteger(index) || index < 1 || index > MAX_LEVEL) return false;
    if (index <= CAMPAIGN_LEVELS) return true;
    return index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.start(index);
    return true;
  }

  pause(paused: boolean): void {
    if (this.run) this.run.paused = paused;
  }

  /** Advances the run in fixed 1/60 s steps and reports the outcome once. */
  advance(dtReal: number, input: ShipInput): void {
    const run = this.run;
    if (!run || run.isWin || run.isGameOver || run.paused) return;
    const dt = clamp(Number.isFinite(dtReal) ? dtReal : 0, 0, 0.1);
    if (dt <= 0) return;
    this.acc += dt;
    let steps = 0;
    while (this.acc >= FIXED_DT && steps < 8 && !run.isWin && !run.isGameOver) {
      stepCampaign(run, FIXED_DT, input);
      this.acc -= FIXED_DT;
      steps += 1;
    }
    if (steps >= 8) this.acc = 0;
    if (run.isWin || run.isGameOver) this.finish();
  }

  /* -------------------------------- cheats ------------------------------- */

  addLife(): void {
    if (!this.run) return;
    this.run.lives += 1;
    this.cheated = true;
    this.events.onHud?.();
  }

  /** Marks the mission as cleared at the target score (progress still unlocks). */
  skipLevel(): void {
    const run = this.run;
    if (!run || run.isWin || run.isGameOver) return;
    run.score = Math.max(run.score, run.cfg.targetScore);
    run.isWin = true;
    this.cheated = true;
    this.finish();
  }

  /* ------------------------------ internals ------------------------------ */

  private finish(): void {
    const run = this.run;
    if (!run || this.reported || (!run.isWin && !run.isGameOver)) return;
    this.reported = true;
    const win = run.isWin;
    const update = updateProgress(this.progress, {
      level: this.levelIndex,
      score: run.score,
      won: win,
      cheated: this.cheated,
    });
    this.progress = update.progress;
    saveProgress(this.progress);
    this.events.onHud?.();
    this.events.onResult?.({
      win,
      level: this.levelIndex,
      name: this.level.name,
      score: run.score,
      targetScore: run.cfg.targetScore,
      timeLeftSec: Math.max(0, Math.ceil(run.cfg.timeLimit - run.elapsed)),
      lives: run.lives,
      bestScore: this.progress.bestScore,
      best: update.best,
      endless: this.endless,
      campaignComplete: win && this.levelIndex === CAMPAIGN_LEVELS,
      cheated: this.cheated,
    });
  }
}
