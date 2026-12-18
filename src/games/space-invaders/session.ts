/*
 * Space Invaders play session: campaign progress, run lifecycle, cheats and
 * hint state. Rules and the simulation live in logic.ts; the Phaser scene
 * renders this state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy spaceInvadersBest /
 * spaceInvadersCampaignV1 keys are intentionally ignored (progress reset).
 */
import {
  type CheatFlags,
  type InputState,
  type InvaderLevel,
  type InvaderMatch,
  type InvaderMode,
  anyCheats,
  buildInvaderLevel,
  clamp,
  createMatch,
  defaultCheats,
  hintLine,
  stepMatch,
} from "./logic";
import { CAMPAIGN_LEVELS, isEndless, levelConfig } from "./levels";
import type { InvaderOnline, InvaderOnlineState, InvaderShield } from "./online";

const STORAGE_KEY = "gamespace.v2.space-invaders";
const SCHEMA = 1;
export const STEP = 1 / 60;
const MAX_LEVEL = 9999;

export interface InvaderResult {
  level: number;
  name: string;
  mode: InvaderMode;
  win: boolean;
  draw: boolean;
  score: number;
  other: number;
  best: number;
  newBest: boolean;
  reason: string;
  cheated: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface InvaderSessionEvents {
  onHud?: () => void;
  onResult?: (result: InvaderResult) => void;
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

/** Reads the phase through a helper so TS does not keep a stale narrowing after stepMatch. */
function isOver(state: InvaderMatch): boolean {
  return state.phase === "over";
}

export class InvaderSession {
  levelIndex: number;
  mode: InvaderMode = "solo";
  state: InvaderMatch;
  hintOn = false;
  cheats: CheatFlags = defaultCheats();
  online: InvaderOnline | null = null;
  shields: InvaderShield[] = [];

  private progress: Progress;
  private readonly events: InvaderSessionEvents;
  private reported = false;
  private accumulator = 0;

  constructor(events: InvaderSessionEvents = {}) {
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
    return this.state.lvl.name || levelConfig(this.levelIndex).name;
  }

  get over(): boolean {
    return this.state.phase === "over";
  }

  get hint(): string {
    return hintLine(this.state);
  }

  /* ------------------------------ lifecycle ------------------------------ */

  start(mode: InvaderMode, index = this.levelIndex): void {
    this.state = this.createState(mode, index);
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.mode, this.levelIndex);
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start("solo", 1);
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
    // A jumped run is a practice run: never unlock or save a best.
    this.state.cheated = true;
    return true;
  }

  /* -------------------------------- online ------------------------------- */

  setOnline(online: InvaderOnline): void {
    this.online = online;
    this.events.onHud?.();
  }

  /**
   * Adopts a host snapshot: guests render it, the host keeps its live state in
   * sync. `emit` is false for the host's per-tick sync to avoid HUD churn.
   */
  applyOnlineState(state: InvaderOnlineState, emit = true): void {
    this.state = state.match;
    this.shields = state.shields;
    this.levelIndex = clampLevel(state.match.level);
    this.mode = state.match.mode;
    if (emit) this.events.onHud?.();
  }

  /* -------------------------------- input -------------------------------- */

  /** Advances the simulation in fixed 1/60 s steps and reports the result once. */
  advance(dtReal: number, input: InputState): void {
    if (isOver(this.state)) {
      this.finish();
      return;
    }
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8) {
      stepMatch(this.state, STEP, input);
      this.accumulator -= STEP;
      steps += 1;
      if (this.state.cleared) {
        this.advanceLevel();
        break;
      }
      if (isOver(this.state)) break;
    }
    if (steps >= 8) this.accumulator = 0;
    if (isOver(this.state)) this.finish();
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: keyof CheatFlags): boolean {
    if (this.state.phase === "over") return this.cheats[key];
    this.cheats[key] = !this.cheats[key];
    this.state.cheats[key] = this.cheats[key];
    if (this.cheats[key]) this.state.cheated = true;
    if (key === "nobombs" && this.cheats.nobombs) this.state.bombs.length = 0;
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatLife(): void {
    if (this.state.phase === "over") return;
    const slot = this.state.slots[this.state.active === 1 ? 1 : 0];
    slot.lives = Math.min(slot.lives + 1, 5);
    this.state.cheated = true;
    this.events.onHud?.();
  }

  cheatSkip(): void {
    if (this.state.phase === "over") return;
    this.state.cheated = true;
    this.levelIndex = clampLevel(this.levelIndex + 1);
    this.loadFormation(this.levelIndex, `LEVEL ${this.levelIndex}`);
    this.events.onHud?.();
  }

  cheatReset(): void {
    this.cheats = defaultCheats();
    this.state.cheats = { ...this.cheats };
    this.events.onHud?.();
  }

  get cheatsActive(): boolean {
    return anyCheats(this.cheats);
  }

  /* ------------------------------- internals ------------------------------ */

  private createState(mode: InvaderMode, index: number): InvaderMatch {
    this.levelIndex = clampLevel(index);
    this.mode = mode;
    this.hintOn = false;
    this.reported = false;
    this.accumulator = 0;
    return createMatch({
      mode,
      levelIndex: this.levelIndex,
      level: levelConfig(this.levelIndex),
      cheats: { ...this.cheats },
    });
  }

  /** Rebuilds the formation after a clear or a cheat skip. */
  private loadFormation(index: number, message: string): void {
    const st = this.state;
    const lvl: InvaderLevel = buildInvaderLevel(levelConfig(index));
    st.level = index;
    st.lvl = lvl;
    st.aliveN = lvl.count;
    st.ox = 0;
    st.oy = 0;
    st.dir = 1;
    st.bullets.length = 0;
    st.bombs.length = 0;
    st.bombT = 0.9;
    st.cleared = false;
    st.msg = message;
    st.msg2 = `Level ${index} \u00b7 ${lvl.name}`;
    st.msgT = Math.max(st.msgT, 1.1);
  }

  private advanceLevel(): void {
    const st = this.state;
    this.levelIndex = st.level;
    if (st.mode === "solo" && !st.cheated) {
      this.progress.unlocked = Math.max(this.progress.unlocked, clampLevel(this.levelIndex));
      saveProgress(this.progress);
    }
    this.loadFormation(this.levelIndex, st.msg || `LEVEL ${this.levelIndex}`);
    this.events.onHud?.();
  }

  private finish(): void {
    if (this.reported) return;
    this.reported = true;
    const st = this.state;
    const solo = st.mode === "solo";
    const winner = st.winner;
    const win = winner === 0;
    const draw = winner === 2;
    const score = st.slots[0].score;
    const other = st.slots[1].score;
    const previousBest = this.progress.bestScore;
    const saves = !st.cheated;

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
      mode: st.mode,
      win,
      draw,
      score,
      other,
      best: this.progress.bestScore,
      newBest: saves && solo && score > previousBest,
      reason: st.reason,
      cheated: st.cheated,
      campaignComplete: solo && win && this.levelIndex >= CAMPAIGN_LEVELS,
      endless: isEndless(this.levelIndex),
    });
  }
}
