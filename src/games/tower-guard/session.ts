/*
 * Tower Guard campaign session: owns the current match, the speed/pause
 * flags and the campaign progress. Rules live in logic.ts, campaign data in
 * levels.ts. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy towerGuardCampaignV1 /
 * towerGuardBest keys are intentionally ignored so old progress never leaks
 * into the new campaign.
 */
import {
  TOWERS,
  applyAction,
  botAction,
  hintBuild,
  newMatch,
  stepSim,
  waveCleared,
  waveIsCleared,
  type BuildOption,
  type CheatKind,
  type MatchState,
  type Seat,
  type Shot,
  type TowerGuardAction,
  type TowerType,
} from "./logic";
import { levelData } from "./levels";
import type { TowerGuardOnline } from "./online";

export const PROGRESS_KEY = "gamespace.v2.tower-guard";
const SCHEMA = 1;
/** Simulation step in ms (the legacy loop runs at 25 steps/second). */
export const SIM_STEP_MS = 40;

export interface TowerGuardResult {
  level: number;
  name: string;
  endless: boolean;
  win: boolean;
  score: number;
  best: number;
  unlocked: number;
  bestLevel: number;
  cheated: boolean;
}

export interface TowerGuardEvents {
  onHud?: () => void;
  onResult?: (result: TowerGuardResult) => void;
}

export interface Progress {
  schema: number;
  unlocked: number;
  last: number;
  bestLevel: number;
  bestScore: number;
  best: Record<string, number>;
  wins: number;
  losses: number;
  helpSeen: boolean;
}

export function freshProgress(): Progress {
  return {
    schema: SCHEMA,
    unlocked: 1,
    last: 1,
    bestLevel: 0,
    bestScore: 0,
    best: {},
    wins: 0,
    losses: 0,
    helpSeen: false,
  };
}

