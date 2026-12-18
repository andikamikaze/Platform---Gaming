/*
 * Mafia Empire campaign session: level lifecycle, saved progress, best metric
 * and match bookkeeping. Rules live in logic.ts, rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "mafiaEmpireCampaignV1" key is intentionally ignored.
 */
import {
  CAMPAIGN_TOTAL,
  CAMPAIGN_MAX,
  applyAction,
  makeInitialState,
  metricOf,
  netWorth,
  passiveIncome,
  rivalRate,
  suggestAction,
  type MafiaActionType,
  type MafiaCheat,
  type MafiaEndReason,
  type MafiaHint,
  type MafiaLevel,
  type MafiaObjective,
  type MafiaState,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.mafia-empire";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  cleared: number;
  bestByLevel: Record<string, number>;
}

export interface MafiaResult {
  level: number;
  levelName: string;
  endless: boolean;
  won: boolean;
  reason: MafiaEndReason;
  objective: MafiaObjective;
  metric: number;
  target: number;
  money: number;
  networth: number;
  thugs: number;
  influence: number;
  territories: number;
  rank: string;
  day: number;
  best: boolean;
  cheated: boolean;
}

export interface MafiaSessionEvents {
  onHud?: () => void;
  onEnd?: (result: MafiaResult) => void;
}

export interface MafiaActionResult {
  ok: boolean;
  message: string;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(CAMPAIGN_MAX, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, cleared: 0, bestByLevel: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [key, value] of Object.entries(raw.bestByLevel)) {
        const metric = Math.floor(Number(value) || 0);
        if (metric > 0) bestByLevel[key] = metric;
      }
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      cleared: Math.max(0, Math.floor(Number(raw.cleared) || 0)),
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

/** Live campaign match: territory state, rival clock, target and result. */
export class MafiaSession {
  levelIndex = 1;
  level: MafiaLevel;
  state: MafiaState;
  paused = false;
  remainingSec: number;
  rival = 0;
  over = false;
  won = false;
  cheated = false;

  private progress: Progress;
  private passiveAcc = 0;
  private reported = false;
  private readonly events: MafiaSessionEvents;

  constructor(events: MafiaSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.state = makeInitialState(this.level.startCapital);
    this.remainingSec = this.level.timeLimitSec;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_TOTAL;
  }

  get bestMetric(): number | null {
    return this.progress.bestByLevel[String(this.levelIndex)] ?? null;
  }

  get metric(): number {
    return metricOf(this.state, this.level.objective);
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = makeInitialState(this.level.startCapital);
    this.remainingSec = this.level.timeLimitSec;
    this.rival = 0;
    this.over = false;
    this.won = false;
    this.cheated = false;
    this.paused = false;
    this.passiveAcc = 0;
    this.reported = false;
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    if (!this.over || !this.won || this.cheated) return;
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never records progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.cheated = true;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /** Advances the clock, rival pressure and passive income by `dt` seconds. */
  tick(dt: number): void {
    if (this.paused || this.over || this.reported) return;
    const step = Math.max(0, Math.min(2, dt));
    if (step === 0) return;

    const displayedSecond = Math.ceil(this.remainingSec);
    const elapsed = this.level.timeLimitSec - this.remainingSec;
    this.rival = Math.min(1, this.rival + rivalRate(this.state, this.level, elapsed) * step);
    this.remainingSec = Math.max(0, this.remainingSec - step);

    const income = passiveIncome(this.state, this.level);
    this.passiveAcc += step;
    while (this.passiveAcc >= 1) {
      this.passiveAcc -= 1;
      if (income > 0) {
        this.state.money += income;
        this.state.day += 0.1;
      }
    }

    if (this.remainingSec <= 0) {
      this.finish(false, "time");
      return;
    }
    if (this.rival >= 1) {
      this.finish(false, "rival");
      return;
    }
    if (this.metric >= this.level.targetMoney) {
      this.finish(true, "target");
      return;
    }
    if (Math.ceil(this.remainingSec) !== displayedSecond) this.events.onHud?.();
  }

  perform(action: MafiaActionType): MafiaActionResult {
    if (this.paused) return { ok: false, message: "Paused." };
    if (this.over) return { ok: false, message: "The level is over." };
    if (!applyAction(this.state, action, this.level)) {
      return { ok: false, message: "Not enough money or influence." };
    }
    this.events.onHud?.();
    if (this.metric >= this.level.targetMoney) this.finish(true, "target");
    return { ok: true, message: "" };
  }

  cheat(kind: MafiaCheat): void {
    if (this.over) return;
    this.cheated = true;
    if (kind === "money") {
      this.state.money += 1000;
    } else if (kind === "time") {
      this.remainingSec += 30;
    } else if (kind === "win") {
      this.finish(true, "cheat");
      return;
    }
    this.events.onHud?.();
  }

  hint(): MafiaHint {
    return suggestAction(this.state, this.level, this.remainingSec, this.rival);
  }

  private finish(won: boolean, reason: MafiaEndReason): void {
    if (this.reported) return;
    this.reported = true;
    this.over = true;
    this.won = won;
    const metric = this.metric;
    let best = false;

    if (won && !this.cheated) {
      const key = String(this.levelIndex);
      const previous = this.progress.bestByLevel[key] ?? 0;
      this.progress.cleared = Math.max(this.progress.cleared, this.levelIndex);
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(CAMPAIGN_MAX, this.levelIndex + 1),
      );
      if (metric > previous) {
        this.progress.bestByLevel[key] = metric;
        best = true;
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onEnd?.({
      level: this.levelIndex,
      levelName: this.level.name,
      endless: this.endless,
      won,
      reason,
      objective: this.level.objective,
      metric,
      target: this.level.targetMoney,
      money: Math.floor(this.state.money),
      networth: netWorth(this.state),
      thugs: this.state.thugs,
      influence: this.state.influence,
      territories: this.state.territories,
      rank: this.state.rank,
      day: this.state.day,
      best,
      cheated: this.cheated,
    });
  }
}

export { STORAGE_KEY };
