/*
 * Tank Battle play session: campaign progress, battle lifecycle, cheats and
 * hint state. Rules/combat/bot AI live in logic.ts; the Phaser scene renders
 * this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy tankBattleCampaignV1
 * and tankBattleBest keys are intentionally ignored (the migration resets
 * progress).
 */
import {
  type CheatFlags,
  type RandomFn,
  type TankAction,
  type TankState,
  decideBot,
  hintLine,
  newGameFromLevel,
  reduce,
  scoreOf,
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
  score: number;
  best: number;
  newBest: boolean;
  turns: number;
  campaignComplete: boolean;
  endless: boolean;
}

export interface TankSessionEvents {
  onHud?: () => void;
  onEnd?: (result: TankResult) => void;
}

export interface TankSessionDeps {
  random?: RandomFn;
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
  readonly cheats: CheatFlags = { god: false, ap: false, onehit: false, freeze: false };
  readonly random: RandomFn;

  private progress: TankProgress;
  private readonly events: TankSessionEvents;
  private tallied = false;

  constructor(events: TankSessionEvents = {}, deps: TankSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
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
    return newGameFromLevel(buildLevel(this.levelIndex), this.random, "playing");
  }

  /* ------------------------------ campaign ------------------------------- */

  /** Loads a level and starts a fresh battle. Emits nothing. */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = this.createState();
    this.hintOn = false;
    this.tallied = false;
  }

  restart(): void {
    this.load(this.levelIndex);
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

  /* -------------------------------- input -------------------------------- */

  /** Applies one reducer action; notifies HUD and the end event. */
  apply(action: TankAction, actor = 0): boolean {
    if (this.tallied) return false;
    this.state = reduce(this.state, action, actor, {
      solo: true,
      cheats: this.cheats,
      rand: this.random,
    });
    this.events.onHud?.();
    if (this.state.phase === "over") this.finish();
    return true;
  }

  /** Runs one bot decision for the red tank. */
  botAct(frozen = false): boolean {
    if (this.tallied) return false;
    const action = decideBot(this.state, 1, this.random, frozen);
    if (!action) return false;
    return this.apply(action, 1);
  }

  move(dirs: readonly number[]): void {
    this.apply({ type: "move", dirs: [...dirs] }, 0);
  }

  aim(dir: number): void {
    this.apply({ type: "aim", dir: dir < 0 ? 3 : dir % 4 }, 0);
  }

  aimRelative(delta: number): void {
    const me = this.state.tanks[0];
    if (!me) return;
    this.aim((me.dir + delta + 4) % 4);
  }

  fire(dir: number): void {
    this.apply({ type: "fire", dir: dir < 0 ? 0 : dir % 4 }, 0);
  }

  fireCurrent(): void {
    const me = this.state.tanks[0];
    if (me) this.fire(me.dir);
  }

  endTurn(): void {
    this.apply({ type: "end" }, 0);
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: keyof CheatFlags): boolean {
    this.cheats[key] = !this.cheats[key];
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatAction(op: "heal" | "clear" | "skip"): void {
    this.apply({ type: "cheat", op }, 0);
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
    const score = scoreOf(state, 0);
    const previousBest = this.progress.bestScore;

    if (won) {
      this.progress.wins += 1;
      this.progress.bestScore = Math.max(this.progress.bestScore, score);
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.level = Math.min(MAX_LEVEL, Math.max(this.progress.level, this.levelIndex + 1));
    } else if (!draw) {
      this.progress.losses += 1;
    }
    saveProgress(this.progress);

    const result: TankResult = {
      level: this.levelIndex,
      name: this.state.levelName,
      won,
      draw,
      score,
      best: this.progress.bestScore,
      newBest: won && score > previousBest,
      turns: state.turnCount,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    };
    this.events.onHud?.();
    this.events.onEnd?.(result);
  }
}
