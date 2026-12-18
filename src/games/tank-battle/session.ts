/*
 * Tank Battle play session: campaign progress, battle lifecycle, cheats and
 * hint state. The realtime simulation lives in logic.ts; the Phaser scene
 * renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy tankBattleCampaignV1
 * and tankBattleBest keys are intentionally ignored (the migration resets
 * progress).
 */
import {
  type CheatFlags,
  type PlayerInput,
  type RandomFn,
  type TankState,
  type WheelItem,
  applyCheat,
  buyWheelItem,
  hintLine,
  newGameFromLevel,
  scoreOf,
  setPlayerTank,
  updateWorld,
} from "./logic";
import { CAMPAIGN_LEVELS, buildLevel, levelConfig } from "./levels";
import type { TankLevel } from "./logic";

const STORAGE_KEY = "gamespace.v2.tank-battle";
const SCHEMA = 1;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export interface TankProgress {
  schema: number;
  /** Current campaign level. */
  level: number;
  /** Highest level cleared. */
  bestLevel: number;
  /** Best battle score. */
  bestScore: number;
  wins: number;
  losses: number;
}

export interface TankResult {
  level: number;
  name: string;
  won: boolean;
  draw: boolean;
  /** Why the battle ended. */
  reason: "clear" | "base" | "lives";
  score: number;
  best: number;
  newBest: boolean;
  /** Seconds the battle lasted. */
  time: number;
  /** End-of-level bonus for remaining lives and base HP. */
  bonus: number;
  campaignComplete: boolean;
  endless: boolean;
}

export interface TankSessionEvents {
  onHud?: () => void;
  onEnd?: (result: TankResult) => void;
}

export interface TankSessionDeps {
  random?: RandomFn;
  /** Starting tank tier chosen in the main menu. */
  startTier?: number;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): TankProgress {
  return { schema: SCHEMA, level: 1, bestLevel: 0, bestScore: 0, wins: 0, losses: 0 };
}

function loadProgress(): TankProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<TankProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: clampLevel(Number(raw.level) || 1),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: TankProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class TankSession {
  levelIndex: number;
  level: TankLevel;
  state: TankState;
  hintOn = false;
  readonly cheats: CheatFlags = { god: false, rapid: false, onehit: false, freeze: false };
  readonly random: RandomFn;

  private progress: TankProgress;
  private readonly events: TankSessionEvents;
  private startTier: number;
  private tallied = false;
  private practice = false;

  constructor(events: TankSessionEvents = {}, deps: TankSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
    this.startTier = Math.max(0, Math.floor(Number(deps.startTier) || 0));
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    this.level = levelConfig(this.levelIndex);
    // createState() emits nothing: the scene's session field is not assigned yet.
    this.state = this.createState();
  }

  /* ------------------------------- getters ------------------------------- */

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get wins(): number {
    return this.progress.wins;
  }

  get losses(): number {
    return this.progress.losses;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get canNavigate(): boolean {
    return this.levelIndex < MAX_LEVEL;
  }

  get playerScore(): number {
    return scoreOf(this.state, 0);
  }

  private createState(): TankState {
    const state = newGameFromLevel(buildLevel(this.levelIndex), this.random);
    setPlayerTank(state, this.startTier);
    return state;
  }

  /** Applies a new menu loadout now and to every following level. */
  setStartTier(tier: number): void {
    this.startTier = Math.max(0, Math.floor(Number(tier) || 0));
    setPlayerTank(this.state, this.startTier);
    this.events.onHud?.();
  }

  /* ------------------------------ campaign ------------------------------- */

  /** Loads a level and starts a fresh battle. Emits nothing. */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = this.createState();
    this.hintOn = false;
    this.tallied = false;
    this.practice = false;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  previous(): void {
    this.load(this.levelIndex - 1);
    this.events.onHud?.();
  }

  goTo(index: number): boolean {
    if (!Number.isFinite(index) || index < 1 || index > MAX_LEVEL) return false;
    this.load(Math.floor(index));
    this.events.onHud?.();
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.load(index);
    this.practice = true;
    this.events.onHud?.();
  }

  /* -------------------------------- input -------------------------------- */

  /** Advances the realtime simulation by one frame and ends the battle when it is over. */
  tick(dtMs: number, input: PlayerInput): void {
    if (this.tallied) return;
    updateWorld(this.state, dtMs, input, { cheats: this.cheats, rand: this.random });
    if (this.state.phase === "over") this.finish();
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: keyof CheatFlags): boolean {
    this.cheats[key] = !this.cheats[key];
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatAction(op: "heal" | "clear"): void {
    applyCheat(this.state, op);
    this.events.onHud?.();
  }

  /** Spends coins on a power-up wheel item. */
  buyWheel(item: WheelItem): boolean {
    const bought = buyWheelItem(this.state, item);
    if (bought) this.events.onHud?.();
    return bought;
  }

  /* --------------------------------- hint -------------------------------- */

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  hintText(): string {
    return hintLine(this.state, 0);
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private finish(): void {
    if (this.tallied) return;
    this.tallied = true;
    const state = this.state;
    const winner = state.winner;
    const won = winner === 0;
    const draw = winner === null;
    // Defending the eagle and staying alive pays out at the end of a level.
    const bonus = won ? state.lives * 500 + state.base.hp * 1000 : 0;
    if (bonus > 0) state.score[0] = (state.score[0] ?? 0) + bonus;
    const score = scoreOf(state, 0);
    const previousBest = this.progress.bestScore;

    if (!this.practice) {
      if (won) {
        this.progress.wins += 1;
        this.progress.bestScore = Math.max(this.progress.bestScore, score);
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.level = Math.min(MAX_LEVEL, Math.max(this.progress.level, this.levelIndex + 1));
      } else if (!draw) {
        this.progress.losses += 1;
      }
      saveProgress(this.progress);
    }

    const result: TankResult = {
      level: this.levelIndex,
      name: state.levelName,
      won,
      draw,
      reason: won ? "clear" : !state.base.alive ? "base" : "lives",
      score,
      best: this.progress.bestScore,
      newBest: won && score > previousBest,
      time: state.time,
      bonus,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    };
    this.events.onHud?.();
    this.events.onEnd?.(result);
  }
}
