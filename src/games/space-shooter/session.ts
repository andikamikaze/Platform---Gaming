/*
 * Space Shooter play session: campaign progress, match lifecycle, cheats and
 * hint state. Rules and the simulation live in logic.ts; the Phaser scene
 * renders this state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy spaceShooterBest /
 * spaceShooterCampaignV2 keys are intentionally ignored (progress reset).
 */
import {
  type CheatFlags,
  type InputState,
  type MatchMode,
  type MatchState,
  START_HP,
  clamp,
  createMatch,
  finishSector,
  hintLine,
  stepMatch,
} from "./logic";
import { CAMPAIGN_LEVELS, isEndless, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.space-shooter";
const SCHEMA = 1;
export const STEP = 1 / 60;
const MAX_LEVEL = 9999;

export interface SpaceResult {
  level: number;
  name: string;
  mode: MatchMode;
  win: boolean;
  draw: boolean;
  score: number;
  best: number;
  newBest: boolean;
  reason: string;
  cheated: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface SpaceSessionEvents {
  onHud?: () => void;
  onResult?: (result: SpaceResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestScore: number;
  wins: number;
  losses: number;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, wins: 0, losses: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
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

export class SpaceSession {
  levelIndex: number;
  mode: MatchMode = "solo";
  state: MatchState;
  hintOn = false;

  private progress: Progress;
  private readonly events: SpaceSessionEvents;
  private reported = false;
  private accumulator = 0;

  constructor(events: SpaceSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    // createState never emits: the scene's session field is not assigned yet.
    this.state = this.createState("solo", this.levelIndex);
  }

  /* ------------------------------- getters ------------------------------- */

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get wins(): number {
    return this.progress.wins;
  }

  get losses(): number {
    return this.progress.losses;
  }

  get endless(): boolean {
    return isEndless(this.levelIndex);
  }

  get levelName(): string {
    return levelConfig(this.levelIndex).name;
  }

  get over(): boolean {
    return this.state.phase === "over";
  }

  get hint(): string {
    return hintLine(this.state);
  }

  /* ------------------------------ lifecycle ------------------------------ */

  /** Starts a fresh match. Emits the HUD refresh once the scene is ready. */
  start(mode: MatchMode, index = this.levelIndex): void {
    this.state = this.createState(mode, index);
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.mode, this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(this.mode, 1);
  }

  next(): void {
    this.start(this.mode, this.levelIndex + 1);
  }

  previous(): void {
    this.start(this.mode, this.levelIndex - 1);
  }

  load(index: number): boolean {
    if (index < 1 || index > MAX_LEVEL) return false;
    this.start(this.mode, index);
    // A jumped sector is a practice run: never unlock or save a best.
    this.state.cheated = true;
    return true;
  }

  /* -------------------------------- input -------------------------------- */

  /** Advances the simulation in fixed 1/60 s steps and reports the result once. */
  advance(dtReal: number, inputs: readonly InputState[]): void {
    if (this.state.phase === "over") {
      this.finish();
      return;
    }
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8) {
      stepMatch(this.state, STEP, inputs);
      this.accumulator -= STEP;
      steps += 1;
    }
    if (steps >= 8) this.accumulator = 0;
    this.finishIfOver();
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: keyof CheatFlags): boolean {
    if (this.state.phase === "over") return this.state.cheats[key];
    this.state.cheats[key] = !this.state.cheats[key];
    if (this.state.cheats[key]) this.state.cheated = true;
    this.events.onHud?.();
    return this.state.cheats[key];
  }

  cheatHeal(): void {
    if (this.state.phase === "over") return;
    const player = this.state.players[0];
    if (player && player.alive) player.hp = START_HP;
    this.state.cheated = true;
    this.events.onHud?.();
  }

  cheatSkip(): void {
    if (this.state.phase === "over") return;
    this.state.cheated = true;
    finishSector(this.state, "Sector skipped (cheat).");
    this.finish();
  }

  /* ------------------------------- internals ------------------------------ */

  private finishIfOver(): void {
    if (this.state.phase !== "over") return;
    this.finish();
  }

  private createState(mode: MatchMode, index: number): MatchState {
    this.levelIndex = clampLevel(index);
    this.mode = mode;
    this.hintOn = false;
    this.reported = false;
    this.accumulator = 0;
    return createMatch({ levelIndex: this.levelIndex, level: levelConfig(this.levelIndex), mode });
  }

  private finish(): void {
    if (this.reported) return;
    this.reported = true;
    const state = this.state;
    const solo = state.mode === "solo";
    const winner = state.winner;
    const win = winner === 0;
    const draw = winner === -1;
    const score = state.players[0]?.score ?? 0;
    const previousBest = this.progress.bestScore;
    const saves = !state.cheated;

    if (saves && !draw && winner !== null) {
      this.progress.unlocked = Math.max(this.progress.unlocked, clampLevel(this.levelIndex + 1));
    }
    if (saves && solo) {
      this.progress.bestScore = Math.max(this.progress.bestScore, score);
      if (win) this.progress.wins += 1;
      else this.progress.losses += 1;
    }
    saveProgress(this.progress);

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.levelName,
      mode: state.mode,
      win,
      draw,
      score,
      best: this.progress.bestScore,
      newBest: saves && solo && score > previousBest,
      reason: state.reason,
      cheated: state.cheated,
      campaignComplete: win && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    });
  }
}
