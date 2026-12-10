/*
 * Stickman Beat 'Em Up play session: campaign progress, run lifecycle and
 * cheat plumbing. Rules/combat live in logic.ts; the Phaser scene renders this
 * state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * stickmanBeatEmUpCampaign_v1 / stickmanBeatEmUpBest keys are intentionally
 * ignored (the migration resets progress).
 */
import {
  type BeatEmUpLevel,
  type CheatAction,
  type CheatFlags,
  type CheatKey,
  type GameState,
  type InputState,
  type SimEvent,
  MAX_LEVEL,
  anyCheat,
  applyCheatAction,
  beginRun,
  cheatCount,
  clamp,
  createInitialState,
  stepSim,
  toggleCheat,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.stickman-beat-em-up";
const SCHEMA = 1;
const STEP = 1 / 60;

export interface BeatEmUpProgress {
  schema: number;
  /** First uncleared campaign level (the run resumes here). */
  unlocked: number;
  /** Best score per level number. */
  best: Record<string, number>;
  bestScore: number;
  clears: number;
}

export interface BeatEmUpResult {
  level: number;
  name: string;
  won: boolean;
  score: number;
  kos: number;
  timeSec: number;
  par: number;
  parHit: boolean;
  bestScore: number;
  newBest: boolean;
  campaignComplete: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface BeatEmUpSessionEvents {
  onHud?: () => void;
  onEnd?: (result: BeatEmUpResult) => void;
}

function freshProgress(): BeatEmUpProgress {
  return { schema: SCHEMA, unlocked: 1, best: {}, bestScore: 0, clears: 0 };
}

function loadProgress(): BeatEmUpProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<BeatEmUpProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, number> = {};
    if (raw.best && typeof raw.best === "object") {
      for (const [key, value] of Object.entries(raw.best)) {
        const numeric = Math.max(0, Math.floor(Number(value) || 0));
        if (numeric > 0) best[key] = numeric;
      }
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked)) || 1)),
      best,
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore)) || 0),
      clears: Math.max(0, Math.floor(Number(raw.clears)) || 0),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: BeatEmUpProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class BeatEmUpSession {
  levelIndex: number;
  level: BeatEmUpLevel;
  state: GameState;

  private progress: BeatEmUpProgress;
  private readonly events: BeatEmUpSessionEvents;
  private accumulator = 0;
  private eventsOut: SimEvent[] = [];
  private tallied = false;

  // Loaded silently: the scene's session field is not assigned during the
  // constructor, so emitting HUD/dialog events here would crash the play page.
  constructor(events: BeatEmUpSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    this.state = createInitialState(this.level, false, ["You"]);
  }

  /* ------------------------------- getters ------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestForLevel(): number {
    return this.progress.best[String(this.levelIndex)] ?? 0;
  }

  get clears(): number {
    return this.progress.clears;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get phase(): GameState["phase"] {
    return this.state.phase;
  }

  get cheats(): CheatFlags {
    return this.state.cheats;
  }

  get cheated(): boolean {
    return this.state.cheated;
  }

  get cheatsActive(): boolean {
    return anyCheat(this.state.cheats);
  }

  get activeCheatCount(): number {
    return cheatCount(this.state.cheats);
  }

  /* ------------------------------ campaign ------------------------------- */

  /**
   * Loads a level into a ready state. Emits nothing; callers refresh the HUD
   * after the session field is safely assigned.
   */
  load(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index) || 1));
    this.level = levelConfig(this.levelIndex);
    this.state = createInitialState(this.level, false, ["You"]);
    this.accumulator = 0;
    this.eventsOut = [];
    this.tallied = false;
  }

  /** Starts the ready level. Queues the intro events for the scene. */
  start(): void {
    if (this.state.phase !== "ready") return;
    const ev: SimEvent[] = [];
    beginRun(this.state, this.level, ev);
    this.eventsOut.push(...ev);
    this.accumulator = 0;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.start();
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.start();
    this.events.onHud?.();
  }

  previous(): void {
    this.load(this.levelIndex - 1);
    this.start();
    this.events.onHud?.();
  }

  goTo(index: number): boolean {
    if (index < 1 || index > MAX_LEVEL) return false;
    this.load(index);
    this.start();
    this.events.onHud?.();
    return true;
  }

  /** Restarts the stage, optionally keeping the active cheat toggles. */
  restartStage(keepCheats = false): void {
    const cheats = keepCheats ? { ...this.state.cheats } : null;
    this.load(this.levelIndex);
    if (cheats) {
      this.state.cheats = cheats;
      this.state.cheated = true;
    }
    this.start();
    this.events.onHud?.();
  }

  /* -------------------------------- input -------------------------------- */

  /** True once the run has ended (win or lose). A getter avoids narrowing the phase literal. */
  private get runOver(): boolean {
    return this.state.phase === "win" || this.state.phase === "lose";
  }

  /** Advances the fixed-step simulation and drains gameplay events. */
  advance(dtReal: number, input: InputState): void {
    if (this.state.phase !== "play") return;
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8 && this.state.phase === "play") {
      const ev: SimEvent[] = [];
      stepSim(this.state, this.level, [input, { l: false, r: false, j: false, a: false, s: false }], STEP, ev);
      this.eventsOut.push(...ev);
      this.accumulator -= STEP;
      steps += 1;
    }
    if (steps >= 8) this.accumulator = 0;
    if (this.runOver) this.finish();
  }

  /** Queued render events since the last call. */
  takeEvents(): SimEvent[] {
    const out = this.eventsOut;
    this.eventsOut = [];
    return out;
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    const on = toggleCheat(this.state.cheats, key);
    this.state.cheated = true;
    this.events.onHud?.();
    return on;
  }

  cheatAction(action: CheatAction): void {
    const ev: SimEvent[] = [];
    applyCheatAction(this.state, this.level, action, ev);
    this.state.cheated = true;
    this.eventsOut.push(...ev);
    this.events.onHud?.();
    if (this.state.phase === "win" || this.state.phase === "lose") this.finish();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private finish(): void {
    if (this.tallied) return;
    this.tallied = true;
    const S = this.state;
    const won = S.phase === "win";
    const previousBest = this.progress.bestScore;
    if (!S.cheated) {
      if (won) {
        const key = String(this.levelIndex);
        this.progress.best[key] = Math.max(this.progress.best[key] ?? 0, S.score);
        this.progress.bestScore = Math.max(this.progress.bestScore, S.score);
        this.progress.clears += 1;
        if (this.levelIndex >= this.progress.unlocked) {
          this.progress.unlocked = Math.min(MAX_LEVEL, this.levelIndex + 1);
        }
      } else if (S.score > this.progress.bestScore) {
        this.progress.bestScore = S.score;
      }
      saveProgress(this.progress);
    }
    const result: BeatEmUpResult = {
      level: this.levelIndex,
      name: this.level.name,
      won,
      score: S.score,
      kos: S.kos,
      timeSec: S.t,
      par: S.par,
      parHit: S.par > 0 && S.t <= S.par,
      bestScore: this.progress.bestScore,
      newBest: S.score > previousBest,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
      cheated: S.cheated,
    };
    this.events.onHud?.();
    this.events.onEnd?.(result);
  }
}
