/*
 * Flappy Bird play session: campaign progress, endless runs, medals, cheats
 * and the fixed-step loop. Rules live in logic.ts; the Phaser scene renders
 * this state and forwards input. No Phaser, no DOM.
 */
import {
  CLEAR_DELAY,
  DEATH_DELAY,
  STEP,
  type FlapCheats,
  type FlapMatch,
  type FlapMode,
  type Medal,
  clamp,
  createMatch,
  flap,
  medalFor,
  step,
} from "./logic";
import { CAMPAIGN_LEVELS, clampLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.flappy-bird";
const SCHEMA = 1;

export interface FlapResult {
  kind: "clear" | "over";
  mode: FlapMode;
  level: number;
  score: number;
  best: number;
  newBest: boolean;
  medal: Medal | null;
  cleared: boolean;
  reason: string;
  cheated: boolean;
  endless: boolean;
  campaignComplete: boolean;
}

export interface FlapSessionEvents {
  onHud?: () => void;
  onResult?: (result: FlapResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
  clears: number;
  muted: boolean;
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, clears: 0, muted: false };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      clears: Math.max(0, Math.floor(Number(raw.clears) || 0)),
      muted: Boolean(raw.muted),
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

export class FlappyBirdSession {
  levelIndex: number;
  mode: FlapMode = "campaign";
  state: FlapMatch;

  private progress: Progress;
  private readonly events: FlapSessionEvents;
  private reported = false;
  private accumulator = 0;
  private runCounter = 0;
  private practice = false;

  constructor(events: FlapSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.state = this.createState("campaign", this.levelIndex);
  }

  /* ------------------------------- getters ------------------------------- */

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  /** Furthest campaign level opened by a clear. */
  get unlocked(): number {
    return this.progress.unlocked;
  }

  get clears(): number {
    return this.progress.clears;
  }

  get muted(): boolean {
    return this.progress.muted;
  }

  get endless(): boolean {
    return this.mode === "endless";
  }

  get levelName(): string {
    return this.state.level.name;
  }

  get target(): number {
    return this.state.level.target;
  }

  get passed(): number {
    return this.state.passed;
  }

  get cheats(): FlapCheats {
    return this.state.cheats;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  start(mode: FlapMode, index = this.levelIndex): void {
    this.practice = false;
    this.state = this.createState(mode, mode === "endless" ? 101 : index);
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.mode, this.levelIndex);
  }

  /** Result window: load the next campaign level or replay endless. */
  next(): void {
    if (this.mode === "endless") this.start("endless");
    else this.start("campaign", this.levelIndex + 1);
  }

  /** Pause menu: wipes saved progress and starts over at level 1. */
  newGame(): void {
    const muted = this.progress.muted;
    this.progress = freshProgress();
    this.progress.muted = muted;
    saveProgress(this.progress);
    this.start("campaign", 1);
  }

  load(index: number): boolean {
    if (!Number.isFinite(index) || index < 1 || index > 9999) return false;
    this.start("campaign", index);
    return true;
  }

  /** Loads any level for practice; clears never save progress or bests. */
  cheatGoTo(index: number): boolean {
    if (!this.load(index)) return false;
    this.practice = true;
    this.state.cheated = true;
    return true;
  }

  /* -------------------------------- input -------------------------------- */

  flap(): boolean {
    const applied = flap(this.state);
    if (applied) this.events.onHud?.();
    return applied;
  }

  /** Advances the simulation in fixed 1/60 s steps and reports the result once. */
  advance(dtReal: number): void {
    if (this.reported) return;
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8) {
      step(this.state, STEP);
      this.accumulator -= STEP;
      steps += 1;
      if (this.state.phase === "over" && this.state.deadT >= DEATH_DELAY) break;
      if (this.state.phase === "clear" && this.state.clearT >= CLEAR_DELAY) break;
    }
    if (steps >= 8) this.accumulator = 0;
    const st = this.state;
    if (
      (st.phase === "over" && st.deadT >= DEATH_DELAY) ||
      (st.phase === "clear" && st.clearT >= CLEAR_DELAY)
    ) {
      this.finish();
    }
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: keyof FlapCheats): boolean {
    const st = this.state;
    if (st.phase === "clear") return st.cheats[key];
    st.cheats[key] = !st.cheats[key];
    if (st.cheats[key]) st.cheated = true;
    this.events.onHud?.();
    return st.cheats[key];
  }

  cheatSkip(): void {
    if (this.mode !== "campaign") return;
    const st = this.state;
    if (st.phase === "over" || st.phase === "clear") return;
    st.cheated = true;
    st.phase = "clear";
    st.clearT = CLEAR_DELAY;
    this.finish();
  }

  toggleMuted(): boolean {
    this.progress.muted = !this.progress.muted;
    saveProgress(this.progress);
    this.events.onHud?.();
    return this.progress.muted;
  }

  /* ------------------------------ internals ------------------------------ */

  private createState(mode: FlapMode, index: number): FlapMatch {
    this.levelIndex = clampLevel(index);
    this.mode = mode;
    this.reported = false;
    this.accumulator = 0;
    this.runCounter += 1;
    const seed = ((this.levelIndex * 2654435761) ^ (this.runCounter * 0x9e3779b9)) >>> 0;
    return createMatch({
      levelIndex: this.levelIndex,
      level: levelConfig(this.levelIndex),
      mode,
      seed,
    });
  }

  private finish(): void {
    if (this.reported) return;
    const st = this.state;
    const cleared = st.phase === "clear";
    if (!cleared && st.phase !== "over") return;
    this.reported = true;

    const score = st.passed;
    const previousBest = this.progress.bestScore;
    if (!this.practice) {
      if (this.mode === "campaign" && cleared) {
        this.progress.unlocked = Math.max(this.progress.unlocked, clampLevel(this.levelIndex + 1));
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.clears += 1;
      }
      if (!st.cheated) this.progress.bestScore = Math.max(this.progress.bestScore, score);
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onResult?.({
      kind: cleared ? "clear" : "over",
      mode: this.mode,
      level: this.levelIndex,
      score,
      best: this.progress.bestScore,
      newBest: !st.cheated && !this.practice && this.progress.bestScore > previousBest,
      medal: this.mode === "endless" ? medalFor(score) : null,
      cleared,
      reason: st.deathReason,
      cheated: st.cheated,
      endless: this.mode === "endless",
      campaignComplete: cleared && this.levelIndex === CAMPAIGN_LEVELS,
    });
  }
}
