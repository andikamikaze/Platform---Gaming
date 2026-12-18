/*
 * Motorcycle Simulator play session: campaign progress, mission flow, the
 * fixed-step run loop, cheats and hint state. Rules live in logic.ts; the
 * Phaser scene only renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace on purpose: the legacy
 * motorcycleSimulatorCampaignV1 storage is ignored so old progress starts
 * fresh.
 */
import {
  CAMPAIGN_LEVELS,
  FRAME_MS,
  type MotorcycleLevel,
  MotorcycleRun,
  type RunCheats,
  emptyCheats,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.motorcycle-simulator";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

export type CheatKey = keyof RunCheats;

export const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string, string]> = [
  ["auto", "Autopilot", "The reference bot steers the bike"],
  ["invincible", "Invincible", "Obstacles no longer end the run"],
  ["slow", "Slow traffic", "Fewer obstacles and coins spawn"],
];

export interface MotorcycleProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

export interface MotorcycleResult {
  level: number;
  name: string;
  won: boolean;
  reason: "target" | "crash" | "time";
  score: number;
  target: number;
  timeLeftSec: number;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface MotorcycleEvents {
  onHud?: () => void;
  onResult?: (result: MotorcycleResult) => void;
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const number = Math.floor(Number(value));
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function freshProgress(): MotorcycleProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 1, bestScore: 0 };
}

function loadProgress(): MotorcycleProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<MotorcycleProgress> | null;
    if (raw && raw.schema === SCHEMA) {
      return {
        schema: SCHEMA,
        unlocked: clampInt(raw.unlocked, 1, UNLOCKED_CAP, 1),
        bestLevel: clampInt(raw.bestLevel, 1, UNLOCKED_CAP, 1),
        bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      };
    }
  } catch {
    /* corrupt or blocked -> fresh campaign */
  }
  return freshProgress();
}

function saveProgress(progress: MotorcycleProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** One Motorcycle Simulator campaign mission plus the campaign around it. */
export class MotorcycleSession {
  levelIndex = 1;
  level: MotorcycleLevel;
  run: MotorcycleRun;
  cheats: RunCheats = emptyCheats();
  hintOn = false;
  cheated = false;
  direction = 0;
  /** Throttle lever: -1 brake, 0 cruise, 1 throttle. */
  speedInput = 0;

  private progress: MotorcycleProgress;
  private accumulator = 0;
  private resultSent = false;
  private readonly events: MotorcycleEvents;

  constructor(events: MotorcycleEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // Resume the index with the saved campaign level: every derived field
    // (HUD label, endless flag, next-level flow) reads levelIndex.
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    // No HUD/result events here: the scene's session field is not assigned yet.
    this.run = new MotorcycleRun(this.level);
  }

  /* -------------------------------- progress -------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  canNavigate(index: number): boolean {
    return Number.isInteger(index) && index >= 1 && index <= this.progress.unlocked;
  }

  levelLabel(): string {
    return this.endless ? `E${this.levelIndex - CAMPAIGN_LEVELS}` : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private load(index: number, emit: boolean): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.run = new MotorcycleRun(this.level);
    this.accumulator = 0;
    this.direction = 0;
    this.speedInput = 0;
    this.resultSent = false;
    this.cheated = Object.values(this.cheats).some(Boolean);
    if (emit) this.events.onHud?.();
  }

  start(index = this.levelIndex, emit = true): void {
    this.load(index, emit);
  }

  restart(): void {
    this.load(this.levelIndex, true);
  }

  next(): void {
    this.load(this.levelIndex + 1, true);
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index, true);
    return true;
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.cheats = emptyCheats();
    this.hintOn = false;
    this.load(1, true);
  }

  /** Loads any level for practice; progress, best and unlocks are never saved. */
  cheatJump(index: number): void {
    this.load(index, false);
    this.cheated = true;
    this.events.onHud?.();
  }

  /* --------------------------------- input ---------------------------------- */

  setDirection(direction: number): void {
    this.direction = direction > 0 ? 1 : direction < 0 ? -1 : 0;
  }

  setThrottle(input: number): void {
    this.speedInput = input > 0 ? 1 : input < 0 ? -1 : 0;
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) this.cheated = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.cheats[key];
  }

  /* -------------------------------- ticking --------------------------------- */

  /**
   * Advances the mission by real elapsed milliseconds on the legacy 60 Hz
   * fixed step. Emits the result exactly once when the run ends.
   */
  advance(dtMs: number): void {
    if (this.run.over) {
      this.maybeFinish();
      return;
    }
    this.accumulator += Math.max(0, dtMs);
    let steps = 0;
    while (this.accumulator >= FRAME_MS && steps < 8) {
      this.run.step(this.direction, this.cheats, this.speedInput);
      this.accumulator -= FRAME_MS;
      steps += 1;
      if (this.run.over) {
        this.accumulator = 0;
        this.maybeFinish();
        return;
      }
    }
    if (steps >= 8) this.accumulator = 0;
  }

  private maybeFinish(): void {
    if (this.resultSent) return;
    this.resultSent = true;
    const result = this.buildResult();
    this.saveResult(result);
    this.events.onHud?.();
    this.events.onResult?.(result);
  }

  private buildResult(): MotorcycleResult {
    const run = this.run;
    const won = run.cleared;
    const previous = this.progress.bestScore;
    return {
      level: this.levelIndex,
      name: this.level.name,
      won,
      reason: won ? "target" : (run.failed ?? "time"),
      score: Math.floor(run.score),
      target: run.target,
      timeLeftSec: run.timeLeftSec,
      best: !this.cheated && Math.floor(run.score) > previous,
      cheated: this.cheated,
      campaignComplete: won && this.levelIndex >= CAMPAIGN_LEVELS,
      endless: this.endless,
    };
  }

  /** Best score always updates; a win also unlocks the next mission. */
  private saveResult(result: MotorcycleResult): void {
    if (result.cheated) return;
    this.progress.bestScore = Math.max(this.progress.bestScore, result.score);
    if (result.won) {
      this.progress.unlocked = Math.min(
        UNLOCKED_CAP,
        Math.max(this.progress.unlocked, this.levelIndex + 1),
      );
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex + 1);
    }
    saveProgress(this.progress);
  }

  /* --------------------------------- display -------------------------------- */

  statusText(paused: boolean): string {
    if (this.run.over) {
      return this.run.cleared ? "CLEAR" : this.run.failed === "time" ? "TIME UP" : "CRASH";
    }
    return paused ? "PAUSED" : "RUNNING";
  }
}
