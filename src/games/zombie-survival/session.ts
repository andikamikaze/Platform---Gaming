/*
 * Zombie Survival play session: campaign progress, run lifecycle, cheats and
 * hint state. Rules and the simulation live in logic.ts; the Phaser scene
 * renders this state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy zombieSurvivalBest and
 * zombieSurvivalCampaign_v1 keys are intentionally ignored (progress reset).
 */
import {
  type CheatAction,
  type CheatKey,
  type InputState,
  NO_INPUT,
  type RunState,
  type SkillId,
  cheatAction as applyCheat,
  createRun,
  hintLine,
  markCheated,
  pickDraftOption,
  startLevel,
  stepRun,
  toggleCheat,
} from "./logic";
import { CAMPAIGN_LEVELS, isEndless, levelConfig } from "./levels";
import type { ZombieOnline, ZombieOnlineState } from "./online";

const STORAGE_KEY = "gamespace.v2.zombie-survival";
const SCHEMA = 1;
const MAX_LEVEL = 9999;
export const STEP = 1 / 60;

export interface ZombieResult {
  level: number;
  name: string;
  score: number;
  best: number;
  newBest: boolean;
  kills: number;
  skills: number;
  cheated: boolean;
  endless: boolean;
}

export interface ZombieSessionEvents {
  onHud?: () => void;
  onResult?: (result: ZombieResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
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

export class ZombieSession {
  levelIndex: number;
  state: RunState;
  hintOn = false;
  /** Set only when the match was opened from a private room. */
  online: ZombieOnline | null = null;

  private progress: Progress;
  private readonly events: ZombieSessionEvents;
  private reported = false;
  private accumulator = 0;
  private serial = 0;
  private reportedClear = 0;
  private practice = false;

  constructor(events: ZombieSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.unlocked);
    // createRun never emits: the scene's session field is not assigned yet.
    this.state = this.build(this.levelIndex);
  }

  /* ------------------------------- getters ------------------------------- */

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get endless(): boolean {
    return isEndless(this.levelIndex);
  }

  get levelName(): string {
    return this.state.levelDef.name;
  }

  get over(): boolean {
    return this.state.phase === "over";
  }

  get hint(): string {
    return hintLine(this.state);
  }

  /* -------------------------------- online ------------------------------- */

  setOnline(online: ZombieOnline): void {
    this.online = online;
    this.events.onHud?.();
  }

  /**
   * Adopts a host snapshot: guests render it, the host keeps its live state in
   * sync. `emit` is false for the host's per-tick sync to avoid HUD churn.
   */
  applyOnlineState(state: ZombieOnlineState, emit = true): void {
    this.state = state.run;
    this.levelIndex = clampLevel(state.run.levelNum);
    if (emit) this.events.onHud?.();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  /** Starts a fresh run. Emits the HUD refresh once the scene is ready. */
  start(index = this.levelIndex): void {
    this.serial += 1;
    this.state = this.build(index);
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

  /** Starts a fresh roguelike run in the deterministic endless tiers. */
  startEndless(): void {
    this.start(CAMPAIGN_LEVELS + 1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  load(index: number): boolean {
    if (index < 1 || index > MAX_LEVEL) return false;
    this.start(index);
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): boolean {
    if (!this.load(index)) return false;
    this.practice = true;
    markCheated(this.state);
    return true;
  }

  /* -------------------------------- input -------------------------------- */

  /** Advances the simulation in fixed 1/60 s steps. */
  advance(dtReal: number, input: InputState = NO_INPUT): void {
    if (this.state.phase === "over") {
      this.finish();
      return;
    }
    const dt = Math.min(0.1, Math.max(0, dtReal));
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8) {
      this.stepOnce(input);
      this.accumulator -= STEP;
      steps += 1;
    }
    if (steps >= 8) this.accumulator = 0;
  }

  private stepOnce(input: InputState): void {
    const run = this.state;
    stepRun(run, STEP, input);
    if (run.clearedLevel !== null && run.clearedLevel > this.reportedClear) {
      this.reportedClear = run.clearedLevel;
      // Endless tiers (101+) never move campaign progress.
      if (run.clearedLevel <= CAMPAIGN_LEVELS && !this.practice) {
        this.progress.unlocked = clampLevel(Math.max(this.progress.unlocked, run.clearedLevel + 1));
        this.progress.bestLevel = Math.max(this.progress.bestLevel, run.clearedLevel);
        saveProgress(this.progress);
      }
    }
    if (run.pendingLevel !== null) {
      this.levelIndex = clampLevel(run.pendingLevel);
      startLevel(run, levelConfig(this.levelIndex), this.levelIndex);
      this.events.onHud?.();
    }
    if (run.phase === "over") this.finish();
  }

  pickDraft(id: SkillId): boolean {
    const picked = pickDraftOption(this.state, id);
    if (picked) {
      if (this.state.pendingLevel !== null) {
        this.levelIndex = clampLevel(this.state.pendingLevel);
        startLevel(this.state, levelConfig(this.levelIndex), this.levelIndex);
      }
      this.events.onHud?.();
    }
    return picked;
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  /* -------------------------------- cheats ------------------------------- */

  setCheat(key: CheatKey): boolean {
    const value = toggleCheat(this.state, key);
    this.events.onHud?.();
    return value;
  }

  runCheat(action: CheatAction): boolean {
    const done = applyCheat(this.state, action);
    this.events.onHud?.();
    return done;
  }

  /* ------------------------------- internals ------------------------------ */

  private build(index: number): RunState {
    this.levelIndex = clampLevel(index);
    this.reported = false;
    this.accumulator = 0;
    this.reportedClear = 0;
    this.hintOn = false;
    this.practice = false;
    const seed = ((this.levelIndex * 2654435761) ^ (this.serial * 0x9e3779b9) ^ 0x5f3759df) >>> 0;
    return createRun({ level: levelConfig(this.levelIndex), levelNum: this.levelIndex, seed });
  }

  private finish(): void {
    if (this.reported) return;
    this.reported = true;
    const run = this.state;
    const over = run.over;
    const score = over?.score ?? run.score;
    const previousBest = this.progress.bestScore;
    const saves = !run.cheated && !this.practice;
    if (saves && score > this.progress.bestScore) {
      this.progress.bestScore = score;
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.levelName,
      score,
      best: this.progress.bestScore,
      newBest: saves && score > previousBest,
      kills: over?.kills ?? run.kills,
      skills: over?.skills ?? 0,
      cheated: run.cheated,
      endless: this.endless,
    });
  }
}

export { STORAGE_KEY };
