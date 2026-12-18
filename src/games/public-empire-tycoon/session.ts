/*
 * Public Empire Tycoon campaign session: the running level, the 100 ms city
 * clock, saved campaign progress and best money per level.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "publicEmpireCampaignV1" / "publicTransportSimBest" keys are intentionally
 * ignored (the migration resets progress).
 */
import {
  SIM,
  createSim,
  levelSeed,
  mulberry32,
  simDispatch,
  simUpgrade,
  stepSim,
  type PublicEmpireLevel,
  type SimState,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.public-empire-tycoon";
const SCHEMA = 1;
const MAX_LEVEL = 100000;

interface Progress {
  schema: number;
  unlocked: number;
  cleared: number;
  bestByLevel: Record<string, number>;
}

export type CheatKind = "money" | "time" | "win";
export type EndReason = "target" | "time" | "reputation" | "cheat";

export interface PublicEmpireResult {
  level: number;
  levelName: string;
  won: boolean;
  reason: EndReason;
  money: number;
  target: number;
  timeLeft: number;
  buses: number;
  dispatched: number;
  upgrades: number;
  reputation: number;
  best: number | null;
  bestNew: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface PublicEmpireSessionEvents {
  onHud?: () => void;
  onResult?: (result: PublicEmpireResult) => void;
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
        const score = Number(value);
        if (Number.isFinite(score) && score >= 0) bestByLevel[key] = Math.floor(score);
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
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: SCHEMA,
        unlocked: clampLevel(progress.unlocked),
        cleared: Math.max(0, Math.floor(progress.cleared)),
        bestByLevel: progress.bestByLevel,
      }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class PublicEmpireSession {
  levelIndex = 1;
  level: PublicEmpireLevel;
  state: SimState;
  /** Remaining campaign time in 100 ms ticks. */
  ticksLeft = 0;
  over = false;
  won = false;
  reason: EndReason | "" = "";
  cheated = false;
  paused = false;

  private progress: Progress;
  private acc = 0;
  private readonly events: PublicEmpireSessionEvents;

  constructor(events: PublicEmpireSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // No HUD/result events here: the scene attaches after construction.
    this.levelIndex = clampLevel(this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.state = createSim(this.level, mulberry32(levelSeed(this.level.id)));
    this.ticksLeft = this.level.timeLimitSec * 10;
  }

  /* --------------------------------- getters -------------------------------- */

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get cleared(): number {
    return this.progress.cleared;
  }

  get best(): number | null {
    const value = this.progress.bestByLevel[String(this.levelIndex)];
    return value !== undefined && Number.isFinite(value) ? value : null;
  }

  get timeLeftSec(): number {
    return Math.max(0, this.ticksLeft / 10);
  }

  canAct(): boolean {
    return !this.paused && !this.over;
  }

  /* -------------------------------- lifecycle ------------------------------- */

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = createSim(this.level, mulberry32(levelSeed(this.level.id)));
    this.ticksLeft = this.level.timeLimitSec * 10;
    this.over = false;
    this.won = false;
    this.reason = "";
    this.cheated = false;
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

  /** Loads any level for practice; results never change saved progress. */
  cheatLoad(index: number): void {
    this.start(index);
    this.cheated = true;
  }

  /* ------------------------------- simulation ------------------------------- */

  /** Advances the city clock by `dtMs`, stepping whole 100 ms ticks. */
  tick(dtMs: number): void {
    if (this.over || this.paused) return;
    this.acc += Math.min(2000, Math.max(0, dtMs));
    let steps = 0;
    while (this.acc >= SIM.TICK_MS && steps < 10 && !this.over) {
      this.acc -= SIM.TICK_MS;
      steps += 1;
      stepSim(this.state);
      this.ticksLeft -= 1;
      if (this.state.reputation <= 0) {
        this.finish(false, "reputation");
      } else if (this.state.money >= this.level.targetMoney) {
        this.finish(true, "target");
      } else if (this.ticksLeft <= 0) {
        this.finish(false, "time");
      }
    }
    if (steps > 0 && !this.over) this.events.onHud?.();
  }

  /** Sends a bus onto a route. False when unaffordable or the route is occupied. */
  dispatch(routeId: number): boolean {
    if (!this.canAct()) return false;
    const ok = simDispatch(this.state, routeId);
    this.afterAction();
    return ok;
  }

  /** Expands every stop's capacity by one upgrade. False when unaffordable. */
  upgrade(): boolean {
    if (!this.canAct()) return false;
    const ok = simUpgrade(this.state);
    this.afterAction();
    return ok;
  }

  cheat(kind: CheatKind): void {
    if (this.over) return;
    this.cheated = true;
    if (kind === "money") {
      this.state.money += 500;
    } else if (kind === "time") {
      this.ticksLeft += 300;
    } else if (kind === "win") {
      this.state.money = Math.max(this.state.money, this.level.targetMoney);
      this.finish(true, "cheat");
      return;
    }
    this.events.onHud?.();
  }

  /* -------------------------------- internals ------------------------------- */

  private afterAction(): void {
    this.events.onHud?.();
    if (!this.over && this.state.money >= this.level.targetMoney) this.finish(true, "target");
  }

  private finish(won: boolean, reason: EndReason): void {
    if (this.over) return;
    this.over = true;
    this.won = won;
    this.reason = reason;
    let bestNew = false;
    if (won && !this.cheated) {
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
      this.progress.cleared = Math.max(this.progress.cleared, this.levelIndex);
      const key = String(this.levelIndex);
      const previous = this.progress.bestByLevel[key] ?? 0;
      const score = Math.floor(this.state.money);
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
      reason,
      money: Math.floor(this.state.money),
      target: this.level.targetMoney,
      timeLeft: this.timeLeftSec,
      buses: this.state.buses.length,
      dispatched: this.state.dispatched,
      upgrades: this.state.upgrades,
      reputation: Math.round(this.state.reputation),
      best: this.best,
      bestNew,
      cheated: this.cheated,
      endless: this.endless,
    });
  }
}

export { STORAGE_KEY };
