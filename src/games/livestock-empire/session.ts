/*
 * Livestock Empire campaign state: the running level, barn economy and
 * campaign progress. Pure TypeScript (no Phaser), so the tycoon loop can be
 * driven headlessly by tests.
 */
import {
  CAMPAIGN_MAX,
  LIVESTOCK_IDS,
  applyAction,
  checkTarget,
  clamp,
  makeLivestockState,
  type LivestockAction,
  type LivestockLevel,
  type LivestockState,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.livestock-empire";
const SCHEMA = 1;
const MAX_LEVEL = CAMPAIGN_MAX + 9999;

export type LivestockCheatId = "money" | "feed" | "mature" | "win";

interface Progress {
  schema: number;
  unlocked: number;
  bestByLevel: Record<string, number>;
}

export interface LivestockResultInfo {
  level: number;
  won: boolean;
  money: number;
  target: number;
  day: number;
  dayLimit: number;
  best: number | null;
  newBest: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface LivestockSessionEvents {
  onHud?: () => void;
  onResult?: (info: LivestockResultInfo) => void;
}

export class LivestockSession {
  levelIndex: number;
  level: LivestockLevel;
  state: LivestockState;
  cheated = false;

  private progress: Progress;
  private reported = false;
  private readonly events: LivestockSessionEvents;

  constructor(events: LivestockSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clamp(this.progress.unlocked, 1, MAX_LEVEL);
    this.level = levelConfig(this.levelIndex);
    // No HUD/result events here: the scene attaches after construction.
    this.state = makeLivestockState(this.level);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_MAX;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get best(): number | null {
    const value = this.progress.bestByLevel[String(this.levelIndex)];
    return value !== undefined && Number.isFinite(value) ? value : null;
  }

  get levelLabel(): string {
    return this.endless ? `Endless ${this.levelIndex}` : `Level ${this.levelIndex}/${CAMPAIGN_MAX}`;
  }

  start(index: number): void {
    this.levelIndex = clamp(Math.floor(index), 1, MAX_LEVEL);
    this.level = levelConfig(this.levelIndex);
    this.state = makeLivestockState(this.level);
    this.cheated = false;
    this.reported = false;
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  prev(): void {
    this.start(this.levelIndex - 1);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never records a best or unlock. */
  cheatJump(index: number): void {
    this.start(index);
    this.cheated = true;
    this.events.onHud?.();
  }

  /** Runs one barn action; settles the level when it ends. */
  act(action: LivestockAction): void {
    if (this.reported) return;
    applyAction(this.state, action);
    if (this.state.phase !== "play") this.settle();
    else this.events.onHud?.();
  }

  applyCheat(id: LivestockCheatId): void {
    if (this.reported) return;
    const state = this.state;
    if (id === "money") {
      state.money += 1000;
      this.cheated = true;
      checkTarget(state);
    } else if (id === "feed") {
      state.feed += 100;
      this.cheated = true;
    } else if (id === "mature") {
      for (const type of LIVESTOCK_IDS) {
        if (state.livestock[type] > 0) state.maturity[type] = 100;
      }
      this.cheated = true;
    } else if (id === "win") {
      state.money = Math.max(state.money, state.targetMoney);
      this.cheated = true;
      checkTarget(state);
    }
    if (state.phase !== "play") this.settle();
    else this.events.onHud?.();
  }

  private settle(): void {
    if (this.reported) return;
    this.reported = true;
    const state = this.state;
    const won = state.phase === "won";
    let newBest = false;
    if (won && !this.cheated) {
      const key = String(this.levelIndex);
      const money = Math.round(state.money);
      const previous = this.progress.bestByLevel[key];
      if (previous === undefined || money > previous) {
        this.progress.bestByLevel[key] = money;
        newBest = true;
      }
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
    }
    saveProgress(this.progress);
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won,
      money: state.money,
      target: state.targetMoney,
      day: state.day,
      dayLimit: state.dayLimit,
      best: this.best,
      newBest,
      endless: this.endless,
      cheated: this.cheated,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestByLevel: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestByLevel ?? {})) {
      const money = Number(value);
      if (Number.isFinite(money) && money > 0) bestByLevel[key] = Math.round(money);
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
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
