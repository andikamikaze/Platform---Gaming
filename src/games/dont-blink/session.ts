/*
 * Campaign session for dont-blink: the watch -> blink -> find -> reveal state
 * machine, lives, score and saved progress. Ported from the singleplayer
 * flow in Gaming/dont-blink.js. No Phaser, no DOM.
 */
import {
  AUTO_SPOT_MS,
  BLINK_MS,
  CHANGE_MS,
  LIVES,
  REVEAL_MS,
  type DontBlinkRound,
  makeRound,
} from "./logic";
import { CAMPAIGN_LEVELS, type DontBlinkLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.dont-blink";
const SCHEMA = 1;
const MAX_LEVEL = 9999;
const MAX_SCORE = 999_999;

export type DontBlinkPhase = "watch" | "blink" | "find" | "reveal" | "over";

export interface DontBlinkCheats {
  reveal: boolean;
  slow: boolean;
  lives: boolean;
  auto: boolean;
}

export type CheatName = keyof DontBlinkCheats;

export interface DontBlinkProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

export type PickEvent = "ignored" | "correct" | "wrong";

function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value)));
}

/** One match: shared lives/score across a run of levels. */
export class DontBlinkSession {
  levelIndex: number;
  level: DontBlinkLevel;
  round: DontBlinkRound;
  phase: DontBlinkPhase = "watch";
  score = 0;
  lives = LIVES;
  /** Picked cell index, or -1 on a timeout. Null while still finding. */
  picked: number | null = null;
  good = false;
  reason = "";
  /** Bumped whenever a fresh round starts, so the view knows to rebuild. */
  roundId = 0;
  readonly cheats: DontBlinkCheats = { reveal: false, slow: false, lives: false, auto: false };

