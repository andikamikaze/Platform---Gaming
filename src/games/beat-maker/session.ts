/*
 * Campaign state for Beat Maker: current level, player pattern, tempo and
 * saved progress. Pure TypeScript with guarded storage access, so it runs in
 * the scene and in headless tests alike.
 */
import {
  CAMPAIGN_LEVELS,
  DEFAULT_BPM,
  MAX_BPM,
  MIN_BPM,
  type BeatCell,
  calcCampaignScore,
  clamp,
  hintCell,
  toggleCell,
} from "./logic";
import { type BeatMakerLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.beat-maker";
const SCHEMA = 1;

export interface BeatMakerProgress {
  schema: number;
  unlocked: number;
  completed: Record<string, boolean>;
  bestScore: Record<string, number>;
  lastLevel: number;
}

export interface CheckOutcome {
  level: number;
  score: number;
  target: number;
  passed: boolean;
  best: number;
  newBest: boolean;
  campaignComplete: boolean;
}

export interface BeatMakerEvents {
  onHud?: () => void;
  onResult?: (outcome: CheckOutcome) => void;
}

export class BeatMakerSession {
  levelIndex = 1;
  level: BeatMakerLevel;
  seq: BeatCell[] = [];
  bpm = DEFAULT_BPM;
  campaignMode = true;
  cleared = false;
  score = 0;

  private progress: BeatMakerProgress;
  private practice = false;
  private readonly events: BeatMakerEvents;

  constructor(events: BeatMakerEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    const start = clamp(this.progress.lastLevel, 1, Math.max(1, this.progress.unlocked));
    this.level = levelConfig(start);
    // Deliberately silent: the scene assigns its session before HUD updates run.
    this.startLevel(start);
  }

  get best(): number {
    return this.progress.bestScore[String(this.levelIndex)] ?? 0;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get targetSize(): number {
    return this.level.seq.length;
  }

  startLevel(index: number, practice = false): void {
    this.levelIndex = practice
      ? clamp(Math.trunc(index), 1, CAMPAIGN_LEVELS + 9999)
      : clamp(Math.trunc(index), 1, Math.max(1, this.progress.unlocked));
    this.level = levelConfig(this.levelIndex);
    if (!practice) {
      this.progress.lastLevel = this.levelIndex;
      this.save();
    }
    this.seq = [];
    this.bpm = this.level.bpm || DEFAULT_BPM;
    this.cleared = false;
    this.practice = practice;
    this.score = practice ? 0 : this.best;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.startLevel(index, true);
    this.events.onHud?.();
  }

  /** Legacy restart: after a clear it advances, otherwise it clears the pads. */
  restart(): void {
    if (this.cleared) {
      this.nextLevel();
      return;
    }
    this.seq = [];
    this.bpm = this.level.bpm || DEFAULT_BPM;
    this.cleared = false;
    this.score = this.best;
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    this.save();
    this.campaignMode = true;
    this.startLevel(1);
    this.events.onHud?.();
  }

  nextLevel(): void {
    if (!this.campaignMode) return;
    const next = clamp(this.levelIndex + 1, 1, Math.max(1, this.progress.unlocked));
    if (next === this.levelIndex) return;
    this.startLevel(next);
    this.events.onHud?.();
  }

  prevLevel(): void {
    if (!this.campaignMode) return;
    const next = clamp(this.levelIndex - 1, 1, Math.max(1, this.progress.unlocked));
    if (next === this.levelIndex) return;
    this.startLevel(next);
    this.events.onHud?.();
  }

  goToLevel(index: number): void {
    if (!this.campaignMode) return;
    const next = clamp(Math.trunc(index), 1, Math.max(1, this.progress.unlocked));
    if (next === this.levelIndex) return;
    this.startLevel(next);
    this.events.onHud?.();
  }

  /** Toggles one pad; returns true when the pad is now on. */
  toggle(r: number, s: number): boolean {
    if (this.cleared) this.cleared = false;
    const result = toggleCell(this.seq, r, s);
    this.seq = result.seq;
    return result.on;
  }

  clearPattern(): void {
    this.seq = [];
    this.cleared = false;
    this.score = 0;
  }

  setBpm(delta: number): void {
    this.bpm = clamp(this.bpm + delta, MIN_BPM, MAX_BPM);
  }

  setMode(campaign: boolean): void {
    if (campaign === this.campaignMode) return;
    this.campaignMode = campaign;
    this.cleared = false;
    if (campaign) {
      this.startLevel(this.levelIndex);
    } else {
      // Keep the current pads so free play can remix the level pattern.
      this.bpm = DEFAULT_BPM;
      this.score = 0;
    }
    this.events.onHud?.();
  }

  hint(): BeatCell | null {
    if (!this.campaignMode) return null;
    return hintCell(this.level.seq, this.seq);
  }

  /** Adds the first missing target pad (auto cheat). */
  fillNext(): BeatCell | null {
    const cell = this.hint();
    if (!cell) return null;
    this.toggle(cell.r, cell.s);
    return cell;
  }

  /** Copies the whole target pattern (cheat). */
  fillAll(): void {
    if (!this.campaignMode) return;
    this.seq = this.level.seq.map((cell) => ({ ...cell }));
    this.cleared = false;
    this.score = calcCampaignScore(this.level.seq, this.seq);
  }

  check(): CheckOutcome | null {
    if (!this.campaignMode) return null;
    const score = calcCampaignScore(this.level.seq, this.seq);
    this.score = score;
    const passed = score >= (this.level.targetScore | 0);
    this.cleared = passed;
    const key = String(this.levelIndex);
    const previous = this.progress.bestScore[key] ?? 0;
    const newBest = !this.practice && score > previous;
    if (!this.practice) {
      if (newBest) this.progress.bestScore[key] = score;
      if (passed) {
        this.progress.completed[key] = true;
        if (this.progress.unlocked <= this.levelIndex) this.progress.unlocked = this.levelIndex + 1;
      }
      this.progress.lastLevel = this.levelIndex;
      this.save();
    }

    const outcome: CheckOutcome = {
      level: this.levelIndex,
      score,
      target: this.level.targetScore,
      passed,
      best: this.best,
      newBest,
      campaignComplete: passed && !this.practice && this.levelIndex >= CAMPAIGN_LEVELS,
    };
    this.events.onHud?.();
    this.events.onResult?.(outcome);
    return outcome;
  }

  private save(): void {
    saveProgress(this.progress);
  }
}

export function freshProgress(): BeatMakerProgress {
  return { schema: SCHEMA, unlocked: 1, completed: {}, bestScore: {}, lastLevel: 1 };
}

export function loadProgress(): BeatMakerProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as
      | Partial<BeatMakerProgress>
      | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const progress = freshProgress();
    progress.unlocked = clamp(Math.trunc(Number(raw.unlocked) || 1), 1, CAMPAIGN_LEVELS + 9999);
    progress.lastLevel = clamp(Math.trunc(Number(raw.lastLevel) || 1), 1, progress.unlocked);
    if (raw.completed && typeof raw.completed === "object") {
      for (const [key, value] of Object.entries(raw.completed)) {
        if (value) progress.completed[key] = true;
      }
    }
    if (raw.bestScore && typeof raw.bestScore === "object") {
      for (const [key, value] of Object.entries(raw.bestScore)) {
        const score = Math.trunc(Number(value) || 0);
        if (score > 0) progress.bestScore[key] = clamp(score, 0, 100);
      }
    }
    return progress;
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: BeatMakerProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
