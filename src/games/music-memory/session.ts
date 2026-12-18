/*
 * Campaign session for music-memory: current tune, round progress, input
 * checking, cheats and saved progress. Ported from the singleplayer flow in
 * Gaming/music-memory.js. No Phaser, no DOM.
 */
import {
  CAMPAIGN_LEVELS,
  MAX_LEVEL,
  PADS,
  type MusicMemoryLevel,
  checkInput,
  levelFlashMs,
  levelGapMs,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.music-memory";
const SCHEMA = 1;

export interface MusicMemoryCheats {
  slow: boolean;
  noFail: boolean;
  hint: boolean;
}

export type CheatName = keyof MusicMemoryCheats;

export interface MusicMemoryProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
}

export type SessionPhase = "idle" | "watch" | "go" | "clear" | "fail";

export type PressResult =
  | "ignored"
  | "progress"
  | "round-clear"
  | "win"
  | "wrong"
  | "no-fail";

export interface WinResult {
  level: number;
  name: string;
  endless: boolean;
}

export interface LoseResult {
  level: number;
  name: string;
  badIndex: number;
  round: number;
  score: number;
}

export interface MusicMemoryEvents {
  onHud?: () => void;
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
}

/** One run through the campaign: a tune is repeated round by round. */
export class MusicMemorySession {
  levelIndex: number;
  level: MusicMemoryLevel;
  round = 1;
  input: number[] = [];
  score = 0;
  phase: SessionPhase = "idle";
  over = false;
  won = false;
  readonly cheats: MusicMemoryCheats = { slow: false, noFail: false, hint: false };

  private progress: MusicMemoryProgress;
  private practice = false;
  private readonly events: MusicMemoryEvents;

  /*
   * The constructor only reads state. HUD/win callbacks fire from actions, so
   * the scene's `this.session` is always assigned first (migration brief
   * pitfall: never emit from a constructor).
   */
  constructor(events: MusicMemoryEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get levelLabel(): string {
    return this.levelIndex > CAMPAIGN_LEVELS
      ? `${this.levelIndex}+`
      : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  /** The pad the player must press next while in the "go" phase. */
  get expectedPad(): number | null {
    if (this.phase !== "go") return null;
    return this.level.sequence[this.input.length] ?? null;
  }

  get flashDuration(): number {
    return Math.round(levelFlashMs(this.level, this.round) * (this.cheats.slow ? 2 : 1));
  }

  get gapDuration(): number {
    return Math.round(Math.max(120, levelGapMs(this.level) * (this.cheats.slow ? 1.6 : 1)));
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.round = 1;
    this.input = [];
    this.score = 0;
    this.phase = "idle";
    this.over = false;
    this.won = false;
    this.practice = false;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  /** Enters the watch phase and returns the notes to flash for this round. */
  beginWatch(): number[] {
    this.input = [];
    this.phase = "watch";
    return this.level.sequence.slice(0, this.round);
  }

  watchComplete(): void {
    if (this.phase !== "watch") return;
    this.phase = "go";
  }

  press(pad: number): PressResult {
    if (this.phase !== "go" || this.over) return "ignored";
    if (!Number.isInteger(pad) || pad < 0 || pad >= PADS) return "ignored";
    this.input.push(pad);
    const result = checkInput(this.input, this.level.sequence.slice(0, this.round));

    if (result === -2) return "progress";
    if (result === -1) {
      this.score = Math.max(this.score, this.round);
      if (this.round >= this.level.sequence.length) {
        this.finishWin();
        return "win";
      }
      this.round += 1;
      this.phase = "idle";
      return "round-clear";
    }

    if (this.cheats.noFail) {
      this.input = [];
      this.phase = "idle";
      return "no-fail";
    }
    this.score = Math.max(this.score, Math.max(0, this.round - 1));
    this.finishLose(result);
    return "wrong";
  }

  toggleCheat(name: CheatName): boolean {
    this.cheats[name] = !this.cheats[name];
    this.events.onHud?.();
    return this.cheats[name];
  }

  /** Cheat: clear the current level immediately (legacy "skip"). */
  skipLevel(): boolean {
    if (this.over) return false;
    this.finishWin();
    return true;
  }

  /** Cheat: wipe the campaign and drop back to level 1. */
  resetProgress(): void {
    this.newGame();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
  }

  private finishWin(): void {
    this.over = true;
    this.won = true;
    this.phase = "clear";
    this.score = this.level.sequence.length;
    const cleared = this.levelIndex;
    if (!this.practice) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(MAX_LEVEL, cleared + 1),
      );
      this.progress.bestLevel = Math.max(this.progress.bestLevel, cleared);
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onWin?.({
      level: cleared,
      name: this.level.name,
      endless: cleared > CAMPAIGN_LEVELS,
    });
  }

  private finishLose(badIndex: number): void {
    this.over = true;
    this.won = false;
    this.phase = "fail";
    this.events.onHud?.();
    this.events.onLose?.({
      level: this.levelIndex,
      name: this.level.name,
      badIndex,
      round: this.round,
      score: this.score,
    });
  }
}

/** Empty campaign state used when storage is missing or from an old schema. */
export function freshProgress(): MusicMemoryProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0 };
}

export function loadProgress(): MusicMemoryProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<MusicMemoryProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: MusicMemoryProgress): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...progress, schema: SCHEMA }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
