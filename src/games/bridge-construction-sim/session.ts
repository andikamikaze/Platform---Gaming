/*
 * Bridge Construction Simulator campaign state: current level, bridge,
 * clock, budget score and saved progress. Rules and physics live in logic.ts.
 */
import {
  MAX_LEVEL,
  addBeam,
  clearBoard,
  clickNode,
  getInitialState,
  startTest,
  updatePhysics,
  warrenTruss,
  type BridgeState,
  type ClickResult,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type BridgeLevel } from "./levels";

const STORAGE_KEY = "gamespace.v2.bridge-construction-sim";
const SCHEMA = 1;

export interface BridgeProgress {
  schema: number;
  unlocked: number;
  best: Record<string, number>;
}

export interface BridgeResult {
  level: number;
  won: boolean;
  /** Remaining budget, the legacy score. */
  budget: number;
  beams: number;
  timeSec: number;
  best: boolean;
  cheated: boolean;
}

export interface BridgeSessionEvents {
  onHud?: () => void;
  onResult?: (result: BridgeResult) => void;
}

/** "12/100" inside the campaign, "Endless 101" after it. */
export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index}` : `${index}/${CAMPAIGN_LEVELS}`;
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  return `${minutes}:${String(safe % 60).padStart(2, "0")}`;
}

export class BridgeSession {
  levelIndex = 1;
  level: BridgeLevel;
  state: BridgeState;

  private progress: BridgeProgress;
  private readonly events: BridgeSessionEvents;
  private readonly now: () => number;
  private startedAt: number;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private endedAt: number | null = null;
  private lastTimeSec = -1;
  private cheated = false;
  private resultSent = false;

  constructor(events: BridgeSessionEvents = {}, now: () => number = () => Date.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    this.state = getInitialState(this.level);
    this.startedAt = now();
  }

  get best(): number {
    return this.progress.best[String(this.levelIndex)] ?? 0;
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get over(): boolean {
    return this.state.phase === "won" || this.state.phase === "lost";
  }

  load(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index) || 1));
    this.level = levelConfig(this.levelIndex);
    this.state = getInitialState(this.level);
    this.startedAt = this.now();
    this.elapsedMs = 0;
    this.pausedAt = null;
    this.endedAt = null;
    this.lastTimeSec = -1;
    this.cheated = false;
    this.resultSent = false;
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
  }

  tick(): void {
    if (this.endedAt !== null || this.pausedAt !== null) return;
    this.elapsedMs = Math.max(0, this.now() - this.startedAt);
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  pause(paused: boolean): void {
    if (paused) {
      if (this.pausedAt === null) this.pausedAt = this.now();
      return;
    }
    if (this.pausedAt === null) return;
    if (this.endedAt === null) this.startedAt += this.now() - this.pausedAt;
    this.pausedAt = null;
  }

  /** Node click in canvas coordinates; only the building phase reacts. */
  click(x: number, y: number): ClickResult {
    return clickNode(this.state, x, y);
  }

  test(): boolean {
    return startTest(this.state);
  }

  /** One physics frame; finishes the level when the simulation ends. */
  step(): void {
    if (this.state.phase !== "testing") return;
    updatePhysics(this.state);
    if (this.over) this.finish();
  }

  /** Legacy "clear": fresh nodes, no beams, full budget, building phase. */
  clear(): void {
    clearBoard(this.state, this.level);
    this.endedAt = null;
    this.resultSent = false;
  }

  cheatBudget(amount: number): void {
    this.cheated = true;
    this.state.budget += Math.max(0, Math.floor(amount));
    this.events.onHud?.();
  }

  /** Builds the reference Warren truss with the player's budget. */
  cheatAutoBuild(): void {
    this.cheated = true;
    if (this.state.phase !== "building") {
      clearBoard(this.state, this.level);
      this.endedAt = null;
      this.resultSent = false;
    }
    for (const [n1, n2] of warrenTruss(this.state.cols)) addBeam(this.state, n1, n2);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or a best. */
  cheatLoad(index: number): void {
    this.load(index);
    this.cheated = true;
  }

  cheatSkip(): void {
    this.cheatLoad(this.levelIndex + 1);
  }

  private finish(): void {
    if (this.resultSent || !this.over) return;
    this.resultSent = true;
    this.endedAt = this.now();
    this.elapsedMs = Math.max(0, this.endedAt - this.startedAt);

    const won = this.state.phase === "won";
    const previousBest = this.best;
    let best = false;
    if (won && !this.cheated) {
      this.progress.best[String(this.levelIndex)] = Math.max(previousBest, this.state.budget);
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(MAX_LEVEL, this.levelIndex + 1),
      );
      saveProgress(this.progress);
      best = this.state.budget > previousBest;
    }

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won,
      budget: this.state.budget,
      beams: this.state.beams.length,
      timeSec: this.timeSec,
      best,
      cheated: this.cheated,
    });
  }
}

function freshProgress(): BridgeProgress {
  return { schema: SCHEMA, unlocked: 1, best: {} };
}

function loadProgress(): BridgeProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<BridgeProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      const level = Math.floor(Number(key));
      const score = Math.floor(Number(value));
      if (level >= 1 && score >= 0) best[String(level)] = score;
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      best,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: BridgeProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
