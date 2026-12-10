/*
 * Campaign state for one Dots and Boxes run: board, history, cheats, bot and
 * progress. Rules live in logic.ts, level data in levels.ts. Progress uses
 * the gamespace.v2 namespace; legacy dotsBoxes* keys are ignored.
 */
import {
  applySetup,
  cloneState,
  freeKeys,
  gainOf,
  meetsObjective,
  mixSeed,
  objectiveLabel,
  objectiveText,
  pickMove,
  playEdge,
  resolveStarter,
  scoreOf,
  seededRandom,
  type BoardState,
  type DotsObjective,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type DotsLevel } from "./levels";

const STORAGE_KEY = "gamespace.v2.dots-and-boxes";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  completed: number;
  bestLevel: number;
  bestScore: number;
}

export interface RoundResult {
  level: number;
  name: string;
  won: boolean;
  you: number;
  them: number;
  objective: DotsObjective;
  best: boolean;
  cheated: boolean;
}

export interface DotsEvents {
  onHud?: () => void;
  onRoundEnd?: (result: RoundResult) => void;
}

export interface DotsCheats {
  dumb: boolean;
  counts: boolean;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(9999, Math.floor(value) || 1));
}

export class DotsSession {
  levelIndex = 1;
  level: DotsLevel;
  state: BoardState;
  history: BoardState[] = [];
  hintKey: string | null = null;
  cheats: DotsCheats = { dumb: false, counts: false };
  cheated = false;

  private progress: Progress;
  private random: () => number;
  private hintRandom: () => number;
  private attempt = 0;
  private reported = false;
  private readonly events: DotsEvents;

  constructor(events: DotsEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    this.random = seededRandom(mixSeed(this.levelIndex, 1));
    this.hintRandom = seededRandom(mixSeed(this.levelIndex, 0x9e3779b9));
    this.state = applySetup(this.level, resolveStarter(this.level.turn, this.random));
  }

  /* ------------------------------- getters -------------------------------- */

  get over(): boolean {
    return this.state.over;
  }

  get canPlay(): boolean {
    return !this.state.over && this.state.turn === 1;
  }

  get you(): number {
    return scoreOf(this.state, 1);
  }

  get them(): number {
    return scoreOf(this.state, 2);
  }

  get remaining(): number {
    return this.state.size * this.state.size - this.state.claimed;
  }

  get freeKeys(): string[] {
    return freeKeys(this.state);
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get objectiveText(): string {
    return objectiveText(this.level.objective);
  }

  get objectiveLabel(): string {
    return objectiveLabel(this.level.objective);
  }

  get levelLabel(): string {
    return this.levelIndex > CAMPAIGN_LEVELS ? `${this.levelIndex} / \u221e` : `${this.levelIndex} / ${CAMPAIGN_LEVELS}`;
  }

  get modeLabel(): string {
    return this.levelIndex > CAMPAIGN_LEVELS ? "Endless" : "Campaign";
  }

  get turnLabel(): string {
    if (this.state.over) return "\u2013";
    return this.state.turn === 1 ? "You" : "Bot";
  }

  get objectiveMet(): boolean {
    return meetsObjective(this.level.objective, this.state);
  }

  get hasHistory(): boolean {
    return this.history.length > 0;
  }

  /* ------------------------------ lifecycle ------------------------------- */

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.attempt = 0;
    this.begin();
  }

  restart(): void {
    this.attempt += 1;
    this.begin();
  }

  next(): void {
    this.levelIndex = clampLevel(this.levelIndex + 1);
    this.attempt = 0;
    this.begin();
  }

  private begin(): void {
    this.level = levelConfig(this.levelIndex);
    this.random = seededRandom(mixSeed(this.levelIndex, this.attempt + 1));
    this.hintRandom = seededRandom(mixSeed(this.levelIndex, 0x9e3779b9 + this.attempt));
    this.state = applySetup(this.level, resolveStarter(this.level.turn, this.random));
    this.history = [];
    this.hintKey = null;
    this.reported = false;
    this.cheated = false;
    this.events.onHud?.();
  }

  /* -------------------------------- moves --------------------------------- */

