/*
 * Marble Blast play session: campaign progress, score/best, cheats and the
 * continuous model that logic.ts drives. Progress uses the gamespace.v2
 * namespace; legacy keys are intentionally ignored.
 */
import {
  applyCheat,
  createModel,
  findHint,
  fireShot,
  stepModel,
  swapShot,
  type CheatKey,
  type Hint,
  type MarbleModel,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, levelSeed, rulesOf, type MarbleBlastLevel } from "./levels";

const STORAGE_KEY = "gamespace.v2.marble-blast";
const SCHEMA = 1;

export interface MarbleProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
  seenHelp: boolean;
}

export interface MarbleResult {
  level: number;
  score: number;
  kind: "drain";
  best: boolean;
  cheated: boolean;
}

export interface MarbleSessionEvents {
  onHud?: () => void;
  onResult?: (result: MarbleResult) => void;
}

export class MarbleBlastSession {
  levelIndex = 1;
  level: MarbleBlastLevel;
  model: MarbleModel;

  private progress: MarbleProgress;
  private readonly events: MarbleSessionEvents;
  private resultSent = false;
  private clearHandled = false;
  private practice = false;

  constructor(events: MarbleSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = Math.max(1, this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.model = createModel(rulesOf(this.level), this.levelIndex, levelSeed(this.levelIndex));
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  /** Best score including the current run when it was not cheated. */
  get displayBest(): number {
    return Math.max(this.progress.bestScore, this.model.cheated ? 0 : this.model.score);
  }

  get seenHelp(): boolean {
    return this.progress.seenHelp;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress = { ...this.progress, seenHelp: true };
    saveProgress(this.progress);
  }

  private load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.model = createModel(rulesOf(this.level), this.levelIndex, levelSeed(this.levelIndex));
    this.resultSent = false;
    this.clearHandled = false;
    this.practice = false;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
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

  /** Loads any level for practice; progress, best and unlocks are never saved. */
  cheatJump(index: number): void {
    this.load(index);
    this.practice = true;
    this.model.cheated = true;
    this.events.onHud?.();
  }

  /** Advances the chain; auto-advances after a clear and reports a drain once. */
  tick(dt: number): void {
    stepModel(this.model, dt);
    const phase = this.model.phase;
    if (phase === "clear") {
      if (!this.clearHandled) {
        this.clearHandled = true;
        this.saveLevelClear();
        this.events.onHud?.();
      }
      if (this.model.clearT <= 0) {
        this.load(this.levelIndex + 1);
        this.events.onHud?.();
      }
    } else if (phase === "end") {
      this.finishRun();
    }
  }

  fire(angle: number): boolean {
    return fireShot(this.model, angle);
  }

  swap(): boolean {
    return swapShot(this.model);
  }

  hint(): Hint | null {
    return findHint(this.model);
  }

  toggleCheat(key: CheatKey): void {
    applyCheat(this.model, { key, on: !this.model.cheats[key] });
    this.events.onHud?.();
  }

  cheat(key: "blast" | "pushback" | "skip"): void {
    applyCheat(this.model, { key });
    this.events.onHud?.();
  }

  private saveLevelClear(): void {
    if (this.practice) return;
    const nextUnlock = Math.max(this.progress.unlocked, this.levelIndex + 1);
    const nextBest = this.model.cheated
      ? this.progress.bestScore
      : Math.max(this.progress.bestScore, this.model.score);
    if (nextUnlock !== this.progress.unlocked || nextBest !== this.progress.bestScore) {
      this.progress = { ...this.progress, unlocked: nextUnlock, bestScore: nextBest };
      saveProgress(this.progress);
    }
  }

  private finishRun(): void {
    if (this.resultSent) return;
    this.resultSent = true;
    let best = false;
    if (!this.practice && !this.model.cheated && this.model.score > this.progress.bestScore) {
      this.progress = { ...this.progress, bestScore: this.model.score };
      saveProgress(this.progress);
      best = true;
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      score: this.model.score,
      kind: "drain",
      best,
      cheated: this.model.cheated,
    });
  }
}

function freshProgress(): MarbleProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, seenHelp: false };
}

function loadProgress(): MarbleProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<MarbleProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: MarbleProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
