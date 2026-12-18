/*
 * Truck Empire Tycoon campaign session: the running level, saved campaign
 * progress and best money per level. Rules live in logic.ts, rendering in
 * scene.ts, and this class wraps them with progress + result events.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "truckEmpireCampaignV1" key is intentionally ignored.
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  ENDLESS_CAP,
  applyAction,
  checkEnd,
  createInitialState,
  grantTruck,
  type LevelEnd,
  type TruckAction,
  type TruckEmpireLevel,
  type TruckEmpireState,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.truck-empire-tycoon";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestMoney: number;
  bestByLevel: Record<string, number>;
}

export type CheatKind = "money" | "truck";

export interface TruckEmpireResult {
  level: number;
  levelName: string;
  won: boolean;
  endless: boolean;
  money: number;
  target: number;
  day: number;
  dayLimit: number;
  fleet: number;
  bestMoney: number;
  bestNew: boolean;
  cheated: boolean;
}

export interface TruckEmpireSessionEvents {
  onHud?: () => void;
  onResult?: (result: TruckEmpireResult) => void;
}

export interface TruckActOutcome {
  ok: boolean;
  message: string;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(ENDLESS_CAP, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestMoney: 0, bestByLevel: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [key, value] of Object.entries(raw.bestByLevel)) {
        const money = Number(value);
        if (Number.isFinite(money) && money >= 0) bestByLevel[key] = Math.floor(money);
      }
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.min(ENDLESS_CAP, Math.floor(Number(raw.bestLevel) || 0))),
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

export class TruckEmpireSession {
  levelIndex = 1;
  level: TruckEmpireLevel;
  state: TruckEmpireState;
  paused = false;
  cheated = false;

  private progress: Progress;
  private ended = false;
  private readonly events: TruckEmpireSessionEvents;

  constructor(events: TruckEmpireSessionEvents = {}) {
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

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestMoney(): number {
    return this.progress.bestMoney;
  }

  get best(): number | null {
    const value = this.progress.bestByLevel[String(this.levelIndex)];
    return value !== undefined && Number.isFinite(value) ? value : null;
  }

  get over(): boolean {
    return this.ended;
  }

  canAct(): boolean {
    return !this.paused && !this.ended;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = createInitialState(this.level);
    this.ended = false;
    this.cheated = false;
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

  /** Runs one player action (buy, assign, upgrade or next day). */
  act(action: TruckAction): TruckActOutcome {
    if (!this.canAct()) {
      return { ok: false, message: this.paused ? "Paused." : "The level is over." };
    }
    const outcome = applyAction(this.state, this.level, action);
    const end = checkEnd(this.state, this.level);
    this.events.onHud?.();
    if (end) this.settle(end);
    return outcome;
  }

  cheat(kind: CheatKind): void {
    if (this.ended) return;
    this.cheated = true;
    if (kind === "money") {
      this.state.money += 1000;
      this.state.message = "Cheat: +$1000 (progres tidak disimpan)";
    } else {
      grantTruck(this.state);
      this.state.message = "Cheat: +1 truk (progres tidak disimpan)";
    }
    this.state.messageTimer = 2;
    this.events.onHud?.();
    const end = checkEnd(this.state, this.level);
    if (end) this.settle(end);
  }

  private settle(end: LevelEnd): void {
    if (this.ended) return;
    this.ended = true;
    const state = this.state;
    const won = end === "win";
    let bestNew = false;
    if (won && !this.cheated) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(ENDLESS_CAP, this.levelIndex + 1),
      );
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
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
      endless: this.endless,
      money: Math.floor(state.money),
      target: this.level.targetMoney,
      day: state.day,
      dayLimit: this.level.dayLimit,
      fleet: state.trucks.length,
      bestMoney: this.progress.bestMoney,
      bestNew,
      cheated: this.cheated,
    });
  }
}

export { STORAGE_KEY };
