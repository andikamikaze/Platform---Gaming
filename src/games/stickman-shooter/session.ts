/*
 * Stickman Shooter play session: campaign progress, match lifecycle, cheats and
 * event queue. Rules and the duel simulation live in logic.ts; the Phaser scene
 * renders this state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * stickmanShooterCampaignV1 / stickmanShooterBest keys are intentionally
 * ignored (progress reset).
 */
import {
  EMPTY_INPUT,
  type InputState,
  type MatchState,
  type ShooterCheatKey,
  type ShooterCheats,
  type SimEnv,
  type SimEvent,
  type StickmanShooterLevel,
  anyCheat,
  beginRound,
  cheatHeal,
  cheatWinRound,
  clamp,
  createMatch,
  diffFor,
  freshCheats,
  stepSim,
  toggleCheat as toggleCheatFlag,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.stickman-shooter";
const SCHEMA = 1;
const STEP = 1 / 60;
export const MAX_LEVEL = 9999;

export interface ShooterProgress {
  schema: number;
  /** Next campaign level to play. */
  unlocked: number;
  /** Highest level cleared. */
  bestLevel: number;
  /** Best duel score. */
  bestScore: number;
  /** Best score per level, keyed by level number. */
  bestByLevel?: Record<string, number>;
}

export interface ShooterResult {
  level: number;
  name: string;
  won: boolean;
  rounds: [number, number];
  round: number;
  score: number;
  bestScore: number;
  levelBest: number;
  newBest: boolean;
  campaignComplete: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface ShooterSessionEvents {
  onMatchEnd?: (result: ShooterResult) => void;
  onHud?: () => void;
}

function freshProgress(): ShooterProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, bestByLevel: {} };
}

function clampIndex(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return clamp(n, 1, MAX_LEVEL);
}

function loadProgress(): ShooterProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<ShooterProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [key, value] of Object.entries(raw.bestByLevel)) {
        const score = Math.max(0, Math.floor(Number(value) || 0));
        if (score > 0) bestByLevel[key] = score;
      }
    }
    return {
      schema: SCHEMA,
      unlocked: clampIndex(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      bestByLevel,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: ShooterProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class ShooterSession {
  levelIndex: number;
  level: StickmanShooterLevel;
  state: MatchState;
  cheats: ShooterCheats = freshCheats();

  private progress: ShooterProgress;
  private readonly events: ShooterSessionEvents;
  private accumulator = 0;
  private eventsOut: SimEvent[] = [];
  private lastEventId = 0;
  private tallied = false;
  private cheatUsed = false;
  private practice = false;

  constructor(events: ShooterSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    // createMatch never emits: the scene's session field is not assigned yet.
    this.state = this.createState();
  }

  /* ------------------------------- getters ------------------------------- */

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get levelBest(): number {
    return this.progress.bestByLevel?.[String(this.levelIndex)] ?? 0;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get cheated(): boolean {
    return this.cheatUsed || anyCheat(this.cheats);
  }

  get over(): boolean {
    return this.state.phase === "matchEnd";
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private createState(): MatchState {
    return createMatch({ level: this.level, seed: this.level.arena.seed || 1 });
  }

  /** Starts round 1 of the loaded level. */
  start(): void {
    if (this.state.phase !== "lobby") return;
    beginRound(this.state, 1);
    this.accumulator = 0;
    this.collectEvents();
    this.events.onHud?.();
  }

  /** Loads a level without starting it (the scene opens the pre-match dialog). */
  load(index: number): void {
    this.levelIndex = clampIndex(index);
    this.level = levelConfig(this.levelIndex);
    this.state = this.createState();
    this.accumulator = 0;
    this.eventsOut = [];
    this.lastEventId = 0;
    this.tallied = false;
    this.cheatUsed = false;
    this.practice = false;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.start();
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.start();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.start();
  }

  previous(): void {
    this.load(this.levelIndex - 1);
    this.start();
  }

  goTo(index: number): boolean {
    if (index < 1 || index > MAX_LEVEL) return false;
    this.load(index);
    this.start();
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatGoTo(index: number): boolean {
    if (!this.goTo(Math.max(1, Math.floor(index)))) return false;
    this.practice = true;
    this.cheatUsed = true;
    return true;
  }

  /* -------------------------------- input -------------------------------- */

  /** Advances the fixed-step duel and reports the match result once. */
  advance(dtReal: number, input: InputState): void {
    if (this.tallied) return;
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    const env: SimEnv = {
      vsBot: true,
      cheats: this.cheats,
      diff: diffFor(this.state.round, this.level.enemy),
    };
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8) {
      stepSim(this.state, [input, EMPTY_INPUT], STEP, env);
      this.collectEvents();
      this.accumulator -= STEP;
      steps += 1;
      if (this.state.phase === "matchEnd") break;
    }
    if (steps >= 8) this.accumulator = 0;
    if (this.state.phase === "matchEnd") this.finishMatch();
  }

  /** Queued render events since the last call. */
  takeEvents(): SimEvent[] {
    const out = this.eventsOut;
    this.eventsOut = [];
    return out;
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: ShooterCheatKey): boolean {
    const on = toggleCheatFlag(this.cheats, key);
    if (on) this.cheatUsed = true;
    this.events.onHud?.();
    return on;
  }

  cheatHeal(): void {
    cheatHeal(this.state);
    this.cheatUsed = true;
    this.collectEvents();
    this.events.onHud?.();
  }

  cheatWinRound(): void {
    cheatWinRound(this.state);
    this.cheatUsed = true;
    this.collectEvents();
    this.events.onHud?.();
  }

  /* ------------------------------ internals ------------------------------ */

  private collectEvents(): void {
    for (const event of this.state.ev) {
      if (event.i > this.lastEventId) {
        this.lastEventId = event.i;
        this.eventsOut.push(event);
      }
    }
  }

  private finishMatch(): void {
    if (this.tallied) return;
    this.tallied = true;
    const state = this.state;
    const won = state.matchWinner === 0;
    const score = state.score[0];
    const levelKey = String(this.levelIndex);
    const previousLevelBest = this.progress.bestByLevel?.[levelKey] ?? 0;
    const cheated = this.cheated || this.practice;

    if (!cheated) {
      if (won) {
        this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      }
      this.progress.bestScore = Math.max(this.progress.bestScore, score);
      this.progress.bestByLevel ??= {};
      this.progress.bestByLevel[levelKey] = Math.max(previousLevelBest, score);
      saveProgress(this.progress);
    }

    const result: ShooterResult = {
      level: this.levelIndex,
      name: this.level.name,
      won,
      rounds: [state.wins[0], state.wins[1]],
      round: state.round,
      score,
      bestScore: this.progress.bestScore,
      levelBest: this.progress.bestByLevel?.[levelKey] ?? previousLevelBest,
      newBest: !cheated && score > previousLevelBest,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
      cheated,
    };
    this.events.onHud?.();
    this.events.onMatchEnd?.(result);
  }
}
