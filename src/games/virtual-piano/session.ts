/*
 * Campaign session for virtual-piano: current challenge level, repeated-note
 * progress, miss allowance, cheats and saved progress. Ported from the
 * singleplayer challenge flow in Gaming/virtual-piano.js. No Phaser, no DOM.
 */
import {
  CAMPAIGN_LEVELS,
  MAX_LEVEL,
  type VirtualPianoLevel,
  allowedMistakes,
  challengeAccuracy,
  clamp,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.virtual-piano";
const SCHEMA = 1;

export type CheatName = "noWrong" | "slow" | "labels";

export const CHEAT_LABELS: Record<CheatName, string> = {
  noWrong: "Ignore wrong notes",
  slow: "Half tempo",
  labels: "Always show key labels",
};

export interface VirtualPianoProgress {
  schema: number;
  /** Next level to play. */
  level: number;
  bestLevel: number;
  bestScore: number;
}

export type PressResult = "ignored" | "progress" | "win" | "wrong" | "no-wrong" | "lose";

export interface ChallengeWin {
  level: number;
  accuracy: number;
  mistakes: number;
  bestScore: number;
  nextLevel: number;
}

export interface ChallengeLose {
  level: number;
  name: string;
  progress: number;
  total: number;
  mistakes: number;
  allowed: number;
}

export interface ChallengeEvents {
  onHud?: () => void;
  onWin?: (result: ChallengeWin) => void;
  onLose?: (result: ChallengeLose) => void;
}

/** One run through the challenge campaign: repeat the melody, mind the misses. */
export class ChallengeSession {
  levelIndex: number;
  level: VirtualPianoLevel;
  progress = 0;
  mistakes = 0;
  over = false;
  won = false;
  readonly cheats: Record<CheatName, boolean> = {
    noWrong: false,
    slow: false,
    labels: false,
  };

  private campaign: VirtualPianoProgress;
  private readonly events: ChallengeEvents;
  private practice = false;

  /*
   * The constructor only reads state. HUD/win callbacks fire from actions, so
   * the scene's `this.session` is always assigned first (migration brief
   * pitfall: never emit from a constructor).
   */
  constructor(events: ChallengeEvents = {}) {
    this.events = events;
    this.campaign = loadProgress();
    this.levelIndex = clamp(this.campaign.level, 1, MAX_LEVEL);
    this.level = levelConfig(this.levelIndex);
  }

  get bestScore(): number {
    return this.campaign.bestScore;
  }

  get bestLevel(): number {
    return this.campaign.bestLevel;
  }

  get totalNotes(): number {
    return this.level.notes.length;
  }

  get allowed(): number {
    return allowedMistakes(this.totalNotes, this.level.targetScore);
  }

  get accuracy(): number {
    return challengeAccuracy(this.progress, this.totalNotes);
  }

  get targetNote(): string | null {
    return this.level.notes[this.progress] ?? null;
  }

  get levelLabel(): string {
    return this.levelIndex > CAMPAIGN_LEVELS
      ? `${this.levelIndex}+`
      : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  start(index: number): void {
    this.levelIndex = clamp(Math.trunc(index) || 1, 1, MAX_LEVEL);
    this.level = levelConfig(this.levelIndex);
    this.progress = 0;
    this.mistakes = 0;
    this.over = false;
    this.won = false;
    this.practice = false;
  }

  /** Loads any level for practice; wins never save progress or bests. */
  cheatStart(index: number): void {
    this.start(index);
    this.practice = true;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  press(note: string): PressResult {
    if (this.over) return "ignored";
    const target = this.targetNote;
    if (target === null) return "ignored";

    if (note === target) {
      this.progress += 1;
      if (this.progress >= this.totalNotes) {
        this.finishWin();
        return "win";
      }
      this.events.onHud?.();
      return "progress";
    }

    if (this.cheats.noWrong) {
      this.events.onHud?.();
      return "no-wrong";
    }

    this.mistakes += 1;
    if (this.mistakes > this.allowed) {
      this.finishLose();
      return "lose";
    }
    this.events.onHud?.();
    return "wrong";
  }

  toggleCheat(name: CheatName): boolean {
    this.cheats[name] = !this.cheats[name];
    this.events.onHud?.();
    return this.cheats[name];
  }

  /** Cheat: clear the current level immediately (legacy "skip"). */
  skipLevel(): boolean {
    if (this.over) return false;
    this.progress = this.totalNotes;
    this.finishWin();
    return true;
  }

  /** Cheat: wipe the campaign and drop back to level 1. */
  resetProgress(): void {
    this.newGame();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.campaign = freshProgress();
    saveProgress(this.campaign);
    this.start(1);
    this.events.onHud?.();
  }

  private finishWin(): void {
    this.over = true;
    this.won = true;
    const accuracy = this.accuracy;
    const cleared = this.levelIndex;
    if (!this.practice) {
      this.campaign.bestScore = Math.max(this.campaign.bestScore, accuracy);
      this.campaign.bestLevel = Math.max(this.campaign.bestLevel, Math.min(MAX_LEVEL, cleared));
      this.campaign.level = Math.max(this.campaign.level, Math.min(MAX_LEVEL, cleared + 1));
      saveProgress(this.campaign);
    }
    this.events.onHud?.();
    this.events.onWin?.({
      level: cleared,
      accuracy,
      mistakes: this.mistakes,
      bestScore: this.campaign.bestScore,
      nextLevel: Math.min(MAX_LEVEL, cleared + 1),
    });
  }

  private finishLose(): void {
    this.over = true;
    this.won = false;
    this.events.onHud?.();
    this.events.onLose?.({
      level: this.levelIndex,
      name: this.level.name,
      progress: this.progress,
      total: this.totalNotes,
      mistakes: this.mistakes,
      allowed: this.allowed,
    });
  }
}

/** Empty campaign state used when storage is missing or from an old schema. */
export function freshProgress(): VirtualPianoProgress {
  return { schema: SCHEMA, level: 1, bestLevel: 1, bestScore: 0 };
}

export function loadProgress(): VirtualPianoProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<VirtualPianoProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: clamp(Math.trunc(Number(raw.level) || 1), 1, MAX_LEVEL),
      bestLevel: clamp(Math.trunc(Number(raw.bestLevel) || 1), 1, MAX_LEVEL),
      bestScore: clamp(Math.trunc(Number(raw.bestScore) || 0), 0, 100),
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: VirtualPianoProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify({ ...progress, schema: SCHEMA }));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
