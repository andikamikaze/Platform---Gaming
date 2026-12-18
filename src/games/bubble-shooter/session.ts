/*
 * Bubble Shooter play session: campaign progress, score/best, cheats and the
 * deterministic model that logic.ts drives.
 */
import {
  type BubbleMark,
  type BubbleModel,
  type BubbleState,
  type Hint,
  type ShotOutcome,
  colsIn,
  createModel,
  findFloating,
  findHint,
  isTargetMet,
  resolveShot,
} from "./logic";
import { CAMPAIGN_LEVELS, type BubbleShooterLevel, levelConfig, levelSeed } from "./levels";

const STORAGE_KEY = "gamespace.v2.bubble-shooter";
const SCHEMA = 1;

export interface BubbleProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
  seenHelp: boolean;
}

export interface BubbleResult {
  level: number;
  won: boolean;
  score: number;
  reason: string;
  best: boolean;
  cheated: boolean;
}

export interface BubbleSessionEvents {
  onHud?: () => void;
  onResult?: (result: BubbleResult) => void;
}

/** "12/100" inside the campaign, "101+" after it. */
export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

export function targetText(state: BubbleState): string {
  return state.target.type === "score" ? `Score ${state.target.value}` : "Clear board";
}

export class BubbleShooterSession {
  levelIndex = 1;
  level: BubbleShooterLevel;
  model: BubbleModel;
  cheated = false;

  private progress: BubbleProgress;
  private readonly events: BubbleSessionEvents;
  private settled = false;

  constructor(events: BubbleSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = Math.max(1, this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.model = createModel(this.level, this.levelIndex, levelSeed(this.levelIndex));
  }

  get state(): BubbleState {
    return this.model.state;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get seenHelp(): boolean {
    return this.progress.seenHelp;
  }

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress.seenHelp = true;
    saveProgress(this.progress);
  }

  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.model = createModel(this.level, this.levelIndex, levelSeed(this.levelIndex));
    this.cheated = false;
    this.settled = false;
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.load(index);
    this.cheated = true;
  }

  shoot(angle: number): ShotOutcome | null {
    if (this.state.phase !== "playing") return null;
    const shot = resolveShot(this.model, angle);
    this.events.onHud?.();
    if (gameIsOver(this.state)) this.settle();
    return shot;
  }

  hint(): Hint | null {
    if (this.state.phase !== "playing") return null;
    return findHint(this.state);
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleWild(): void {
    this.cheated = true;
    this.state.cheats.wild = !this.state.cheats.wild;
    this.events.onHud?.();
  }

  toggleFreeze(): void {
    this.cheated = true;
    const next = !this.state.cheats.freeze;
    this.state.cheats.freeze = next;
    if (next) this.state.sinceRow = 0;
    this.events.onHud?.();
  }

  addScore(count: number): void {
    this.cheated = true;
    this.state.score += count;
    this.events.onHud?.();
    if (isTargetMet(this.state)) this.winNow();
  }

  /** Removes the lowest occupied row plus anything it was holding up. */
  clearBottomRow(): BubbleMark[] | null {
    if (this.state.phase !== "playing") return null;
    let index = -1;
    for (let r = this.state.rows.length - 1; r >= 0; r -= 1) {
      const row = this.state.rows[r];
      if (row?.cells.some((value) => value !== null)) {
        index = r;
        break;
      }
    }
    if (index < 0) return null;
    const row = this.state.rows[index];
    if (!row) return null;
    const removed: BubbleMark[] = [];
    for (let c = 0; c < colsIn(row); c += 1) {
      const value = row.cells[c];
      if (value === null || value === undefined) continue;
      removed.push([index, c, value]);
      row.cells[c] = null;
    }
    for (const [r, c] of findFloating(this.state.rows)) {
      const value = this.state.rows[r]?.cells[c];
      if (value === null || value === undefined) continue;
      removed.push([r, c, value]);
      const target = this.state.rows[r];
      if (target) target.cells[c] = null;
    }
    this.cheated = true;
    this.events.onHud?.();
    if (isTargetMet(this.state)) this.winNow();
    return removed;
  }

  private winNow(): void {
    this.state.phase = "over";
    this.state.won = true;
    this.state.reason = this.state.target.type === "score" ? "score" : "clear";
    this.events.onHud?.();
    this.settle();
  }

  /* -------------------------------- internal ------------------------------- */

  private settle(): void {
    if (this.settled) return;
    this.settled = true;
    const previousBest = this.progress.bestScore;
    if (!this.cheated) {
      this.progress.bestScore = Math.max(this.progress.bestScore, this.state.score);
      if (this.state.won) {
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      }
    }
    saveProgress(this.progress);
    this.events.onResult?.({
      level: this.levelIndex,
      won: this.state.won,
      score: this.state.score,
      reason: this.state.reason,
      best: this.progress.bestScore > previousBest,
      cheated: this.cheated,
    });
  }
}

function freshProgress(): BubbleProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, seenHelp: false };
}

/** Kept out of line so control-flow narrowing in the caller cannot hide a win. */
function gameIsOver(state: BubbleState): boolean {
  return state.phase === "over";
}function loadProgress(): BubbleProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<BubbleProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: BubbleProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
