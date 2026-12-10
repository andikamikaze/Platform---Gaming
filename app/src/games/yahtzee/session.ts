/*
 * Yahtzee campaign session: level progression, saved progress and the bridge
 * between the Phaser scene and the headless turn engine. Progress uses the
 * gamespace.v2 namespace; the legacy yahtzeeCampaign_v1 / yahtzeeBest keys are
 * intentionally ignored.
 */
import {
  YahtzeeEngine,
  type CategoryId,
  type CheatSnapshot,
  type YahtzeeHint,
  type YahtzeeLater,
  type YahtzeeOutcome,
  type YahtzeeState,
  makeRng,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.yahtzee";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  /** Best player grand total across every level. */
  bestTotal: number;
  /** Best player grand total per level id. */
  best: Record<string, number>;
}

export interface YahtzeeLevelResult extends YahtzeeOutcome {
  best: number;
  newBest: boolean;
}

export interface YahtzeeSessionEvents {
  onHud?: () => void;
  onLevelEnd?: (result: YahtzeeLevelResult) => void;
  /** True while a shell dialog or the pause overlay is open. */
  isFrozen?: () => boolean;
}

export interface YahtzeeScheduler {
  later: YahtzeeLater;
}

/**
 * Persistent campaign around the engine. The constructor loads the saved
 * level silently; call `begin()` from the scene once the view exists.
 */
export class YahtzeeSession {
  levelIndex = 1;

  private readonly engine: YahtzeeEngine;
  private readonly events: YahtzeeSessionEvents;
  private readonly progress: Progress;

  constructor(events: YahtzeeSessionEvents, scheduler: YahtzeeScheduler) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.engine = new YahtzeeEngine({
      later: scheduler.later,
      publish: () => this.events.onHud?.(),
      onLevelEnd: (outcome) => this.handleLevelEnd(outcome),
      isFrozen: events.isFrozen,
    });
    // Silent setup: the scene's `session` field is not assigned yet, so no HUD
    // or result events may fire from here.
    this.engine.load(levelConfig(this.levelIndex), makeRng(levelConfig(this.levelIndex).seed));
  }

  /* ------------------------------- read state ------------------------------ */

  get state(): YahtzeeState | null {
    return this.engine.state;
  }

  get levelLabel(): string {
    return this.levelIndex <= CAMPAIGN_LEVELS ? `${this.levelIndex}/${CAMPAIGN_LEVELS}` : `E${this.levelIndex - CAMPAIGN_LEVELS}`;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestTotal(): number {
    return this.progress.bestTotal;
  }

  get bestForLevel(): number {
    return this.progress.best[String(this.levelIndex)] ?? 0;
  }

  /* -------------------------------- lifecycle ------------------------------ */

  /** Announces the loaded level; call from the scene once the view exists. */
  begin(): void {
    this.engine.begin();
  }

  restart(): void {
    this.engine.load(levelConfig(this.levelIndex), makeRng(levelConfig(this.levelIndex).seed));
    this.engine.begin();
  }

  next(): void {
    if (this.engine.state?.result?.cleared) this.levelIndex += 1;
    this.restart();
  }

  previous(): void {
    this.load(this.levelIndex - 1);
  }

  /** Jump to a level, clamped to the unlocked range (used by the cheats dialog). */
  startAt(index: number): void {
    this.load(index);
  }

  private load(index: number): void {
    this.levelIndex = Math.max(1, Math.min(this.progress.unlocked, Math.floor(index) || 1));
    this.engine.load(levelConfig(this.levelIndex), makeRng(levelConfig(this.levelIndex).seed));
    this.engine.begin();
  }

  dispose(): void {
    this.engine.dispose();
  }

  /* --------------------------------- actions ------------------------------- */

  roll(): void {
    this.engine.action({ type: "roll" }, 0);
  }

  toggleHold(index: number): void {
    this.engine.toggleHold(index);
  }

  holdAll(value: boolean): void {
    this.engine.holdAll(value);
  }

  score(cat: CategoryId): void {
    this.engine.action({ type: "score", cat }, 0);
  }

  scoreBest(): void {
    this.engine.scoreBest();
  }

  hint(): YahtzeeHint | null {
    return this.engine.hint();
  }

  legal(): ReturnType<YahtzeeEngine["legalForPlayer"]> {
    return this.engine.legalForPlayer();
  }

  setCheat(kind: "loaded" | "infinite" | "dumb" | "off", value = 0): void {
    this.engine.setCheat(kind, value);
  }

  editDie(index: number, delta: number): void {
    this.engine.editDie(index, delta);
  }

  instantYahtzee(): void {
    this.engine.instantYahtzee();
  }

  get cheats(): CheatSnapshot {
    return this.engine.cheats;
  }

  /* -------------------------------- internals ----------------------------- */

  private handleLevelEnd(outcome: YahtzeeOutcome): void {
    const key = String(outcome.levelId);
    let newBest = false;
    if (!outcome.cheated) {
      const previous = this.progress.best[key] ?? 0;
      newBest = outcome.a > previous;
      if (newBest) this.progress.best[key] = outcome.a;
      this.progress.bestTotal = Math.max(this.progress.bestTotal, outcome.a);
      if (outcome.cleared) {
        this.progress.unlocked = Math.max(this.progress.unlocked, outcome.levelId + 1);
        this.progress.bestLevel = Math.max(this.progress.bestLevel, outcome.levelId);
      }
      saveProgress(this.progress);
    }
    this.events.onLevelEnd?.({
      ...outcome,
      best: this.progress.best[key] ?? 0,
      newBest,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestTotal: 0, best: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      if (typeof value === "number" && Number.isFinite(value) && value > 0) best[key] = Math.round(value);
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestTotal: Math.max(0, Math.floor(Number(raw.bestTotal) || 0)),
      best,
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
