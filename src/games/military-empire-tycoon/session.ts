/*
 * Military Empire campaign session: level lifecycle, the real-time clock
 * accumulator and saved progress. Rules live in logic.ts.
 *
 * Progress uses the gamespace.v2 namespace; the legacy militaryEmpire* keys
 * are intentionally ignored.
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  applyCampaignAction,
  computeScore,
  createCampaignState,
  stepCampaignSecond,
  type BuildingKey,
  type CampaignAction,
  type CampaignReason,
  type CampaignState,
  type MilitaryLevel,
} from "./logic";

export const STORAGE_KEY = "gamespace.v2.military-empire-tycoon";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

export type CheatId = "freeze" | "money" | "time" | "win";

export interface MilitaryBest {
  money: number;
  score: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestByLevel: Record<string, MilitaryBest>;
}

export interface MilitaryResult {
  level: number;
  levelName: string;
  won: boolean;
  reason: CampaignReason;
  money: number;
  target: number;
  timeLeft: number;
  rivalMoney: number;
  score: number;
  best: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface MilitarySessionEvents {
  onHud?: () => void;
  onEnd?: (result: MilitaryResult) => void;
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
    const bestByLevel: Record<string, MilitaryBest> = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [key, entry] of Object.entries(raw.bestByLevel)) {
        if (!entry || typeof entry !== "object") continue;
        const value = entry as Partial<MilitaryBest>;
        bestByLevel[key] = {
          money: Math.max(0, Math.floor(Number(value.money) || 0)),
          score: Math.max(0, Math.floor(Number(value.score) || 0)),
        };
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

export class MilitarySession {
  levelIndex = 1;
  state: CampaignState;
  paused = false;

  private progress: Progress;
  private acc = 0;
  private ended = false;
  private readonly events: MilitarySessionEvents;

  constructor(events: MilitarySessionEvents = {}, options: { level?: number } = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(options.level ?? this.progress.unlocked);
    // No HUD/end events here: the scene attaches after construction.
    this.state = createCampaignState(levelConfig(this.levelIndex));
  }

  get level(): MilitaryLevel {
    return this.state.def;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get best(): MilitaryBest | null {
    return this.progress.bestByLevel[String(this.levelIndex)] ?? null;
  }

  get canAct(): boolean {
    return !this.paused && !this.state.over;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.acc = 0;
    this.ended = false;
    this.paused = false;
    this.state = createCampaignState(levelConfig(this.levelIndex));
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  /** Loads any level for practice; progress, best and unlocks are never saved. */
  cheatJump(index: number): void {
    this.start(index);
    this.state.cheated = true;
    this.events.onHud?.();
  }

  /** Real-time clock: accumulates milliseconds and steps whole seconds. */
  tick(dtMs: number): void {
    if (this.paused || this.state.over) return;
    this.acc += Math.min(Math.max(0, dtMs), 2000) / 1000;
    let stepped = false;
    let guard = 0;
    while (this.acc >= 1 && guard < 5) {
      this.acc -= 1;
      guard += 1;
      if (!this.state.freeze) stepCampaignSecond(this.state);
      stepped = true;
      if (this.state.over) break;
    }
    if (stepped) this.events.onHud?.();
    if (this.state.over) this.finish();
  }

  collectTax(): boolean {
    return this.apply({ type: "collect_bonus" });
  }

  build(kind: BuildingKey): boolean {
    return this.apply({ type: "build", building: kind });
  }

  cheat(id: CheatId): void {
    if (this.state.over) return;
    const state = this.state;
    state.cheated = true;
    if (id === "money") state.resources.money += 500;
    else if (id === "time") state.bonusTime += 30;
    else if (id === "freeze") state.freeze = !state.freeze;
    else if (id === "win") {
      state.resources.money = Math.max(state.resources.money, state.def.targetMoney);
      state.over = true;
      state.won = true;
      state.reason = "cheat";
    }
    state.score = computeScore(state.resources, state.buildings);
    this.events.onHud?.();
    if (state.over) this.finish();
  }

  private apply(action: CampaignAction): boolean {
    if (!this.canAct) return false;
    if (!applyCampaignAction(this.state, action)) return false;
    this.events.onHud?.();
    if (this.state.over) this.finish();
    return true;
  }

  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    this.state.resultShown = true;
    const state = this.state;
    const money = Math.floor(state.resources.money);
    let best = false;
    if (state.won && !state.cheated) {
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
      const key = String(this.levelIndex);
      const previous = this.progress.bestByLevel[key];
      best = !previous || money > previous.money || state.score > previous.score;
      this.progress.bestByLevel[key] = {
        money: Math.max(money, previous?.money ?? 0),
        score: Math.max(state.score, previous?.score ?? 0),
      };
      saveProgress(this.progress);
    }
    this.events.onEnd?.({
      level: this.levelIndex,
      levelName: state.def.name,
      won: state.won,
      reason: state.reason,
      money,
      target: state.def.targetMoney,
      timeLeft: state.timeLeft,
      rivalMoney: Math.floor(state.rivalMoney),
      score: state.score,
      best,
      cheated: state.cheated,
      endless: this.endless,
    });
  }
}
