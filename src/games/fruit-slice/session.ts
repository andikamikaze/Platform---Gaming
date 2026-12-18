/*
 * Fruit Slice campaign session: current run, score, lives, combos, cheats and
 * progress. Rules live in logic.ts; this file is the play session around them.
 */
import {
  type RunState,
  type SliceHit,
  type SliceItem,
  autoSlice,
  createRun,
  findHint,
  levelSeed,
  makeRng,
  sliceSegment,
  stepRun,
} from "./logic";
import { CAMPAIGN_LEVELS, clampLevelIndex, levelConfig, type FruitSliceLevel } from "./levels";
import {
  BLADE_COLORS,
  DEFAULT_TARGET_SETTINGS,
  LIFE_COUNTS,
  TARGET_SCORES,
  type BladeColor,
  type LifeCount,
  type TargetScore,
  type TargetSettings,
} from "./target";

const STORAGE_KEY = "gamespace.v2.fruit-slice";
/** Schema 2 adds Target Run best score/time and settings. */
const SCHEMA = 2;

export interface TargetProgress {
  bestScore: number;
  bestTime: number | null;
  settings: TargetSettings;
}

export interface FruitSliceProgress {
  schema: number;
  unlocked: number;
  lastLevel: number;
  bestScore: number;
  seenHelp: boolean;
  target: TargetProgress;
}

export interface LevelResult {
  level: number;
  won: boolean;
  score: number;
  target: number;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface FruitSliceEvents {
  onHud?: () => void;
  onResult?: (result: LevelResult) => void;
}

export interface CheatState {
  lives: boolean;
  noBomb: boolean;
  slow: boolean;
  wide: boolean;
  auto: boolean;
  double: boolean;
}

export type CheatKey = keyof CheatState;

export interface SessionUpdate {
  spawned: SliceItem[];
  missed: SliceItem[];
  autoHits: SliceHit[];
}

/** "Level 12" inside the campaign, "Endless 101" after it. */
export function levelLabel(index: number): string {
  return index <= CAMPAIGN_LEVELS ? `Level ${index}` : `Endless ${index}`;
}

export class FruitSliceSession {
  levelIndex = 1;
  run: RunState;
  readonly cheats: CheatState = {
    lives: false,
    noBomb: false,
    slow: false,
    wide: false,
    auto: false,
    double: false,
  };
  cheated = false;

  private readonly events: FruitSliceEvents;
  private progress: FruitSliceProgress;
  private rules: FruitSliceLevel;
  private rng: () => number;
  private resultSent = false;

  constructor(events: FruitSliceEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevelIndex(this.progress.lastLevel || this.progress.unlocked);
    this.rules = levelConfig(this.levelIndex);
    this.run = createRun(this.rules, this.levelIndex);
    this.rng = makeRng(levelSeed(this.levelIndex));
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get maxLives(): number {
    return this.rules.lives;
  }

  get seenHelp(): boolean {
    return this.progress.seenHelp;
  }

  get targetSettings(): TargetSettings {
    return this.progress.target.settings;
  }

  get targetBestScore(): number {
    return this.progress.target.bestScore;
  }

  get targetBestTime(): number | null {
    return this.progress.target.bestTime;
  }

  setTargetSettings(patch: Partial<TargetSettings>): void {
    this.progress.target.settings = { ...this.progress.target.settings, ...patch };
    saveProgress(this.progress);
  }

  /** Best score always; best time only for a won run. Cheat runs save nothing. */
  recordTargetRun(score: number, won: boolean, time: number, cheated: boolean): void {
    if (cheated) return;
    const target = this.progress.target;
    target.bestScore = Math.max(target.bestScore, Math.max(0, Math.floor(score)));
    if (won) {
      target.bestTime =
        target.bestTime === null ? time : Math.min(target.bestTime, time);
    }
    saveProgress(this.progress);
  }

  /** Slow-motion cheat factor applied by the scene to its frame delta. */
  get timeScale(): number {
    return this.cheats.slow ? 0.55 : 1;
  }

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress.seenHelp = true;
    saveProgress(this.progress);
  }

  start(index: number, practice = false): void {
    this.levelIndex = clampLevelIndex(index);
    this.rules = levelConfig(this.levelIndex);
    this.run = createRun(this.rules, this.levelIndex);
    this.rng = makeRng(levelSeed(this.levelIndex));
    this.cheated = practice || this.anyCheat();
    this.resultSent = false;
    if (!this.cheated) {
      this.progress.lastLevel = this.levelIndex;
      saveProgress(this.progress);
    }
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index, true);
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Advances physics; returns the spawn/miss/auto events the view animates. */
  update(dt: number): SessionUpdate {
    if (this.run.status !== "playing") {
      return { spawned: [], missed: [], autoHits: [] };
    }
    const events = stepRun(this.run, this.rules, dt, this.rng, this.spawnOptions());
    const autoHits = this.cheats.auto ? autoSlice(this.run, this.sliceOptions()) : [];
    if (events.missed.length > 0 || autoHits.length > 0) this.events.onHud?.();
    if (this.run.status !== "playing") this.finish();
    return { spawned: events.spawned, missed: events.missed, autoHits };
  }

