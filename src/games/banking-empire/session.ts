/*
 * Banking Empire campaign session: the running level, day actions, saved
 * campaign progress and best wealth per level.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "bankingEmpireCampaignV1" key is intentionally ignored.
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  advanceDay,
  changeInterest as changeInterestAction,
  checkOutcome,
  createBankState,
  openBranch as openBranchAction,
  runMarketing as runMarketingAction,
  type BankState,
  type BankingLevel,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.banking-empire";
const SCHEMA = 1;
const MAX_LEVEL = 100_000;

export type CheatKind = "money" | "reputation" | "win";
export type BankEndReason = "target" | "bankrupt" | "deadline" | "cheat";

interface Progress {
  schema: number;
  unlocked: number;
  cleared: number;
  bestByLevel: Record<string, number>;
}

export interface BankingResult {
  level: number;
  levelName: string;
  won: boolean;
  reason: BankEndReason;
  money: number;
  target: number;
  day: number;
  dayLimit: number;
  branches: number;
  customers: number;
  reputation: number;
  best: number | null;
  bestNew: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface BankingSessionEvents {
  onHud?: () => void;
  onResult?: (result: BankingResult) => void;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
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
        const best = Number(value);
        if (Number.isFinite(best) && best >= 0) bestByLevel[key] = Math.floor(best);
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

export class BankingEmpireSession {
  levelIndex = 1;
  level: BankingLevel;
  state: BankState;
  paused = false;

  private progress: Progress;
  private ended = false;
  private cheated = false;
  private lastWon = false;
  private readonly events: BankingSessionEvents;

  constructor(events: BankingSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // No HUD/result events here: the scene attaches after construction.
    this.levelIndex = clampLevel(this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.state = createBankState(this.level);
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

  get over(): boolean {
    return this.ended;
  }

  get won(): boolean {
    return this.lastWon;
  }

  get cheatedThisLevel(): boolean {
    return this.cheated;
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
    this.state = createBankState(this.level);
    this.ended = false;
    this.cheated = false;
    this.lastWon = false;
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

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.start(index);
    this.cheated = true;
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  openBranch(): boolean {
    if (!this.canAct()) return false;
    const result = openBranchAction(this.state);
    this.state = result.state;
    this.events.onHud?.();
    return result.ok;
  }

  adjustInterest(delta: number): boolean {
    if (!this.canAct()) return false;
    const result = changeInterestAction(this.state, delta);
    this.state = result.state;
    this.events.onHud?.();
    return result.ok;
  }

  marketing(): boolean {
    if (!this.canAct()) return false;
    const result = runMarketingAction(this.state);
    this.state = result.state;
    this.events.onHud?.();
    return result.ok;
  }

  nextDay(): void {
    if (!this.canAct()) return;
    const result = advanceDay(this.state, this.level);
    this.state = result.state;
    this.events.onHud?.();
    const outcome = checkOutcome(this.state, this.level);
    if (outcome === "won") this.finish(true, "target");
    else if (outcome === "lost") {
      this.finish(false, this.state.money <= 0 ? "bankrupt" : "deadline");
    }
  }

  cheat(kind: CheatKind): void {
    if (this.ended) return;
    this.cheated = true;
    if (kind === "money") {
      this.state.money += Math.max(1_000_000, Math.round(this.level.targetMoney * 0.25));
    } else if (kind === "reputation") {
      this.state.reputation = 100;
    } else {
      this.state.money = Math.max(this.state.money, this.level.targetMoney);
      this.finish(true, "cheat");
      return;
    }
    this.events.onHud?.();
  }

  private finish(won: boolean, reason: BankEndReason): void {
    if (this.ended) return;
    this.ended = true;
    this.lastWon = won;
    let bestNew = false;
    if (won && !this.cheated) {
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
      this.progress.cleared = Math.max(this.progress.cleared, this.levelIndex);
      const key = String(this.levelIndex);
      const previous = this.progress.bestByLevel[key] ?? 0;
      const wealth = Math.max(0, Math.floor(this.state.money));
      if (wealth > previous) {
        this.progress.bestByLevel[key] = wealth;
        bestNew = true;
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      levelName: this.level.name,
      won,
      reason,
      money: Math.floor(this.state.money),
      target: this.level.targetMoney,
      day: Math.min(this.state.day, this.level.dayLimit),
      dayLimit: this.level.dayLimit,
      branches: this.state.branches,
      customers: this.state.customers,
      reputation: this.state.reputation,
      best: this.best,
      bestNew,
      cheated: this.cheated,
      endless: this.endless,
    });
  }
}

export { STORAGE_KEY };
