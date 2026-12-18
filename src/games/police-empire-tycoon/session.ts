/*
 * Police Empire campaign session: level lifecycle, saved progress, best
 * value and match bookkeeping. Rules live in logic.ts, rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; the legacy policeEmpire* keys are
 * intentionally ignored and reset.
 */
import {
  MAX_LEVEL,
  MAX_PREDEFINED,
  applyAction,
  applyCheat,
  createState,
  levelLabel,
  levelSeed,
  mulberry32,
  tickSim,
  type ActionType,
  type PoliceCheatId,
  type PoliceLevel,
  type PoliceResult,
  type PoliceState,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.police-empire-tycoon";
const SCHEMA = 1;

interface Progress {
  schema: number;
  unlocked: number;
  /** Best finishing time (seconds, lower is better) per level. */
  bestByLevel: Record<string, number>;
  bestValue: number;
}

export interface PoliceSessionEvents {
  onHud?: () => void;
  onEnd?: (result: PoliceResult) => void;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestByLevel: {}, bestValue: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [key, entry] of Object.entries(raw.bestByLevel)) {
        const value = Math.floor(Number(entry) || 0);
        if (value > 0) bestByLevel[key] = value;
      }
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestByLevel,
      bestValue: Math.max(0, Math.floor(Number(raw.bestValue) || 0)),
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

export class PoliceSession {
  levelIndex = 1;
  state: PoliceState;
  paused = false;

  private progress: Progress;
  private rng: () => number;
  private reported = false;
  private readonly events: PoliceSessionEvents;

  constructor(events: PoliceSessionEvents = {}, options: { level?: number } = {}) {
    this.events = events;
    this.progress = loadProgress();
    // No HUD/result events here: the scene attaches after construction.
    this.levelIndex = clampLevel(options.level ?? this.progress.unlocked);
    this.state = createState(levelConfig(this.levelIndex));
    this.rng = mulberry32(levelSeed(this.state.def.id));
  }

  get level(): PoliceLevel {
    return this.state.def;
  }

  get endless(): boolean {
    return this.levelIndex > MAX_PREDEFINED;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestValue(): number {
    return this.progress.bestValue;
  }

  /** Best finishing time on the current level, when it has been beaten. */
  get bestTick(): number | null {
    return this.progress.bestByLevel[String(this.levelIndex)] ?? null;
  }

  get label(): string {
    return levelLabel(this.levelIndex);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  canAct(): boolean {
    return !this.paused && this.state.phase === "play";
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.state = createState(levelConfig(this.levelIndex));
    this.rng = mulberry32(levelSeed(this.state.def.id));
    this.reported = false;
    this.paused = false;
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatStart(index: number): void {
    this.start(index);
    this.state.cheated = true;
    this.events.onHud?.();
  }

  /** Advances one simulated second (the legacy one-second tick). */
  tick(): void {
    if (!this.canAct()) return;
    const result = tickSim(this.state, this.rng);
    this.events.onHud?.();
    if (result) this.settle(result);
  }

  action(action: ActionType): boolean {
    if (!this.canAct()) return false;
    const ok = applyAction(this.state, action, this.rng);
    this.events.onHud?.();
    return ok;
  }

  cheat(cheat: PoliceCheatId): void {
    if (this.state.phase !== "play") return;
    applyCheat(this.state, cheat);
    this.events.onHud?.();
    if (this.state.result) this.settle(this.state.result);
  }

  private settle(result: PoliceResult): void {
    if (this.reported) return;
    this.reported = true;
    if (result.win && !this.state.cheated) {
      const key = String(this.levelIndex);
      const previous = this.progress.bestByLevel[key] ?? 0;
      if (!previous || this.state.tick < previous) this.progress.bestByLevel[key] = this.state.tick;
      if (this.levelIndex >= this.progress.unlocked) {
        this.progress.unlocked = Math.min(MAX_LEVEL, this.levelIndex + 1);
      }
      this.progress.bestValue = Math.max(this.progress.bestValue, result.value);
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onEnd?.(result);
  }
}

export { STORAGE_KEY };