  /** Draws one edge for the human. Returns the boxes it claimed, or null. */
  playHuman(key: string): number | null {
    if (!this.canPlay || !(key in this.state.edges) || this.state.edges[key]) return null;
    this.pushHistory();
    const result = playEdge(this.state, key, 1);
    if (!result) return null;
    this.state = result.state;
    this.hintKey = null;
    this.afterMove();
    return result.gained;
  }

  /** Plays one bot move (the scene schedules the delay). */
  botMove(): number | null {
    if (this.state.over || this.state.turn !== 2) return null;
    const key = pickMove(this.state, this.effectiveDumb(), this.random);
    if (!key) {
      this.state = { ...this.state, over: true };
      this.afterMove();
      return null;
    }
    const result = playEdge(this.state, key, 2);
    if (!result) return null;
    this.state = result.state;
    this.afterMove();
    return result.gained;
  }

  /** Best available move for the hint button. */
  hint(): string | null {
    if (!this.canPlay) return null;
    const key = pickMove(this.state, 0, this.hintRandom);
    this.hintKey = key;
    return key;
  }

  /** Cheat: claim every box that is immediately claimable. */
  autoClaim(): number {
    if (!this.canPlay) return 0;
    const hasGain = freeKeys(this.state).some((key) => gainOf(this.state, key) > 0);
    if (!hasGain) return 0;
    this.pushHistory();
    const before = this.state.claimed;
    let guard = 0;
    while (!this.state.over && guard < 1000) {
      guard += 1;
      const key = freeKeys(this.state).find((edge) => gainOf(this.state, edge) > 0);
      if (!key) break;
      const result = playEdge(this.state, key, 1);
      if (!result) break;
      this.state = result.state;
    }
    this.cheated = true;
    this.hintKey = null;
    this.afterMove();
    return this.state.claimed - before;
  }

  /** Cheat: restore the position before the last human action. */
  undo(): boolean {
    const previous = this.history.pop();
    if (!previous) return false;
    this.state = cloneState(previous);
    this.hintKey = null;
    this.reported = false;
    this.cheated = true;
    this.events.onHud?.();
    return true;
  }

  /** Cheat: hand the turn back to the player. */
  skipBot(): boolean {
    if (this.state.over || this.state.turn !== 2) return false;
    this.pushHistory();
    this.state = { ...cloneState(this.state), turn: 1 };
    this.cheated = true;
    this.events.onHud?.();
    return true;
  }

  toggleDumb(): boolean {
    this.cheats = { ...this.cheats, dumb: !this.cheats.dumb };
    this.cheated = true;
    return this.cheats.dumb;
  }

  toggleCounts(): boolean {
    this.cheats = { ...this.cheats, counts: !this.cheats.counts };
    return this.cheats.counts;
  }

  effectiveDumb(): number {
    if (this.cheats.dumb) return 1;
    return Math.max(0, Math.min(1, this.level.aiDumb));
  }

  /* -------------------------------- private ------------------------------- */

  private pushHistory(): void {
    this.history.push(cloneState(this.state));
    if (this.history.length > 120) this.history.shift();
  }

  private afterMove(): void {
    this.events.onHud?.();
    if (!this.state.over || this.reported) return;
    this.reported = true;

    const won = meetsObjective(this.level.objective, this.state);
    const you = this.you;
    const them = this.them;
    const best = won && you > this.progress.bestScore;

    if (won) {
      this.progress = {
        ...this.progress,
        unlocked: Math.max(this.progress.unlocked, this.levelIndex + 1),
        completed: Math.max(this.progress.completed, this.levelIndex),
        bestLevel: Math.max(this.progress.bestLevel, this.levelIndex),
        bestScore: Math.max(this.progress.bestScore, you),
      };
      saveProgress(this.progress);
    }

    this.events.onRoundEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      you,
      them,
      objective: this.level.objective,
      best,
      cheated: this.cheated,
    });
  }
}

/* -------------------------------- progress -------------------------------- */

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, completed: 0, bestLevel: 0, bestScore: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      completed: Math.max(0, Math.floor(Number(raw.completed) || 0)),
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
