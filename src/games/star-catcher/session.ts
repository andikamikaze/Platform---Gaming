/*
 * Star Catcher play session: campaign progress, run lifecycle and cheats.
 * Rules and the simulation live in logic.ts; the Phaser scene renders this
 * state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy starCatcherBest /
 * starCatcherCampaign_v1 keys are intentionally ignored (progress reset).
 */
import {
  type CheatFlags,
  HEALTH,
  type ShipInput,
  type StarMatch,
  type StarMode,
  clamp,
  createMatch,
  defaultCheats,
  finishSoloClear,
  stepMatch,
} from "./logic";
import { CAMPAIGN_LEVELS, isEndless, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.star-catcher";
const SCHEMA = 1;
export const STEP = 1 / 60;
const MAX_LEVEL = 9999;

export interface StarResult {
  kind: "clear" | "over";
  level: number;
  name: string;
  mode: StarMode;
  win: boolean;
  draw: boolean;
  score: number;
  best: number;
  newBest: boolean;
  reason: string;
  gained: number;
  left: number;
  cheated: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface StarSessionEvents {
  onHud?: () => void;
  onResult?: (result: StarResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestScore: number;
  bestLevel: number;
  clears: number;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 0, clears: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      clears: Math.max(0, Math.floor(Number(raw.clears) || 0)),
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

export class StarCatcherSession {
  levelIndex: number;
  mode: StarMode = "solo";
  state: StarMatch;
  cheats: CheatFlags = defaultCheats();

  private progress: Progress;
  private readonly events: StarSessionEvents;
  private reported = false;
  private accumulator = 0;
  private runCounter = 0;
  private practice = false;

  constructor(events: StarSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    // createMatch never emits: the scene's session field is not assigned yet.
    this.state = this.createState("solo", this.levelIndex);
  }

  /* ------------------------------- getters ------------------------------- */

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get clears(): number {
    return this.progress.clears;
  }

  get endless(): boolean {
    return isEndless(this.levelIndex);
  }

  get levelName(): string {
    return levelConfig(this.levelIndex).name;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  start(mode: StarMode, index = this.levelIndex): void {
    this.cheats = defaultCheats();
    this.practice = false;
    this.state = this.createState(mode, index);
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.mode, this.levelIndex);
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start("solo", 1);
  }

  next(): void {
    const score = this.state.score;
    const cheats = { ...this.state.cheats };
    this.state = this.createState(this.mode, this.levelIndex + 1);
    this.state.score = score;
    this.state.cheats = cheats;
    this.cheats = { ...cheats };
    this.events.onHud?.();
  }

  load(index: number): boolean {
    if (index < 1 || index > MAX_LEVEL) return false;
    this.start(this.mode, index);
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatGoTo(index: number): boolean {
    if (!this.load(Math.max(1, Math.floor(index)))) return false;
    this.practice = true;
    this.state.cheated = true;
    return true;
  }

  /* -------------------------------- input -------------------------------- */

  /** Advances the simulation in fixed 1/60 s steps and reports the result once. */
  advance(dtReal: number, input: ShipInput): void {
    if (this.reported) return;
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8) {
      stepMatch(this.state, STEP, input);
      this.accumulator -= STEP;
      steps += 1;
      if (this.state.phase === "clear" || this.state.phase === "over") break;
    }
    if (steps >= 8) this.accumulator = 0;
    if (this.state.phase === "clear" || this.state.phase === "over") this.finish();
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: keyof CheatFlags): boolean {
    const st = this.state;
    if (st.phase === "clear" || st.phase === "over") return st.cheats[key];
    st.cheats[key] = !st.cheats[key];
    if (st.cheats[key]) st.cheated = true;
    this.cheats = { ...st.cheats };
    this.events.onHud?.();
    return st.cheats[key];
  }

  cheatTime(): void {
    const st = this.state;
    if (st.phase === "clear" || st.phase === "over") return;
    st.cfg.timeMs += 10000;
    st.cheated = true;
    this.events.onHud?.();
  }

  cheatHull(): void {
    const st = this.state;
    if (st.phase === "clear" || st.phase === "over") return;
    const ship = st.ships[0];
    if (ship) ship.hp = HEALTH;
    st.cheated = true;
    this.events.onHud?.();
  }

  cheatSkip(): void {
    const st = this.state;
    if (st.mode !== "solo" || st.phase !== "play") return;
    st.cheated = true;
    finishSoloClear(st);
    this.finish();
  }

  /* ------------------------------ internals ------------------------------ */

  private createState(mode: StarMode, index: number): StarMatch {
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
    const result = st.result;
    if (!result) return;
    this.reported = true;
    const previousBest = this.progress.bestScore;
    const solo = st.mode === "solo";
    const winner = result.kind === "over" ? result.winner : 0;
    const win = result.kind === "clear" || winner === 0;
    const draw = result.kind === "over" && winner === -1;

    if (!this.practice) {
      if (result.kind === "clear") {
        this.progress.unlocked = Math.max(this.progress.unlocked, clampLevel(this.levelIndex + 1));
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.clears += 1;
        if (!st.cheated) this.progress.bestScore = Math.max(this.progress.bestScore, st.score);
      } else if (solo && !st.cheated) {
        this.progress.bestScore = Math.max(this.progress.bestScore, st.score);
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onResult?.({
      kind: result.kind,
      level: this.levelIndex,
      name: levelConfig(this.levelIndex).name,
      mode: st.mode,
      win,
      draw,
      score: st.score,
      best: this.progress.bestScore,
      newBest: !st.cheated && this.progress.bestScore > previousBest,
      reason: result.kind === "over" ? result.reason : "",
      gained: result.kind === "clear" ? result.gained : 0,
      left: result.kind === "clear" ? result.left : 0,
      cheated: st.cheated,
      campaignComplete: result.kind === "clear" && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
    });
  }
}
