/*
 * Blackjack campaign session: level progression, saved progress, best score
 * and the bridge between the Phaser scene and the headless table engine.
 * Progress uses the gamespace.v2 namespace; legacy blackjack* keys are ignored.
 */
import {
  BlackjackEngine,
  hintFor,
  upValue,
  type BlackjackCheats,
  type BlackjackLevel,
  type BlackjackState,
  type EngineLevelResult,
  type Hint,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, levelLabel } from "./levels";

const STORAGE_KEY = "gamespace.v2.blackjack";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  /** Highest bankroll ever reached without cheats. */
  bestBank: number;
  handsWon: number;
}

export interface BlackjackLevelResult extends EngineLevelResult {
  bestLevel: number;
  bestBank: number;
  newBest: boolean;
  endless: boolean;
}

export interface BlackjackEvents {
  onHud?: () => void;
  onLevelEnd?: (result: BlackjackLevelResult) => void;
}

export interface BlackjackScheduler {
  later: (ms: number, fn: () => void) => void;
  clearTimers?: () => void;
}

export class BlackjackSession {
  levelIndex = 1;

  private readonly engine: BlackjackEngine;
  private readonly events: BlackjackEvents;
  private progress: Progress;
  private practice = false;

  constructor(events: BlackjackEvents, scheduler: BlackjackScheduler) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.engine = new BlackjackEngine({
      later: scheduler.later,
      clearTimers: scheduler.clearTimers,
      publish: () => this.events.onHud?.(),
      onLevelEnd: (result) => this.handleLevelEnd(result),
    });
    // Silent setup: the scene is not ready yet, so no HUD events fire here.
    this.engine.load(levelConfig(this.levelIndex));
  }

  /* ------------------------------- read state ------------------------------ */

  get state(): BlackjackState | null {
    return this.engine.state;
  }

  get level(): BlackjackLevel {
    return this.engine.state?.level ?? levelConfig(this.levelIndex);
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestBank(): number {
    return this.progress.bestBank;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get handsWon(): number {
    return this.progress.handsWon;
  }

  get cheats(): BlackjackCheats {
    return this.engine.state?.cheats ?? { xray: false, peek: false, rig: false };
  }

  get cheatsUsed(): boolean {
    return this.engine.state?.cheatsUsed ?? false;
  }

  get levelChip(): string {
    return levelLabel(this.levelIndex);
  }

  get canBet(): boolean {
    const state = this.engine.state;
    return Boolean(state && state.phase === "bet" && !state.player.out && !state.player.ready);
  }

  get canAct(): boolean {
    const state = this.engine.state;
    return Boolean(state && state.phase === "player" && state.turn === 0 && !state.player.done);
  }

  get canDouble(): boolean {
    const state = this.engine.state;
    return Boolean(
      state && this.canAct && state.player.cards.length === 2 && state.player.bank >= state.player.stake,
    );
  }

  /** Basic-strategy advice for the current player decision, if any. */
  hint(): Hint | null {
    const state = this.engine.state;
    if (!state || !this.canAct) return null;
    const canDouble = state.player.cards.length === 2 && state.player.bank >= state.player.stake;
    return hintFor(state.player.cards, upValue(state.dealer.cards[0]), canDouble);
  }

  /* -------------------------------- lifecycle ------------------------------ */

  /** Publishes the loaded level; call from the scene once the view exists. */
  begin(): void {
    this.engine.begin();
  }

  restart(): void {
    this.practice = false;
    this.engine.load(levelConfig(this.levelIndex));
    this.engine.begin();
  }

  next(): void {
    this.practice = false;
    this.levelIndex += 1;
    this.engine.load(levelConfig(this.levelIndex));
    this.engine.begin();
  }

  startAt(index: number): void {
    this.practice = false;
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.engine.load(levelConfig(this.levelIndex));
    this.engine.begin();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.startAt(1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatGoTo(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index) || 1);
    this.engine.load(levelConfig(this.levelIndex));
    this.practice = true;
    this.engine.begin();
  }

  /* -------------------------------- gameplay ------------------------------- */

  placeChip(value: number): boolean {
    return this.engine.placeChip(value);
  }

  clearBet(): boolean {
    return this.engine.clearBet();
  }

  rebet(): boolean {
    return this.engine.rebet();
  }

  deal(): boolean {
    return this.engine.deal();
  }

  hit(): boolean {
    return this.engine.hit();
  }

  stand(): boolean {
    return this.engine.stand();
  }

  double(): boolean {
    return this.engine.double();
  }

  /* --------------------------------- cheats -------------------------------- */

  setCheat(key: keyof BlackjackCheats, on: boolean): void {
    this.engine.setCheat(key, on);
  }

  addMoney(): void {
    this.engine.addMoney();
  }

  /* -------------------------------- internals ------------------------------ */

  private handleLevelEnd(result: EngineLevelResult): void {
    let newBest = false;
    if (!this.practice) {
      if (result.cleared) {
        this.progress.unlocked = Math.max(this.progress.unlocked, result.level + 1);
        if (!result.cheated) {
          this.progress.bestLevel = Math.max(this.progress.bestLevel, result.level);
          this.progress.handsWon += 1;
          if (result.bank > this.progress.bestBank) {
            this.progress.bestBank = result.bank;
            newBest = true;
          }
        }
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onLevelEnd?.({
      ...result,
      bestLevel: this.progress.bestLevel,
      bestBank: this.progress.bestBank,
      newBest,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
    });
  }
}

/* --------------------------------- progress -------------------------------- */

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 1, bestBank: 0, handsWon: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(1, Math.floor(Number(raw.bestLevel) || 1)),
      bestBank: Math.max(0, Math.floor(Number(raw.bestBank) || 0)),
      handsWon: Math.max(0, Math.floor(Number(raw.handsWon) || 0)),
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
