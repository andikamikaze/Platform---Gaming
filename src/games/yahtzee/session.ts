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
  legalCategories,
  makeRng,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { OnlineYahtzeeAction, YahtzeeOnlineBridge } from "./online";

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

  online: YahtzeeOnlineBridge | null = null;

  private readonly engine: YahtzeeEngine;
  private readonly events: YahtzeeSessionEvents;
  private progress: Progress;
  private onlineView: YahtzeeState | null = null;
  private onlineResultSent = false;
  private practice = false;

  constructor(events: YahtzeeSessionEvents, scheduler: YahtzeeScheduler) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.engine = new YahtzeeEngine({
      later: scheduler.later,
      publish: () => {
        this.events.onHud?.();
        const state = this.engine.state;
        if (state && this.online) this.online.publish(state);
      },
      onLevelEnd: (outcome) => this.handleLevelEnd(outcome),
      isFrozen: events.isFrozen,
      isOnline: () => this.online !== null,
    });
    // Silent setup: the scene's `session` field is not assigned yet, so no HUD
    // or result events may fire from here.
    this.engine.load(levelConfig(this.levelIndex), makeRng(levelConfig(this.levelIndex).seed));
  }

  /* ------------------------------- read state ------------------------------ */

  get state(): YahtzeeState | null {
    return this.onlineView ?? this.engine.state;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): 0 | 1 {
    return this.online?.seat ?? 0;
  }

  get myTurn(): boolean {
    const state = this.state;
    return Boolean(state && state.status === "playing" && state.turn === this.onlineSeat);
  }

  setOnline(bridge: YahtzeeOnlineBridge): void {
    this.online = bridge;
    this.events.onHud?.();
  }

  /** Host opens the online match. */
  startOnline(): void {
    if (!this.online?.isHost) return;
    const base = levelConfig(1);
    const level = {
      ...base,
      bot: { ...base.bot, name: this.online.names[1] ?? "P2" },
    };
    this.onlineView = null;
    this.onlineResultSent = false;
    this.engine.load(level, makeRng(base.seed));
    this.engine.begin();
  }

  applyOnlineAction(action: OnlineYahtzeeAction, seat: 0 | 1): void {
    if (!this.online?.isHost) return;
    if (action.type === "rematch") {
      if (this.state?.status === "over") this.startOnline();
      return;
    }
    this.engine.action(action, seat);
  }

  applyPublishedState(state: YahtzeeState): void {
    this.onlineView = state;
    this.events.onHud?.();
    if (state.status === "over" && !this.onlineResultSent) {
      this.onlineResultSent = true;
      const seat = this.onlineSeat;
      const winner = state.result?.winner ?? -1;
      this.events.onLevelEnd?.({
        a: state.result?.a ?? 0,
        b: state.result?.b ?? 0,
        winner,
        target: state.result?.target ?? 0,
        cleared: winner === seat,
        levelId: 0,
        endless: false,
        best: 0,
        newBest: false,
        cheated: false,
      });
    } else if (state.status !== "over") {
      this.onlineResultSent = false;
    }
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
    if (this.online) return;
    this.engine.begin();
  }

  restart(): void {
    if (this.online) {
      if (this.state?.status === "over") this.online.send({ type: "rematch" });
      return;
    }
    this.practice = false;
    this.engine.load(levelConfig(this.levelIndex), makeRng(levelConfig(this.levelIndex).seed));
    this.engine.begin();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.practice = false;
    this.load(1);
  }

  next(): void {
    if (this.online) return;
    if (this.engine.state?.result?.cleared) this.levelIndex += 1;
    this.restart();
  }

  previous(): void {
    if (this.online) return;
    this.load(this.levelIndex - 1);
  }

  /** Jump to a level for practice (cheat menu); progress and bests are never saved. */
  startAt(index: number): void {
    if (this.online) return;
    this.practice = true;
    this.load(index);
  }

  private load(index: number): void {
    if (this.online) return;
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.engine.load(levelConfig(this.levelIndex), makeRng(levelConfig(this.levelIndex).seed));
    this.engine.begin();
  }

  dispose(): void {
    this.engine.dispose();
  }

  /* --------------------------------- actions ------------------------------- */

  roll(): void {
    if (this.online) {
      if (!this.myTurn) return;
      this.online.send({ type: "roll" });
      return;
    }
    this.engine.action({ type: "roll" }, 0);
  }

  toggleHold(index: number): void {
    if (this.online) {
      if (!this.myTurn) return;
      this.online.send({ type: "hold", i: index });
      return;
    }
    this.engine.toggleHold(index);
  }

  holdAll(value: boolean): void {
    if (this.online) {
      if (!this.myTurn) return;
      this.online.send({ type: "holdSet", mask: [value, value, value, value, value] });
      return;
    }
    this.engine.holdAll(value);
  }

  score(cat: CategoryId): void {
    if (this.online) {
      if (!this.myTurn) return;
      this.online.send({ type: "score", cat });
      return;
    }
    this.engine.action({ type: "score", cat }, 0);
  }

  scoreBest(): void {
    if (this.online) return;
    this.engine.scoreBest();
  }

  hint(): YahtzeeHint | null {
    if (this.online) return null;
    return this.engine.hint();
  }

  legal(): CategoryId[] {
    if (this.online) {
      const state = this.state;
      return state ? legalCategories(state, this.onlineSeat) : [];
    }
    return this.engine.legalForPlayer();
  }

  setCheat(kind: "loaded" | "infinite" | "dumb" | "off", value = 0): void {
    if (this.online) return;
    this.engine.setCheat(kind, value);
  }

  editDie(index: number, delta: number): void {
    if (this.online) return;
    this.engine.editDie(index, delta);
  }

  instantYahtzee(): void {
    if (this.online) return;
    this.engine.instantYahtzee();
  }

  get cheats(): CheatSnapshot {
    return this.engine.cheats;
  }

  /* -------------------------------- internals ----------------------------- */

  private handleLevelEnd(outcome: YahtzeeOutcome): void {
    const key = String(outcome.levelId);
    let newBest = false;
    if (!outcome.cheated && !this.practice) {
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
      cheated: outcome.cheated || this.practice,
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
