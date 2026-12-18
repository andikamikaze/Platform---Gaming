/*
 * Flight Simulator play session: campaign progress, run lifecycle and result
 * reporting. Rules and the flight simulation live in logic.ts; the Phaser
 * scene renders this state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * flightSimulatorCampaignV1 / flightSimulatorBest keys are intentionally
 * ignored (progress reset).
 */
import {
  type FlightInput,
  type FlightLevelDef,
  MAX_LEVEL,
  type RunState,
  createRandom,
  makeRunState,
  stepWorld,
} from "./logic";
import { CAMPAIGN_LEVELS, getLevelDef, isEndless } from "./levels";

const STORAGE_KEY = "gamespace.v2.flight-simulator";
const SCHEMA = 1;

export interface FlightProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
  clears: number;
}

export interface FlightResult {
  kind: "clear" | "over";
  level: number;
  name: string;
  distance: number;
  score: number;
  bestScore: number;
  timeSec: number;
  reason: string;
  campaignComplete: boolean;
  endless: boolean;
}

export interface FlightSessionEvents {
  onHud?: () => void;
  onResult?: (result: FlightResult) => void;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

export function freshProgress(): FlightProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, clears: 0 };
}

function loadProgress(): FlightProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<FlightProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      clears: Math.max(0, Math.floor(Number(raw.clears) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: FlightProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** Legacy run seed: deterministic per level number (same mission, same sky). */
export function runSeed(level: number): number {
  return (Math.max(1, Math.floor(level)) * 2654435761 + 12345) >>> 0;
}

export class FlightSimulatorSession {
  levelIndex: number;
  level: FlightLevelDef;
  state: RunState;

  private progress: FlightProgress;
  private runRng: () => number;
  private readonly events: FlightSessionEvents;
  private reported = false;
  private practice = false;

  constructor(events: FlightSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = getLevelDef(this.levelIndex);
    this.runRng = createRandom(runSeed(this.levelIndex));
    // makeRunState never emits: the scene's session field is not assigned yet.
    this.state = makeRunState(this.level);
  }

  /* ------------------------------- getters ------------------------------- */

  get score(): number {
    return this.state.score;
  }

  get bestScore(): number {
    return Math.max(this.progress.bestScore, this.state.score);
  }

  get storedBest(): number {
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

  get label(): string {
    return this.endless ? `${this.levelIndex}+` : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = getLevelDef(this.levelIndex);
    this.runRng = createRandom(runSeed(this.levelIndex));
    this.state = makeRunState(this.level);
    this.reported = false;
    this.practice = false;
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at mission 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Jump to any mission (level picker); keeps campaign progress intact. */
  load(index: number): boolean {
    if (!Number.isInteger(index) || index < 1 || index > MAX_LEVEL) return false;
    this.start(index);
    return true;
  }

  /** Loads any mission for practice; the run never saves progress or bests. */
  cheatJump(index: number): boolean {
    if (!this.load(index)) return false;
    this.practice = true;
    return true;
  }

  /* ----------------------------- simulation ------------------------------ */

  /** Advances one frame; `dt` is in 60 fps frame units. */
  advance(dt: number, input: FlightInput): void {
    if (this.state.gameOver) return;
    stepWorld(this.state, this.level, dt, this.runRng, input);
    if (this.state.gameOver) this.finish();
  }

  /* ------------------------------- internals ----------------------------- */

  private finish(): void {
    if (this.reported) return;
    this.reported = true;
    const cleared = this.state.cleared;

    if (cleared && !this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, clampLevel(this.levelIndex + 1));
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.bestScore = Math.max(this.progress.bestScore, this.state.score);
      this.progress.clears += 1;
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onResult?.({
      kind: cleared ? "clear" : "over",
      level: this.levelIndex,
      name: this.level.name,
      distance: this.state.distance,
      score: this.state.score,
      bestScore: this.progress.bestScore,
      timeSec: this.state.elapsed,
      reason: this.state.failReason,
      campaignComplete: cleared && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    });
  }
}
