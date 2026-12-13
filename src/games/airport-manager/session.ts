/*
 * Airport Manager campaign state: the running shift, campaign progress,
 * best score and sound preference. Pure TypeScript (no Phaser), so the
 * simulation can be driven headlessly by tests.
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  makeState,
  pickAutoClear,
  stepWorld,
  tryClear,
  forceDepart,
  type AutoClear,
  type CheatKey,
  type DepartResult,
  type SimResultReason,
  type SimState,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.airport-manager";
const SCHEMA = 1;
const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

interface Progress {
  schema: number;
  unlocked: number;
  bestByLevel: Record<string, number>;
  sound: boolean;
}

export type ShiftOutcome = "won" | "lost";

export interface ShiftResult {
  level: number;
  outcome: ShiftOutcome;
  reason: SimResultReason;
  score: number;
  best: number | null;
  cheated: boolean;
  endless: boolean;
}

export interface AirportSessionEvents {
  onResult?: (result: ShiftResult) => void;
  onHud?: () => void;
}

export class AirportSession {
  levelIndex = 1;
  state: SimState;
  cheated = false;

  private progress: Progress;
  private reported = false;
  private readonly events: AirportSessionEvents;

  constructor(events: AirportSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // No HUD/result events here: the scene attaches after construction.
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, this.progress.unlocked));
    this.state = makeState(levelConfig(this.levelIndex), this.levelIndex);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get soundOn(): boolean {
    return this.progress.sound;
  }

  get best(): number | null {
    const value = this.progress.bestByLevel[String(this.levelIndex)];
    return value !== undefined && Number.isFinite(value) ? value : null;
  }

  get levelLabel(): string {
    return this.endless ? `Endless ${this.levelIndex}` : `Level ${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index)));
    this.state = makeState(levelConfig(this.levelIndex), this.levelIndex);
    this.cheated = false;
    this.reported = false;
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  prev(): void {
    this.start(this.levelIndex - 1);
    this.events.onHud?.();
  }

  /** Advances the airport clock by `dtMs`. */
  tick(dtMs: number): void {
    if (this.reported) return;
    stepWorld(this.state, dtMs);
    if (this.state.result) this.settle();
  }

  clear(planeId: number, runway: number, gate: number): boolean {
    if (!tryClear(this.state, planeId, runway, gate)) return false;
    this.events.onHud?.();
    return true;
  }

  depart(planeId: number): DepartResult {
    const result = forceDepart(this.state, planeId);
    if (result === "collision") this.settle();
    else if (result === "ok") this.events.onHud?.();
    return result;
  }

  /** Informational hint: the best holding plane and a free runway/gate. */
  hint(): AutoClear | null {
    return pickAutoClear(this.state);
  }

  applyCheat(key: CheatKey): void {
    if (this.state.result) return;
    const cheats = this.state.cheats;
    if (key === "freeze") {
      cheats.freeze = !cheats.freeze;
      this.cheated = true;
    } else if (key === "fast") {
      cheats.fast = !cheats.fast;
      this.cheated = true;
    } else if (key === "slow") {
      cheats.slow = !cheats.slow;
      this.cheated = true;
    } else if (key === "reset") {
      this.state.delays = 0;
      this.cheated = true;
    } else if (key === "auto") {
      const pick = pickAutoClear(this.state);
      if (pick) {
        tryClear(this.state, pick.planeId, pick.runway, pick.gate);
        this.cheated = true;
      }
    } else if (key === "win") {
      this.cheated = true;
      this.state.result = { reason: "cheat" };
    }
    if (this.state.result) this.settle();
    this.events.onHud?.();
  }

  toggleSound(): boolean {
    this.progress.sound = !this.progress.sound;
    saveProgress(this.progress);
    return this.progress.sound;
  }

  private settle(): void {
    if (this.reported || !this.state.result) return;
    this.reported = true;
    const reason = this.state.result.reason;
    const won = reason === "done" || reason === "cheat";
    if (won) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(MAX_LEVEL, this.levelIndex + 1),
      );
      if (!this.cheated) {
        const previous = this.best;
        if (previous === null || this.state.score > previous) {
          this.progress.bestByLevel[String(this.levelIndex)] = this.state.score;
        }
      }
    }
    saveProgress(this.progress);
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      outcome: won ? "won" : "lost",
      reason,
      score: this.state.score,
      best: this.best,
      cheated: this.cheated,
      endless: this.endless,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestByLevel: {}, sound: true };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestByLevel ?? {})) {
      const score = Number(value);
      if (Number.isFinite(score) && score >= 0) bestByLevel[key] = Math.floor(score);
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      bestByLevel,
      sound: raw.sound !== false,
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
