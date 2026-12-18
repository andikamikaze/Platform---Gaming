/*
 * Airport Empire campaign session: the running level, the one-second clock,
 * saved campaign progress and best cash per level.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "airportEmpireCampaignV1" key is intentionally ignored.
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  applyEconomyAction,
  createLevelState,
  stepCampaignSecond,
  type AirportLevel,
  type EmpireState,
  type EndReason,
  type EconomyAction,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.airport-empire";
const SCHEMA = 1;
const MAX_LEVEL = 100000;

interface Progress {
  schema: number;
  unlocked: number;
  bestByLevel: Record<string, number>;
}

export type CheatKind = "freeze" | "money" | "time" | "win";

export interface AirportResult {
  level: number;
  levelName: string;
  won: boolean;
  reason: EndReason;
  money: number;
  target: number;
  timeLeft: number;
  rivalMoney: number;
  score: number;
  best: number | null;
  bestNew: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface AirportSessionEvents {
  onHud?: () => void;
  onResult?: (result: AirportResult) => void;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestByLevel: {} };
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

export class AirportEmpireSession {
  levelIndex = 1;
  level: AirportLevel;
  state: EmpireState;
  paused = false;

  private progress: Progress;
  private ended = false;
  private acc = 0;
  private readonly events: AirportSessionEvents;

  constructor(events: AirportSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // No HUD/result events here: the scene attaches after construction.
    this.levelIndex = clampLevel(this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.state = createLevelState(this.level);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get best(): number | null {
    const value = this.progress.bestByLevel[String(this.levelIndex)];
    return value !== undefined && Number.isFinite(value) ? value : null;
  }

  get cheated(): boolean {
    return this.state.cheated;
  }

  get over(): boolean {
    return this.state.over;
  }

  canAct(): boolean {
    return !this.paused && !this.state.over;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = createLevelState(this.level);
    this.ended = false;
    this.acc = 0;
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

  /** Loads any level for practice; the run never saves progress or best cash. */
  cheatJump(index: number): void {
    this.start(index);
    this.state.cheated = true;
  }

  /** Advances the campaign clock by `dtMs`, stepping whole seconds. */
  tick(dtMs: number): void {
    if (this.ended || this.state.over) return;
    this.acc += Math.min(2000, Math.max(0, dtMs));
    let steps = 0;
    while (this.acc >= 1000 && steps < 5 && !this.state.over) {
      this.acc -= 1000;
      steps += 1;
      if (!this.state.freeze) stepCampaignSecond(this.state);
    }
    if (steps > 0) {
      this.events.onHud?.();
      if (this.state.over) this.settle();
    }
  }

  /** Build/upgrade or cash in passengers. False when the action was rejected. */
  act(action: EconomyAction): boolean {
    if (!this.canAct()) return false;
    const ok = applyEconomyAction(this.state, action, this.state.def);
    if (ok && this.state.money >= this.state.def.targetMoney) {
      this.state.over = true;
      this.state.won = true;
      this.state.reason = "target";
    }
    this.events.onHud?.();
    if (this.state.over) this.settle();
    return ok;
  }

  cheat(kind: CheatKind): void {
    if (this.state.over) return;
    this.state.cheated = true;
    if (kind === "money") this.state.money += 500;
    else if (kind === "time") this.state.bonusTime += 30;
    else if (kind === "freeze") this.state.freeze = !this.state.freeze;
    else if (kind === "win") {
      this.state.money = Math.max(this.state.money, this.state.def.targetMoney);
      this.state.over = true;
      this.state.won = true;
      this.state.reason = "cheat";
    }
    this.events.onHud?.();
    if (this.state.over) this.settle();
  }

  private settle(): void {
    if (this.ended) return;
    this.ended = true;
    const state = this.state;
    const won = state.won;
    let bestNew = false;
    if (won && !state.cheated) {
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
      const key = String(this.levelIndex);
      const previous = this.progress.bestByLevel[key] ?? 0;
      const score = Math.floor(state.money);
      if (score > previous) {
        this.progress.bestByLevel[key] = score;
        bestNew = true;
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      levelName: this.level.name,
      won,
      reason: state.reason || (won ? "target" : "time"),
      money: Math.floor(state.money),
      target: this.level.targetMoney,
      timeLeft: state.timeLeft,
      rivalMoney: state.rivalMoney,
      score: Math.floor(state.money),
      best: this.best,
      bestNew,
      cheated: state.cheated,
      endless: this.endless,
    });
  }
}

export { STORAGE_KEY };
