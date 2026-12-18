/*
 * Port Empire campaign session: the running level, saved campaign progress and
 * best money per level.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "portEmpireCampaignV1" key is intentionally ignored.
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  applyBuildAction,
  createInitialState,
  processDay,
  type PortLevel,
  type PortResult,
  type PortState,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.port-empire-tycoon";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

interface Progress {
  schema: number;
  unlocked: number;
  cleared: number;
  bestMoney: number;
  bestByLevel: Record<string, number>;
}

export type CheatKind = "money" | "reputation" | "win";

export interface PortSessionResult {
  level: number;
  levelName: string;
  won: boolean;
  result: PortResult;
  money: number;
  target: number;
  day: number;
  daysPlayed: number;
  dayLimit: number;
  rivalMoney: number;
  reputation: number;
  score: number;
  best: number | null;
  bestNew: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface PortSessionEvents {
  onHud?: () => void;
  onResult?: (result: PortSessionResult) => void;
}

export interface PortActOutcome {
  ok: boolean;
  message: string;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, cleared: 0, bestMoney: 0, bestByLevel: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [key, value] of Object.entries(raw.bestByLevel)) {
        const score = Number(value);
        if (Number.isFinite(score) && score >= 0) bestByLevel[key] = Math.floor(score);
      }
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      cleared: Math.max(0, Math.floor(Number(raw.cleared) || 0)),
      bestMoney: Math.max(0, Math.floor(Number(raw.bestMoney) || 0)),
      bestByLevel,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class PortEmpireSession {
  levelIndex = 1;
  level: PortLevel;
  state: PortState;
  paused = false;

  private progress: Progress;
  private ended = false;
  private readonly events: PortSessionEvents;

  constructor(events: PortSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // No HUD/result events here: the scene attaches after construction.
    this.levelIndex = clampLevel(this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.state = createInitialState(this.level);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get cleared(): number {
    return this.progress.cleared;
  }

  get bestMoney(): number {
    return this.progress.bestMoney;
  }

  get best(): number | null {
    const value = this.progress.bestByLevel[String(this.levelIndex)];
    return value !== undefined && Number.isFinite(value) ? value : null;
  }

  get cheated(): boolean {
    return this.state.cheated;
  }

  get over(): boolean {
    return this.state.gameOver;
  }

  canAct(): boolean {
    return !this.paused && !this.state.gameOver;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = createInitialState(this.level);
    this.ended = false;
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  prev(): void {
    this.start(this.levelIndex - 1);
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatLoad(index: number): void {
    this.start(index);
    this.state.cheated = true;
  }

  /** Build a crane/warehouse or resolve one day. */
  act(action: string): PortActOutcome {
    if (!this.canAct()) {
      return { ok: false, message: this.paused ? "Paused." : "The level is over." };
    }
    if (action === "next_day") {
      processDay(this.state);
    } else if (action !== "build_crane" && action !== "build_warehouse") {
      return { ok: false, message: "Unknown action." };
    } else if (!applyBuildAction(this.state, action)) {
      this.events.onHud?.();
      return { ok: false, message: "Not enough money for that build." };
    }
    this.events.onHud?.();
    if (this.state.gameOver) this.settle();
    return { ok: true, message: "" };
  }

  cheat(kind: CheatKind): void {
    if (this.state.gameOver) return;
    this.state.cheated = true;
    if (kind === "money") {
      this.state.money += 1000;
    } else if (kind === "reputation") {
      this.state.reputation = Math.max(this.state.reputation, 100);
    } else if (kind === "win") {
      this.state.money = Math.max(this.state.money, this.state.targetMoney);
      this.state.gameOver = true;
      this.state.result = "won";
      this.state.message = "Target reached with a cheat.";
    }
    this.events.onHud?.();
    if (this.state.gameOver) this.settle();
  }

  private settle(): void {
    if (this.ended) return;
    this.ended = true;
    const state = this.state;
    const won = state.result === "won";
    let bestNew = false;
    if (won && !state.cheated) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(MAX_LEVEL, this.levelIndex + 1),
      );
      this.progress.cleared = Math.max(this.progress.cleared, Math.min(MAX_LEVEL, this.levelIndex));
      this.progress.bestMoney = Math.max(this.progress.bestMoney, Math.floor(state.money));
      const key = String(this.levelIndex);
      const previous = this.progress.bestByLevel[key] ?? 0;
      if (state.money > previous) {
        this.progress.bestByLevel[key] = Math.floor(state.money);
        bestNew = true;
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      levelName: this.level.name,
      won,
      result: state.result ?? (won ? "won" : "timeout"),
      money: Math.floor(state.money),
      target: this.level.targetMoney,
      day: state.day,
      daysPlayed: state.daysPlayed,
      dayLimit: this.level.dayLimit,
      rivalMoney: state.rivalMoney,
      reputation: state.reputation,
      score: Math.floor(state.money),
      best: this.best,
      bestNew,
      cheated: state.cheated,
      endless: this.endless,
    });
  }
}

export { STORAGE_KEY };
