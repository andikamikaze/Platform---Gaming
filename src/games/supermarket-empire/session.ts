/*
 * Supermarket Empire campaign session: level lifecycle, saved progress,
 * best money and run results. Rules live in logic.ts, rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "supermarketEmpireCampaignV1" and "supermarketEmpireBestMoney" keys are
 * intentionally ignored.
 */
import {
  applyActionToState,
  createCampaignState,
  mulberry32,
  stepSimulation,
  type SupermarketAction,
  type SupermarketState,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.supermarket-empire";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

interface Progress {
  schema: number;
  unlocked: number;
  last: number;
  bestMoney: number;
}

export interface SupermarketResult {
  level: number;
  levelName: string;
  won: boolean;
  endless: boolean;
  money: number;
  targetMoney: number;
  day: number;
  dayLimit: number;
  served: number;
  gross: number;
  best: boolean;
  bestMoney: number;
}

export interface SupermarketSessionEvents {
  onHud?: () => void;
  onEnd?: (result: SupermarketResult) => void;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, last: 1, bestMoney: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const unlocked = clampLevel(Number(raw.unlocked) || 1);
    return {
      schema: SCHEMA,
      unlocked,
      last: clampLevel(Number(raw.last) || unlocked),
      bestMoney: Math.max(0, Math.floor(Number(raw.bestMoney) || 0)),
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

/** Deterministic customer stream per level, so a restart replays the same day. */
function seedFor(level: number): () => number {
  return mulberry32(((level * 2654435761) ^ 0x9e3779b9) >>> 0);
}

export class SupermarketSession {
  levelIndex = 1;
  state: SupermarketState;
  paused = false;

  private progress: Progress;
  private rng: () => number;
  private ended = false;
  private practice = false;
  private readonly events: SupermarketSessionEvents;

  constructor(events: SupermarketSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.last || this.progress.unlocked);
    this.state = createCampaignState(levelConfig(this.levelIndex));
    this.rng = seedFor(this.levelIndex);
  }

  get level() {
    return levelConfig(this.levelIndex);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get bestMoney(): number {
    return this.progress.bestMoney;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.ended = false;
    this.paused = false;
    this.practice = false;
    this.state = createCampaignState(this.level);
    this.rng = seedFor(this.levelIndex);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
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

  /** Advances one simulation tick. */
  tick(): void {
    if (this.paused || this.ended || this.state.result) return;
    stepSimulation(this.state, this.level, this.rng);
    this.events.onHud?.();
    if (this.state.result) this.settle();
  }

  /** Applies a shop action; a purchase can immediately reach the target. */
  apply(action: SupermarketAction): boolean {
    if (this.paused || this.state.result) return false;
    const applied = applyActionToState(this.state, this.level, action);
    if (applied && this.state.money >= this.level.targetMoney) this.state.result = "won";
    this.events.onHud?.();
    if (this.state.result) this.settle();
    return applied;
  }

  private settle(): void {
    if (this.ended) return;
    this.ended = true;
    const state = this.state;
    const won = state.result === "won";
    let best = false;
    if (won && !this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
      this.progress.last = Math.max(this.progress.last, Math.min(MAX_LEVEL, this.levelIndex + 1));
      if (state.money > this.progress.bestMoney) {
        this.progress.bestMoney = Math.floor(state.money);
        best = true;
      }
      saveProgress(this.progress);
    }
    this.events.onEnd?.({
      level: this.levelIndex,
      levelName: state.levelName,
      won,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
      money: Math.floor(state.money),
      targetMoney: this.level.targetMoney,
      day: Math.min(state.day, this.level.dayLimit),
      dayLimit: this.level.dayLimit,
      served: state.served,
      gross: Math.floor(state.gross),
      best,
      bestMoney: this.progress.bestMoney,
    });
  }
}

export { STORAGE_KEY };
