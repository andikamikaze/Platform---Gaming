/*
 * Campaign session for pattern-party: current level, countdown, one-pick
 * attempts, cheat toggles and saved progress. Ported from the singleplayer
 * flow in Gaming/pattern-party.js. No Phaser, no DOM.
 */
import { CAMPAIGN_LEVELS } from "./logic";
import { type PatternPartyLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.pattern-party";
const SCHEMA = 1;
const MAX_LEVEL = 9999;
const MAX_SCORE = 9999;

export interface PatternCheats {
  hint: boolean;
  fifty: boolean;
  auto: boolean;
}

export type CheatName = keyof PatternCheats;

export interface PatternPartyProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

export interface RevealResult {
  level: number;
  /** Picked option index, or -1 on timeout. */
  picked: number;
  ok: boolean;
  timeout: boolean;
  score: number;
  /** True when the last campaign level was just cleared. */
  milestone: boolean;
}

export interface PatternPartyEvents {
  onHud?: () => void;
  onReveal?: (result: RevealResult) => void;
}

export type PickEvent = "ignored" | "correct" | "wrong";
export type TickEvent = "idle" | "tick" | "timeout";

export class PatternPartySession {
  levelIndex = 1;
  level: PatternPartyLevel;
  phase: "playing" | "reveal" = "playing";
  picked: number | null = null;
  ok: boolean | null = null;
  timeLeft = 0;
  timeTotal = 0;
  score = 0;
  readonly cheats: PatternCheats = { hint: false, fifty: false, auto: false };

  private progress: PatternPartyProgress;
  private readonly events: PatternPartyEvents;
  private practice = false;

  constructor(events: PatternPartyEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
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
    return this.levelIndex > CAMPAIGN_LEVELS
      ? `Endless ${this.levelIndex}`
      : `${this.levelIndex} / ${CAMPAIGN_LEVELS}`;
  }

  get timeDisplay(): string {
    return this.timeTotal > 0 ? `${Math.ceil(this.timeLeft)}s` : "--";
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.phase = "playing";
    this.picked = null;
    this.ok = null;
    this.timeTotal = Math.max(0, Math.floor(Number(this.level.timer) || 0));
    this.timeLeft = this.timeTotal;
    this.practice = false;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.score = 0;
    for (const name of Object.keys(this.cheats) as CheatName[]) {
      this.cheats[name] = false;
    }
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; correct answers never save progress. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  /** Which option the 50/50 cheat removes, or -1 when it is off. */
  cutIndex(): number {
    if (!this.cheats.fifty) return -1;
    return (this.level.answerIdx + 1) % this.level.options.length;
  }

  /** Advances the countdown; returns "tick" once per whole second. */
  tick(deltaMs: number): TickEvent {
    if (this.phase !== "playing" || this.timeTotal <= 0) return "idle";
    const before = Math.ceil(this.timeLeft);
    this.timeLeft = Math.max(0, this.timeLeft - Math.max(0, deltaMs) / 1000);
    if (this.timeLeft <= 0) {
      this.timeout();
      return "timeout";
    }
    return Math.ceil(this.timeLeft) !== before ? "tick" : "idle";
  }

  pick(index: number): PickEvent {
    if (this.phase !== "playing") return "ignored";
    if (!Number.isInteger(index) || index < 0 || index >= this.level.options.length) return "ignored";
    if (index === this.cutIndex()) return "ignored";

    this.picked = index;
    this.ok = index === this.level.answerIdx;
    this.phase = "reveal";

    if (this.ok) {
      this.score = Math.min(MAX_SCORE, this.score + 1);
      if (!this.practice) {
        this.progress.unlocked = Math.max(
          this.progress.unlocked,
          Math.min(MAX_LEVEL, this.levelIndex + 1),
        );
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.bestScore = Math.max(this.progress.bestScore, this.score);
        saveProgress(this.progress);
      }
    }

    this.events.onHud?.();
    this.events.onReveal?.({
      level: this.levelIndex,
      picked: index,
      ok: this.ok,
      timeout: false,
      score: this.score,
      milestone: this.ok && this.levelIndex === CAMPAIGN_LEVELS,
    });
    return this.ok ? "correct" : "wrong";
  }

  timeout(): boolean {
    if (this.phase !== "playing") return false;
    this.picked = -1;
    this.ok = false;
    this.phase = "reveal";
    this.events.onHud?.();
    this.events.onReveal?.({
      level: this.levelIndex,
      picked: -1,
      ok: false,
      timeout: true,
      score: this.score,
      milestone: false,
    });
    return true;
  }

  /** Reveal -> next level (right) or a fresh attempt at the same level. */
  advance(): void {
    if (this.phase !== "reveal") return;
    if (this.ok) this.next();
    else this.restart();
    this.events.onHud?.();
  }

  toggleCheat(name: CheatName): boolean {
    this.cheats[name] = !this.cheats[name];
    this.events.onHud?.();
    return this.cheats[name];
  }

  addPointCheat(): void {
    if (this.phase !== "playing" && this.phase !== "reveal") return;
    this.score = Math.min(MAX_SCORE, this.score + 1);
    this.progress.bestScore = Math.max(this.progress.bestScore, this.score);
    saveProgress(this.progress);
    this.events.onHud?.();
  }
}

/** Empty campaign state used when storage is missing or from an old schema. */
export function freshProgress(): PatternPartyProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

export function loadProgress(): PatternPartyProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<PatternPartyProgress> | null;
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

export function saveProgress(progress: PatternPartyProgress): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...progress, schema: SCHEMA }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
