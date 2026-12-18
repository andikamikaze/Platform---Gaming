/*
 * Alien Siege campaign session: owns the simulated GameState for the current
 * level, the campaign unlock/best-score progress and the result report.
 * Rules live in logic.ts; this file is the playable state around them.
 * No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; legacy alienSiegeBest_v2 /
 * alienSiegeCampaignV1 keys are intentionally ignored.
 */
import {
  type AlienSiegeConfig,
  type AlienSiegeLevel,
  type GameState,
  type PlayerAction,
  STEP,
  applyAction,
  createGame,
  stepGame,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, levelLabel } from "./levels";
import type { AlienOnlineState, AlienSiegeOnline } from "./online";

const STORAGE_KEY = "gamespace.v2.alien-siege";
const SCHEMA = 1;

export interface AlienSiegeResult {
  level: number;
  name: string;
  win: boolean;
  score: number;
  stars: number;
  kills: number;
  lostUnits: number;
  lostBuildings: number;
  time: number;
  cheated: boolean;
  best: number;
  message: string;
}

interface Progress {
  schema: number;
  unlocked: number;
  best: Record<string, number>;
  bestScore: number;
  wins: number;
  losses: number;
}

export interface AlienSiegeEvents {
  onHud?: () => void;
  onResult?: (result: AlienSiegeResult) => void;
}

export class AlienSiegeSession {
  levelIndex = 1;
  state: GameState | null = null;
  speed = 1;
  paused = false;
  online: AlienSiegeOnline | null = null;

  private progress: Progress;
  private readonly events: AlienSiegeEvents;
  private reported = false;
  private accumulator = 0;

  constructor(events: AlienSiegeEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // setup() never emits: the scene is not assigned yet.
    this.start(this.progress.unlocked);
  }

  /* ------------------------------- read state ------------------------------ */

  get level(): AlienSiegeLevel {
    return levelConfig(this.levelIndex);
  }

  get levelName(): string {
    return this.level.name;
  }

  get unlocked(): number {
    return this.progress.unlocked;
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

  get label(): string {
    return levelLabel(this.levelIndex);
  }

  get over(): boolean {
    return Boolean(this.state?.over);
  }

  bestFor(index = this.levelIndex): number {
    return this.progress.best[String(index)] ?? 0;
  }

  /* -------------------------------- lifecycle ------------------------------ */

  start(index: number): void {
    const level = Math.max(1, Math.floor(index));
    this.levelIndex = level;
    const data = levelConfig(level);
    const cfg: AlienSiegeConfig = {
      seed: data.seed,
      diff: data.diff,
      mission: data.mission,
      first: data.first,
      coop: false,
      base: "shared",
      slots: [0, 0],
      levelNum: level,
      levelDef: data,
    };
    this.state = createGame(cfg);
    this.reported = false;
    this.accumulator = 0;
    this.speed = 1;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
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

  /* --------------------------------- online -------------------------------- */

  setOnline(online: AlienSiegeOnline): void {
    this.online = online;
    this.events.onHud?.();
  }

  /** Adopts a host snapshot: guests render it, the host keeps its live state. */
  applyOnlineState(state: AlienOnlineState): void {
    this.state = state.game;
    this.levelIndex = Math.max(1, Math.floor(state.game.levelNum) || 1);
  }

  /* -------------------------------- gameplay ------------------------------- */

  apply(action: PlayerAction, actor = 0): void {
    if (!this.state) return;
    if (this.online) {
      this.online.sendAction(action);
      return;
    }
    applyAction(this.state, action, actor);
  }

  cheat(code: string): void {
    if (!this.state || this.online) return;
    if (code === "speed") {
      this.speed = this.speed >= 3 ? 1 : this.speed + 1;
      this.state.cheated = 1;
      return;
    }
    this.apply({ t: "cheat", c: code });
  }

  /** Advances the simulation in fixed 1/30s steps. Emits the result once. */
  step(deltaSeconds: number): void {
    const S = this.state;
    if (!S || this.paused || this.online) return;
    if (S.over) {
      if (!this.reported) this.finish(S);
      return;
    }
    this.accumulator += Math.min(deltaSeconds, 0.1) * this.speed;
    let guard = 0;
    while (this.accumulator >= STEP && guard < 9) {
      stepGame(S, STEP);
      this.accumulator -= STEP;
      guard += 1;
    }
    if (this.accumulator > STEP * 9) this.accumulator = 0;
    if (S.over && !this.reported) this.finish(S);
  }

  /* -------------------------------- internals ------------------------------ */

  private finish(S: GameState): void {
    this.reported = true;
    const win = S.over === "win";
    const score = S.score;
    const saved = win && !S.cheated;
    if (saved) {
      const key = String(this.levelIndex);
      this.progress.best[key] = Math.max(this.progress.best[key] ?? 0, score);
      this.progress.bestScore = Math.max(this.progress.bestScore, score);
      this.progress.unlocked = Math.min(9999, Math.max(this.progress.unlocked, this.levelIndex + 1));
      this.progress.wins += 1;
    } else if (!win) {
      this.progress.losses += 1;
    }
    saveProgress(this.progress);
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.levelName,
      win,
      score,
      stars: S.stars,
      kills: S.kills,
      lostUnits: S.lostU,
      lostBuildings: S.lostB,
      time: S.t,
      cheated: Boolean(S.cheated),
      best: this.bestFor(this.levelIndex),
      message: S.omsg,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, best: {}, bestScore: 0, wins: 0, losses: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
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
      unlocked: Math.max(1, Math.min(9999, Math.floor(Number(raw.unlocked) || 1))),
      best,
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

export { CAMPAIGN_LEVELS };
