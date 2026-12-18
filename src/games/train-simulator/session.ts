/*
 * Train Simulator play session: campaign progress, the live run and the
 * per-frame rules. Physics and economy live in logic.ts; the Phaser scene
 * renders this state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace. The legacy trainSimulator* keys
 * are intentionally ignored (the migration resets progress).
 */
import {
  type Earnings,
  MAX_LEVEL,
  STOP_SPEED,
  type TrainLevelDef,
  advanceTrain,
  brakeSpeed,
  clamp,
  clampLevel,
  evaluateStop,
  gasSpeed,
  operatingCost,
  projectedBalance,
} from "./logic";
import { CAMPAIGN_LEVELS, isEndless, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.train-simulator";
const SCHEMA = 1;

export interface TrainProgress {
  schema: number;
  unlocked: number;
  bestByLevel: Record<string, number>;
  bestScore: number;
  clears: number;
}

export type RunPhase = "playing" | "won" | "lost";
export type FinishReason = "station" | "target" | "overshoot" | "time";
export type TrainAction = "gas" | "brake";

/** Everything one run needs; the scene renders it read-only. */
export interface TrainRunState {
  levelNum: number;
  level: TrainLevelDef;
  speed: number;
  distance: number;
  targetDistance: number;
  time: number;
  timeLimit: number;
  startMoney: number;
  money: number;
  cost: number;
  earnings: Earnings | null;
  score: number;
  reason: string;
  cheated: boolean;
}

export interface TrainResult {
  level: number;
  name: string;
  won: boolean;
  reason: FinishReason;
  errorM: number;
  tolerance: number;
  money: number;
  targetMoney: number;
  timeSec: number;
  timeLimitSec: number;
  score: number;
  bestScore: number;
  best: boolean;
  endless: boolean;
  campaignComplete: boolean;
  cheated: boolean;
  earnings: Earnings | null;
}

export interface TrainSessionEvents {
  onHud?: () => void;
  onResult?: (result: TrainResult) => void;
}

export function freshProgress(): TrainProgress {
  return { schema: SCHEMA, unlocked: 1, bestByLevel: {}, bestScore: 0, clears: 0 };
}

function loadProgress(): TrainProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<TrainProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestByLevel ?? {})) {
      const id = Math.floor(Number(key));
      const money = Math.floor(Number(value));
      if (id >= 1 && id <= MAX_LEVEL && money > 0) bestByLevel[String(id)] = money;
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestByLevel,
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      clears: Math.max(0, Math.floor(Number(raw.clears) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: TrainProgress): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: SCHEMA,
        unlocked: clampLevel(progress.unlocked),
        bestByLevel: progress.bestByLevel,
        bestScore: Math.max(0, Math.floor(progress.bestScore)),
        clears: Math.max(0, Math.floor(progress.clears)),
      }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export function createRunState(level: TrainLevelDef, levelNum: number): TrainRunState {
  return {
    levelNum,
    level,
    speed: 0,
    distance: 0,
    targetDistance: level.distance,
    time: 0,
    timeLimit: level.timeLimitSec || 0,
    startMoney: level.startMoney || 0,
    money: level.startMoney || 0,
    cost: 0,
    earnings: null,
    score: 0,
    reason: "",
    cheated: false,
  };
}

export class TrainSession {
  levelIndex: number;
  level: TrainLevelDef;
  phase: RunPhase = "playing";
  state: TrainRunState;

  private progress: TrainProgress;
  private readonly events: TrainSessionEvents;

  constructor(events: TrainSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    // createRunState never emits: the scene's session field is not assigned yet.
    this.state = createRunState(this.level, this.levelIndex);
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

  /** Balance the HUD shows while driving: the result if the train stopped now. */
  get projectedBalance(): number {
    const state = this.state;
    return projectedBalance(this.level, state.distance, state.time, state.startMoney);
  }

  /* ------------------------------ lifecycle ------------------------------ */

  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = createRunState(this.level, this.levelIndex);
    this.phase = "playing";
    this.events.onHud?.();
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
  }

  /** Loads any level for practice; the run never saves progress. */
  cheatGoTo(index: number): void {
    this.load(index);
    this.state.cheated = true;
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  /* ------------------------------- actions ------------------------------- */

  /** One gas/brake press. Returns false when the run is already over. */
  applyAction(action: TrainAction): boolean {
    if (this.phase !== "playing") return false;
    if (action === "gas") this.state.speed = gasSpeed(this.level, this.state.speed);
    else this.state.speed = brakeSpeed(this.level, this.state.speed);
    this.events.onHud?.();
    return true;
  }

  /** Legacy cheat: +30 seconds on the clock (never below 30). */
  addTimeCheat(): void {
    if (this.phase !== "playing") return;
    this.state.timeLimit = Math.max(30, (this.state.timeLimit || 0) + 30);
    this.state.cheated = true;
    this.events.onHud?.();
  }

  /** Legacy cheat: +Rp500 on the starting balance. */
  addMoneyCheat(): void {
    if (this.phase !== "playing") return;
    this.state.startMoney += 500;
    this.state.money += 500;
    this.state.cheated = true;
    this.events.onHud?.();
  }

  /* ----------------------------- simulation ------------------------------ */

  /** One frame of driving; dt is in seconds (clamped like the legacy loop). */
  advance(dt: number): void {
    if (this.phase !== "playing") return;
    const step = clamp(dt, 0, 0.1);
    if (step <= 0) return;
    const state = this.state;
    const tick = advanceTrain(
      this.level,
      { speed: state.speed, distance: state.distance, time: state.time },
      step,
    );
    state.speed = tick.motion.speed;
    state.distance = tick.motion.distance;
    state.time = tick.motion.time;
    state.cost = operatingCost(state.time, state.distance, this.level);
    state.money = Math.round(state.startMoney - state.cost);

    if (tick.outcome === "timeout") {
      this.finish(false, "time", "Waktu habis sebelum kereta berhenti di stasiun.");
      return;
    }
    if (tick.outcome === "overshoot") {
      const detail =
        state.speed < STOP_SPEED && tick.errorM > 0
          ? `Berhenti ${Math.round(tick.errorM)} m melewati peron.`
          : "Kereta melewati stasiun.";
      this.finish(false, "overshoot", detail);
      return;
    }
    if (tick.outcome === "stopped") this.settleStop(tick.errorM);
  }

  /* ------------------------------- internals ----------------------------- */

  private settleStop(errorM: number): void {
    const evaluation = evaluateStop(this.level, errorM, this.state.time);
    this.state.earnings = evaluation.earnings;
    this.state.money = evaluation.money;
    this.state.score = evaluation.score;
    if (this.level.targetMoney > 0 && this.state.money < this.level.targetMoney) {
      this.finish(
        false,
        "target",
        `Target uang belum tercapai: ${this.state.money} dari ${this.level.targetMoney}.`,
      );
      return;
    }
    this.finish(true, "station", `Berhenti ${Math.abs(Math.round(errorM))} m dari pusat peron.`);
  }

  private finish(won: boolean, reason: FinishReason, detail: string): void {
    if (this.phase !== "playing") return;
    this.phase = won ? "won" : "lost";
    this.state.reason = detail;

    let best = false;
    if (won && !this.state.cheated) {
      const cleared = this.levelIndex;
      const previousBest = this.progress.bestByLevel[String(cleared)] ?? 0;
      best = this.state.money > previousBest || this.state.score > this.progress.bestScore;
      this.progress = {
        schema: SCHEMA,
        unlocked: Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, cleared + 1)),
        bestByLevel: { ...this.progress.bestByLevel, [String(cleared)]: Math.max(previousBest, this.state.money) },
        bestScore: Math.max(this.progress.bestScore, this.state.score),
        clears: this.progress.clears + 1,
      };
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      reason,
      errorM: this.state.distance - this.state.targetDistance,
      tolerance: Math.max(10, this.level.platformHalfWidth || 50),
      money: this.state.money,
      targetMoney: this.level.targetMoney,
      timeSec: this.state.time,
      timeLimitSec: this.state.timeLimit,
      score: this.state.score,
      bestScore: this.progress.bestScore,
      best,
      endless: this.endless,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      cheated: this.state.cheated,
      earnings: this.state.earnings,
    });
  }
}
