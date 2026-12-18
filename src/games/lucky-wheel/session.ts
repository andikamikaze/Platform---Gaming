/*
 * Lucky Wheel campaign session: level progression, saved progress, best score
 * and the bridge between the Phaser scene and the headless wheel engine.
 * Progress uses the gamespace.v2 namespace; legacy luckyWheel* keys are ignored.
 */
import {
  LuckyWheelEngine,
  targetText,
  type CheatKey,
  type CheatOutcome,
  type LuckyWheelLevel,
  type SpinResolution,
  type SpinStart,
  type WheelLast,
  type WheelPhase,
  type WheelPlayer,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, levelLabel } from "./levels";

const STORAGE_KEY = "gamespace.v2.lucky-wheel";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  /** Highest balance ever reached at the end of a level. */
  bestCoins: number;
}

export interface LuckyWheelLevelResult {
  level: number;
  cleared: boolean;
  coins: number;
  bestCoins: number;
  bestLevel: number;
  endless: boolean;
  target: string;
  spinsUsed: number;
}

export interface LuckyWheelEvents {
  onHud?: () => void;
  onLevelEnd?: (result: LuckyWheelLevelResult) => void;
}

export class LuckyWheelSession {
  levelIndex = 1;

  private engine: LuckyWheelEngine;
  private progress: Progress;
  private practice = false;
  private readonly events: LuckyWheelEvents;

  constructor(events: LuckyWheelEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.engine = new LuckyWheelEngine(levelConfig(this.levelIndex));
    // Silent setup: the scene does not exist yet, so no HUD events fire here.
  }

  /* ------------------------------- read state ------------------------------ */

  get level(): LuckyWheelLevel {
    return this.engine.level;
  }

  get player(): WheelPlayer {
    return this.engine.player;
  }

  get phase(): WheelPhase {
    return this.engine.phase;
  }

  get last(): WheelLast | null {
    return this.engine.last;
  }

  get won(): boolean {
    return this.engine.won;
  }

  get reason(): string {
    return this.engine.reason;
  }

  get wheelRotation(): number {
    return this.engine.wheelRotation;
  }

  get canSpin(): boolean {
    return this.engine.canSpin;
  }

  get bestCoins(): number {
    return this.progress.bestCoins;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get levelChip(): string {
    return levelLabel(this.levelIndex);
  }

  /* -------------------------------- lifecycle ------------------------------ */

  /** Publishes the loaded level; call from the scene once the view exists. */
  begin(): void {
    this.events.onHud?.();
  }

  restart(): void {
    this.practice = false;
    this.engine = new LuckyWheelEngine(levelConfig(this.levelIndex));
    this.events.onHud?.();
  }

  next(): void {
    this.startAt(this.levelIndex + 1);
  }

  prev(): void {
    this.startAt(Math.max(1, this.levelIndex - 1));
  }

  startAt(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.practice = false;
    this.engine = new LuckyWheelEngine(levelConfig(this.levelIndex));
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.startAt(1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.startAt(index);
    this.practice = true;
  }

  /* -------------------------------- gameplay ------------------------------- */

  startSpin(): SpinStart | null {
    return this.engine.startSpin();
  }

  resolveSpin(): SpinResolution | null {
    const result = this.engine.resolveSpin();
    if (!result) return null;
    if (result.kind !== "continue") this.handleLevelEnd(result);
    this.events.onHud?.();
    return result;
  }

  /* --------------------------------- cheats -------------------------------- */

  cheat(key: CheatKey): CheatOutcome {
    const outcome = this.engine.cheat(key);
    if (outcome === "ended") this.handleLevelEnd({ kind: "win", reason: this.engine.reason });
    if (outcome !== "blocked") this.events.onHud?.();
    return outcome;
  }

  /* ---------------------------------- hint --------------------------------- */

  hint(): string {
    return this.engine.hint();
  }

  /* -------------------------------- internals ------------------------------ */

  private handleLevelEnd(result: SpinResolution): void {
    const cleared = result.kind === "win";
    if (!this.practice) {
      if (cleared) {
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      }
      this.progress.bestCoins = Math.max(this.progress.bestCoins, this.player.coins);
      saveProgress(this.progress);
    }
    this.events.onLevelEnd?.({
      level: this.levelIndex,
      cleared,
      coins: this.player.coins,
      bestCoins: this.progress.bestCoins,
      bestLevel: this.progress.bestLevel,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
      target: targetText(this.level.target),
      spinsUsed: Math.max(0, this.level.maxSpins - this.player.spins),
    });
  }
}

/* --------------------------------- progress -------------------------------- */

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 1, bestCoins: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(1, Math.floor(Number(raw.bestLevel) || 1)),
      bestCoins: Math.max(0, Math.floor(Number(raw.bestCoins) || 0)),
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
