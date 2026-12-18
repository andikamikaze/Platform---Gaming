/*
 * Farkle campaign session: level progression, saved progress and the bridge
 * between the Phaser scene and the headless turn engine. Progress uses the
 * gamespace.v2 namespace; legacy farkleCampaign_v1 keys are ignored.
 */
import {
  FarkleEngine,
  type CheatKind,
  type FarkleHint,
  type FarkleLater,
  type FarkleOutcome,
  type FarkleState,
  makeRng,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { FarkleOnlineBridge, OnlineFarkleAction } from "./online";

const STORAGE_KEY = "gamespace.v2.farkle";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  /** Best final player score per level id. */
  best: Record<string, number>;
}

export interface FarkleLevelResult extends FarkleOutcome {
  best: number;
  newBest: boolean;
}

export interface FarkleSessionEvents {
  onHud?: () => void;
  onLevelEnd?: (result: FarkleLevelResult) => void;
  /** True while a shell dialog or the pause overlay is open. */
  isFrozen?: () => boolean;
}

export interface FarkleScheduler {
  later: FarkleLater;
}

/**
 * Persistent campaign around the engine. The constructor loads the saved
 * level silently; call `begin()` from the scene once the view exists.
 */
export class FarkleSession {
  levelIndex = 1;

  online: FarkleOnlineBridge | null = null;

  private readonly engine: FarkleEngine;
  private readonly events: FarkleSessionEvents;
  private readonly salt: () => number;
  private progress: Progress;
  private onlineView: FarkleState | null = null;
  private onlineResultSent = false;
  private practice = false;

  constructor(
    events: FarkleSessionEvents,
    scheduler: FarkleScheduler,
    salt: () => number = () => Date.now(),
  ) {
    this.events = events;
    this.salt = salt;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.engine = new FarkleEngine({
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
    this.engine.load(this.levelFor(this.levelIndex), this.rngFor(this.levelIndex));
  }

  /* ------------------------------- read state ------------------------------ */

  get state(): FarkleState | null {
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
    return Boolean(state && state.phase !== "over" && state.turn === this.onlineSeat);
  }

  setOnline(bridge: FarkleOnlineBridge): void {
    this.online = bridge;
    this.events.onHud?.();
  }

  startOnline(): void {
    if (!this.online?.isHost) return;
    this.onlineView = null;
    this.onlineResultSent = false;
    this.engine.load(this.levelFor(1), this.rngFor(1));
    this.engine.begin();
  }

  applyOnlineAction(action: OnlineFarkleAction, seat: 0 | 1): void {
    if (!this.online?.isHost) return;
    if (action.type === "rematch") {
      if (this.state?.phase === "over") this.startOnline();
      return;
    }
    this.engine.action(action, seat);
  }

  applyPublishedState(state: FarkleState): void {
    this.onlineView = state;
    this.events.onHud?.();
    if (state.phase === "over" && !this.onlineResultSent) {
      this.onlineResultSent = true;
      const seat = this.onlineSeat;
      const winner = state.winner ?? -1;
      this.events.onLevelEnd?.({
        level: 0,
        cleared: winner === seat,
        cheated: false,
        winner,
        playerScore: state.totals[seat],
        rivalScore: state.totals[seat === 0 ? 1 : 0],
        best: 0,
        newBest: false,
      });
    } else if (state.phase !== "over") {
      this.onlineResultSent = false;
    }
  }

  get level() {
    return this.engine.state?.level ?? this.levelFor(this.levelIndex);
  }

  get levelLabel(): string {
    return this.levelIndex <= CAMPAIGN_LEVELS
      ? String(this.levelIndex)
      : `E${this.levelIndex - CAMPAIGN_LEVELS}`;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestForLevel(): number {
    return this.progress.best[String(this.levelIndex)] ?? 0;
  }

  turnsLeft(): number | null {
    return this.engine.turnsLeft();
  }

  selectedScore(): number {
    return this.engine.selectedScore();
  }

  /* -------------------------------- lifecycle ------------------------------ */

  /** Announces the loaded level; call from the scene once the view exists. */
  begin(): void {
    if (this.online) return;
    this.engine.begin();
  }

  restart(): void {
    if (this.online) {
      if (this.state?.phase === "over") this.online.send({ type: "rematch" });
      return;
    }
    this.practice = false;
    this.engine.load(this.levelFor(this.levelIndex), this.rngFor(this.levelIndex));
    this.engine.begin();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.levelIndex = 1;
    this.restart();
  }

  next(): void {
    if (this.online) return;
    if (this.engine.state?.cleared) this.levelIndex += 1;
    this.restart();
  }

  startAt(index: number): void {
    if (this.online) return;
    this.levelIndex = Math.max(1, Math.min(this.progress.unlocked, Math.floor(index) || 1));
    this.restart();
  }

  /** Loads any level for practice; progress and bests are never saved. */
  cheatGoTo(index: number): void {
    if (this.online) return;
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.practice = true;
    this.engine.load(this.levelFor(this.levelIndex), this.rngFor(this.levelIndex));
    this.engine.begin();
  }

  dispose(): void {
    this.engine.dispose();
  }

  /* --------------------------------- actions ------------------------------- */

  toggle(index: number): void {
    if (this.online) {
      if (this.myTurn) this.online.send({ type: "toggle", index });
      return;
    }
    this.engine.action({ type: "toggle", index }, 0);
  }

  roll(): void {
    if (this.online) {
      if (this.myTurn) this.online.send({ type: "roll" });
      return;
    }
    this.engine.action({ type: "roll" }, 0);
  }

  bank(): void {
    if (this.online) {
      if (this.myTurn) this.online.send({ type: "bank" });
      return;
    }
    this.engine.action({ type: "bank" }, 0);
  }

  cheat(kind: CheatKind): void {
    if (this.online) return;
    this.engine.action({ type: "cheat", kind }, 0);
  }

  hint(): FarkleHint | null {
    if (this.online) return null;
    return this.engine.hint();
  }

  /* -------------------------------- internals ----------------------------- */

  private levelFor(index: number) {
    return levelConfig(index);
  }

  /** Legacy seed mix: level seed ^ (level * 97) ^ a per-run salt. */
  private rngFor(index: number) {
    const level = this.levelFor(index);
    const seed = (level.seed ^ ((index * 97) >>> 0) ^ (this.salt() & 0xffff)) >>> 0;
    return makeRng(seed);
  }

  private handleLevelEnd(outcome: FarkleOutcome): void {
    if (this.online) return;
    const key = String(outcome.level);
    let newBest = false;
    if (outcome.cleared && !this.practice) {
      const previous = this.progress.best[key] ?? 0;
      newBest = outcome.playerScore > previous;
      if (newBest) this.progress.best[key] = outcome.playerScore;
      this.progress.unlocked = Math.max(this.progress.unlocked, outcome.level + 1);
      this.progress.bestLevel = Math.max(this.progress.bestLevel, outcome.level);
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
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, best: {} };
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