  slice(x1: number, y1: number, x2: number, y2: number): SliceHit[] {
    const hits = sliceSegment(this.run, x1, y1, x2, y2, this.sliceOptions());
    if (hits.length > 0) this.events.onHud?.();
    if (this.run.status !== "playing") this.finish();
    return hits;
  }

  hint(): SliceItem | null {
    return findHint(this.run);
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key] && this.run.status === "playing") this.cheated = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  anyCheat(): boolean {
    return Object.values(this.cheats).some(Boolean);
  }

  addScore(points = 50): void {
    if (this.run.status !== "playing") return;
    this.cheated = true;
    this.run.score += points;
    if (this.run.score >= this.run.target) {
      this.run.status = "cleared";
      this.run.reason = "Target reached";
    }
    this.events.onHud?.();
    if (this.run.status !== "playing") this.finish();
  }

  /* -------------------------------- internal ------------------------------- */

  private spawnOptions(): { noBomb: boolean; shield: boolean } {
    return { noBomb: this.cheats.noBomb, shield: this.cheats.lives };
  }

  private sliceOptions(): { wide: boolean; double: boolean; shield: boolean } {
    return { wide: this.cheats.wide, double: this.cheats.double, shield: this.cheats.lives };
  }

  private finish(): void {
    if (this.resultSent) return;
    this.resultSent = true;
    const won = this.run.status === "cleared";
    if (!this.cheated) {
      if (this.run.score > this.progress.bestScore) this.progress.bestScore = this.run.score;
      if (won) {
        this.progress.unlocked = Math.max(
          this.progress.unlocked,
          clampLevelIndex(this.levelIndex + 1),
        );
        this.progress.lastLevel = clampLevelIndex(this.levelIndex + 1);
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won,
      score: this.run.score,
      target: this.run.target,
      cheated: this.cheated,
      campaignComplete: won && this.levelIndex >= CAMPAIGN_LEVELS,
    });
  }
}

function freshTargetProgress(): TargetProgress {
  return {
    bestScore: 0,
    bestTime: null,
    settings: { ...DEFAULT_TARGET_SETTINGS },
  };
}

function freshProgress(): FruitSliceProgress {
  return {
    schema: SCHEMA,
    unlocked: 1,
    lastLevel: 1,
    bestScore: 0,
    seenHelp: false,
    target: freshTargetProgress(),
  };
}

function clampTargetScore(value: unknown): TargetScore {
  return TARGET_SCORES.includes(value as TargetScore)
    ? (value as TargetScore)
    : DEFAULT_TARGET_SETTINGS.target;
}

function clampLives(value: unknown): LifeCount {
  return LIFE_COUNTS.includes(value as LifeCount)
    ? (value as LifeCount)
    : DEFAULT_TARGET_SETTINGS.lives;
}

function clampBladeColor(value: unknown): BladeColor {
  return BLADE_COLORS.includes(value as BladeColor)
    ? (value as BladeColor)
    : DEFAULT_TARGET_SETTINGS.bladeColor;
}

function loadProgress(): FruitSliceProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<FruitSliceProgress>;
    // Schema 1 saves only had campaign fields; migrate them in place.
    if (raw.schema !== SCHEMA && raw.schema !== 1) return freshProgress();
    const target = (raw.target ?? {}) as Partial<TargetProgress>;
    const settings = (target.settings ?? {}) as Partial<TargetSettings>;
    return {
      schema: SCHEMA,
      unlocked: clampLevelIndex(Number(raw.unlocked) || 1),
      lastLevel: clampLevelIndex(Number(raw.lastLevel) || 1),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      seenHelp: Boolean(raw.seenHelp),
      target: {
        bestScore: Math.max(0, Math.floor(Number(target.bestScore) || 0)),
        bestTime:
          typeof target.bestTime === "number" &&
          Number.isFinite(target.bestTime) &&
          target.bestTime > 0
            ? target.bestTime
            : null,
        settings: {
          target: clampTargetScore(settings.target),
          lives: clampLives(settings.lives),
          sound: settings.sound !== false,
          reducedMotion: settings.reducedMotion === true,
          bladeColor: clampBladeColor(settings.bladeColor),
        },
      },
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: FruitSliceProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