  private progress: DontBlinkProgress;
  private endsAt = 0;
  private changeAt = 0;
  private findAt = 0;
  private pausedAt: number | null = null;
  private autoDone = false;
  private practice = false;
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    this.round = makeRound(this.level, this.cheats.slow);
    this.armLevel();
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get paused(): boolean {
    return this.pausedAt !== null;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get levelLabel(): string {
    return this.levelIndex > CAMPAIGN_LEVELS ? `E${this.levelIndex}` : String(this.levelIndex);
  }

  get phaseTotalMs(): number {
    if (this.phase === "watch") return this.round.watchMs;
    if (this.phase === "blink") return BLINK_MS;
    if (this.phase === "find") return this.round.findMs;
    return REVEAL_MS;
  }

  get remainingMs(): number {
    return Math.max(0, this.endsAt - (this.pausedAt ?? this.now()));
  }

  get timeLeftSec(): number {
    return Math.ceil(this.remainingMs / 1000);
  }

  get timeFraction(): number {
    const total = this.phaseTotalMs;
    return total > 0 ? Math.max(0, Math.min(1, this.remainingMs / total)) : 0;
  }

  /** True once the changed cell should be drawn (mid-blink or later). */
  get changeVisible(): boolean {
    if (this.phase === "find" || this.phase === "reveal" || this.phase === "over") return true;
    return this.phase === "blink" && this.now() >= this.changeAt;
  }

  /** The changed cell, offered as a hint only while the player is finding it. */
  hintTarget(): number | null {
    return this.phase === "find" ? this.round.target : null;
  }

  /** Fresh match: lives and score reset, progress is kept. */
  startMatch(index: number): void {
    this.lives = LIVES;
    this.score = 0;
    this.reason = "";
    this.beginLevel(index);
  }

  restartLevel(): void {
    this.beginLevel(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts a fresh match at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.startMatch(1);
  }

  nextLevel(): void {
    this.beginLevel(this.levelIndex + 1);
  }

  /** After a game over: retry from the furthest unlocked level. */
  playAgain(): void {
    this.startMatch(this.progress.unlocked);
  }

  beginLevel(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.round = makeRound(this.level, this.cheats.slow);
    this.practice = false;
    this.armLevel();
  }

  /** Loads any level for practice; clears never save progress or bests. */
  cheatJump(index: number): void {
    this.beginLevel(index);
    this.practice = true;
  }

  /** Advances the phase clock. The scene calls this once per frame. */
  tick(): void {
    if (this.pausedAt !== null || this.phase === "over") return;
    const time = this.now();

    if (this.phase === "watch") {
      if (time < this.endsAt) return;
      this.phase = "blink";
      this.changeAt = time + CHANGE_MS;
      this.endsAt = time + BLINK_MS;
      return;
    }

    if (this.phase === "blink") {
      if (time < this.endsAt) return;
      this.phase = "find";
      this.findAt = time;
      this.endsAt = time + this.round.findMs;
      return;
    }

    if (this.phase === "find") {
      if (time >= this.endsAt) {
        this.resolve(-1);
        return;
      }
      if (this.cheats.auto && !this.autoDone && time >= this.findAt + AUTO_SPOT_MS) {
        this.autoDone = true;
        this.resolve(this.round.target);
      }
      return;
    }

    if (this.phase === "reveal" && time >= this.endsAt) {
      if (this.lives <= 0) this.finish("lives");
      else if (this.good) this.beginLevel(this.levelIndex + 1);
      else this.beginLevel(this.levelIndex);
    }
  }

  /** Picks a cell while finding. Timeouts come through tick(). */
  pick(index: number): PickEvent {
    if (this.phase !== "find" || this.pausedAt !== null) return "ignored";
    if (!Number.isInteger(index) || index < 0 || index >= this.round.cells.length) return "ignored";
    this.resolve(index);
    return this.good ? "correct" : "wrong";
  }

  /** Freezes every deadline while a dialog or the pause overlay is open. */
  pause(paused: boolean): void {
    const time = this.now();
    if (paused) {
      if (this.pausedAt === null) this.pausedAt = time;
      return;
    }
    if (this.pausedAt === null) return;
    const shift = Math.max(0, time - this.pausedAt);
    this.pausedAt = null;
    if (this.endsAt) this.endsAt += shift;
    if (this.changeAt) this.changeAt += shift;
    if (this.findAt) this.findAt += shift;
  }

  toggleCheat(name: CheatName): boolean {
    this.cheats[name] = !this.cheats[name];
    return this.cheats[name];
  }

  private armLevel(): void {
    this.phase = "watch";
    this.picked = null;
    this.good = false;
    this.autoDone = false;
    this.changeAt = 0;
    this.findAt = 0;
    this.endsAt = this.now() + this.round.watchMs;
    this.roundId += 1;
  }

  private resolve(index: number): void {
    const good = index === this.round.target;
    this.picked = index;
    this.good = good;
    if (good) {
      this.score = Math.min(MAX_SCORE, this.score + 1);
      if (!this.practice) this.persistClear();
    } else if (!this.cheats.lives) {
      this.lives = Math.max(0, this.lives - 1);
    }
    this.phase = "reveal";
    this.endsAt = this.now() + REVEAL_MS;
  }

  private persistClear(): void {
    const cleared = this.levelIndex;
    this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, cleared + 1));
    this.progress.bestLevel = Math.max(this.progress.bestLevel, cleared);
    this.progress.bestScore = Math.max(this.progress.bestScore, this.score);
    saveProgress(this.progress);
  }

  private finish(reason: string): void {
    this.phase = "over";
    this.reason = reason;
    this.endsAt = 0;
    if (!this.practice) {
      this.progress.bestScore = Math.max(this.progress.bestScore, this.score);
      saveProgress(this.progress);
    }
  }
}

function freshProgress(): DontBlinkProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

function loadProgress(): DontBlinkProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<DontBlinkProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      bestScore: Math.max(0, Math.min(MAX_SCORE, Math.floor(Number(raw.bestScore) || 0))),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: DontBlinkProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify({ ...progress, schema: SCHEMA }));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