export function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(PROGRESS_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, number> = {};
    if (raw.best && typeof raw.best === "object") {
      for (const [key, value] of Object.entries(raw.best)) {
        const score = Math.max(0, Math.floor(Number(value) || 0));
        if (score > 0) best[key] = score;
      }
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      last: Math.max(1, Math.floor(Number(raw.last) || 1)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      best,
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
      helpSeen: Boolean(raw.helpSeen),
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class TowerGuardSession {
  levelIndex = 1;
  state: MatchState;
  speed = 1;
  paused = false;
  online: TowerGuardOnline | null = null;

  private progress: Progress;
  private readonly events: TowerGuardEvents;
  private practice = false;
  private reported = false;
  private accumulator = 0;
  private shots: Shot[] = [];

  constructor(events: TowerGuardEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    // start() never emits: the scene is not assigned yet in the constructor.
    this.state = newMatch(levelData(this.levelIndex), this.levelIndex);
  }

  /* ------------------------------ progress -------------------------------- */

  get progressData(): Progress {
    return this.progress;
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

  get wins(): number {
    return this.progress.wins;
  }

  get losses(): number {
    return this.progress.losses;
  }

  get helpSeen(): boolean {
    return this.progress.helpSeen;
  }

  get bestForLevel(): number {
    return this.progress.best[String(this.levelIndex)] ?? 0;
  }

  get endless(): boolean {
    return this.state.endless;
  }

  get over(): boolean {
    return this.state.over;
  }

  markHelpSeen(): void {
    if (this.progress.helpSeen) return;
    this.progress.helpSeen = true;
    saveProgress(this.progress);
  }

  /* -------------------------------- online -------------------------------- */

  get onlineMode(): boolean {
    return this.online !== null;
  }

  setOnline(online: TowerGuardOnline): void {
    this.online = online;
    this.events.onHud?.();
  }

  /**
   * Adopts the host's authoritative match. The host calls it every tick with
   * emit=false; guests call it once per snapshot so the HUD follows. Shots are
   * moved into the scene buffer and cleared from the rendered state.
   */
  applyOnlineState(state: MatchState, emit = true): void {
    const shots = state.shots;
    this.state = shots.length ? { ...state, shots: [] } : state;
    this.levelIndex = state.levelNum;
    if (shots.length) {
      this.shots.push(...shots);
      if (this.shots.length > 80) this.shots.splice(0, this.shots.length - 80);
    }
    if (emit) this.events.onHud?.();
  }

  /* ------------------------------ lifecycle ------------------------------- */

  start(index: number, practice = false): void {
    const level = Math.max(1, Math.floor(Number(index) || 1));
    this.levelIndex = level;
    this.state = newMatch(levelData(level), level);
    this.reported = false;
    this.accumulator = 0;
    this.shots = [];
    this.speed = 1;
    this.practice = practice;
    if (!practice) {
      this.progress.last = level;
      saveProgress(this.progress);
    }
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatGoTo(index: number): void {
    this.start(index, true);
    this.state.cheatsUsed = true;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  previous(): void {
    this.start(Math.max(1, this.levelIndex - 1));
  }

  load(index: number): void {
    this.start(index);
  }

  /** Pause menu: wipe progress and start the campaign over. No-op online. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  /* ------------------------------- actions -------------------------------- */

  apply(action: TowerGuardAction, seat: Seat = 0): string {
    const message = applyAction(this.state, action, seat);
    if (message) this.events.onHud?.();
    return message;
  }

  build(type: TowerType, c: number, r: number, seat: Seat = 0): string {
    return this.apply({ type: "build", t: type, c, r }, seat);
  }

  sell(id: number, seat: Seat = 0): string {
    return this.apply({ type: "sell", id }, seat);
  }

  ready(seat: Seat = 0): string {
    return this.apply({ type: "ready" }, seat);
  }

  cheat(kind: CheatKind, seat: Seat = 0): string {
    return this.apply({ type: "cheat", kind }, seat);
  }

  shuffle(): string {
    return this.apply({ type: "shuffle" });
  }

  toggleSpeed(): number {
    this.speed = this.speed === 1 ? 2 : 1;
    this.events.onHud?.();
    return this.speed;
  }

  setSpeed(speed: number): void {
    this.speed = speed === 2 ? 2 : 1;
  }

  /* --------------------------------- bot ---------------------------------- */

  /** Runs one bot decision when it is the bot's build turn. */
  botStep(): boolean {
    if (this.paused || this.state.over || this.state.phase !== "build") return false;
    const action = botAction(this.state);
    if (!action) return false;
    applyAction(this.state, action, 1);
    return true;
  }

  /* --------------------------------- hint --------------------------------- */

  hint(type: TowerType, seat: Seat = 0): BuildOption | null {
    if (this.state.over) return null;
    return hintBuild(this.state, seat, type);
  }

  /* -------------------------------- stepping ------------------------------ */

  /**
   * Advances the wave simulation. Shots are buffered for the scene so no
   * visual is lost between frames.
   */
  step(deltaSeconds: number): void {
    if (this.paused) return;
    const state = this.state;
    if (state.over) {
      this.finish();
      return;
    }
    if (state.phase !== "wave") return;
    this.accumulator += Math.min(deltaSeconds, 0.1) * this.speed;
    let guard = 0;
    while (this.accumulator >= SIM_STEP_MS / 1000 && guard < 12 && !this.state.over) {
      const next = stepSim(this.state, SIM_STEP_MS);
      this.shots.push(...next.shots);
      if (this.shots.length > 80) this.shots.splice(0, this.shots.length - 80);
      this.state = next;
      this.accumulator -= SIM_STEP_MS / 1000;
      guard += 1;
    }
    if (this.accumulator > 0.5) this.accumulator = 0;
    if (waveIsCleared(this.state)) {
      waveCleared(this.state);
      this.events.onHud?.();
    }
    if (this.state.over) this.finish();
  }

  drainShots(): Shot[] {
    if (!this.shots.length) return [];
    const out = this.shots;
    this.shots = [];
    return out;
  }

  /* -------------------------------- result -------------------------------- */

  private finish(): void {
    if (this.reported || !this.state.over) return;
    this.reported = true;
    const win = this.state.won;
    const score = this.state.earned[0];
    const saved = win && !this.state.cheatsUsed;
    if (saved) {
      const key = String(this.levelIndex);
      this.progress.best[key] = Math.max(this.progress.best[key] ?? 0, score);
      this.progress.bestScore = Math.max(this.progress.bestScore, score);
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.wins += 1;
      this.progress.last = this.levelIndex + 1;
      saveProgress(this.progress);
    } else if (!win && !this.practice) {
      this.progress.losses += 1;
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.state.levelName,
      endless: this.state.endless,
      win,
      score,
      best: this.bestForLevel,
      unlocked: this.progress.unlocked,
      bestLevel: this.progress.bestLevel,
      cheated: this.state.cheatsUsed,
    });
  }
}

/** Cost of a tower for the toolbar / cheats (free-build aware). */
export function towerCost(state: MatchState, type: TowerType): number {
  return state.cheats.free ? 0 : TOWERS[type].cost;
}
