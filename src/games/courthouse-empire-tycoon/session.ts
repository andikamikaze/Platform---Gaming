/*
 * Courthouse Empire campaign session: level lifecycle, saved progress, speed
 * and pause bookkeeping. Rules live in logic.ts, rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * "courthouseEmpireCampaignV1" key is intentionally ignored (old progress is
 * reset by design).
 */
import {
  MAX_LEVEL,
  applyCheat,
  build,
  canBuild,
  createCourthouseState,
  cycleSpeed,
  selectBuildMode,
  tickDay,
  BUILDING_LABELS,
  type BuildReason,
  type BuildingType,
  type CheatId,
  type CourthouseLevel,
  type CourthouseState,
  type EndReason,
  type TickReport,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.courthouse-empire-tycoon";
const SCHEMA = 1;

export interface LevelBest {
  days: number;
  reputation: number;
  money: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  current: number;
  best: Record<string, LevelBest>;
  bestRep: number;
}

export interface CourthouseLevelResult {
  level: number;
  levelName: string;
  won: boolean;
  reason: EndReason;
  day: number;
  timeLimit: number;
  money: number;
  target: number;
  reputation: number;
  best: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface CourthouseSessionEvents {
  onHud?: () => void;
  onEnd?: (result: CourthouseLevelResult) => void;
}

export interface ActionOutcome {
  ok: boolean;
  msg: string;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, current: 1, best: {}, bestRep: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, LevelBest> = {};
    if (raw.best && typeof raw.best === "object") {
      for (const [key, entry] of Object.entries(raw.best)) {
        if (!entry || typeof entry !== "object") continue;
        const value = entry as Partial<LevelBest>;
        best[key] = {
          days: Math.max(0, Math.floor(Number(value.days) || 0)),
          reputation: Math.max(0, Math.floor(Number(value.reputation) || 0)),
          money: Math.max(0, Math.floor(Number(value.money) || 0)),
        };
      }
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      current: clampLevel(Number(raw.current) || Number(raw.unlocked) || 1),
      best,
      bestRep: Math.max(0, Math.floor(Number(raw.bestRep) || 0)),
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

function reasonText(reason: BuildReason, type: BuildingType): string {
  if (reason === "money") return `Uang tidak cukup untuk ${BUILDING_LABELS[type]}.`;
  if (reason === "occupied") return "Petak itu sudah terisi bangunan.";
  if (reason === "bounds") return "Di luar papan.";
  return "Level sedang tidak berjalan.";
}

export class CourthouseSession {
  levelIndex = 1;
  state: CourthouseState;
  paused = false;

  private progress: Progress;
  private ended = false;
  private readonly events: CourthouseSessionEvents;

  constructor(events: CourthouseSessionEvents = {}, options: { level?: number } = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(options.level ?? this.progress.unlocked);
    this.state = createCourthouseState(levelConfig(this.levelIndex), this.levelIndex);
  }

  get level(): CourthouseLevel {
    return this.state.level;
  }

  get endless(): boolean {
    return this.levelIndex > 100;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestRep(): number {
    return this.progress.bestRep;
  }

  get best(): LevelBest | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  canAct(): boolean {
    return !this.paused && this.state.phase === "play";
  }

  start(index: number, practice = false): void {
    this.levelIndex = clampLevel(index);
    this.ended = false;
    this.paused = false;
    this.state = createCourthouseState(levelConfig(this.levelIndex), this.levelIndex);
    if (practice) this.state.cheated = true;
    if (!practice) {
      this.progress.current = this.levelIndex;
      saveProgress(this.progress);
    }
    this.events.onHud?.();
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatGoTo(index: number): void {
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

  goto(index: number): void {
    this.start(Math.max(1, Math.min(this.progress.unlocked, index)));
  }

  /** Advances one simulation day; returns the day report (or null when blocked). */
  tick(): TickReport | null {
    if (!this.canAct()) return null;
    const report = tickDay(this.state);
    this.events.onHud?.();
    if (this.state.phase === "over") this.finish();
    return report;
  }

  build(type: BuildingType, x: number, y: number): ActionOutcome {
    if (!this.canAct()) return { ok: false, msg: this.paused ? "Jeda." : "Level selesai." };
    const check = canBuild(this.state, type, x, y);
    if (!check.ok) return { ok: false, msg: reasonText(check.reason, type) };
    build(this.state, type, x, y);
    this.events.onHud?.();
    return { ok: true, msg: "" };
  }

  toggleBuildMode(type: BuildingType): void {
    if (!this.canAct()) return;
    selectBuildMode(this.state, type);
    this.events.onHud?.();
  }

  toggleSpeed(): number {
    if (!this.canAct()) return this.state.speed;
    const speed = cycleSpeed(this.state);
    this.events.onHud?.();
    return speed;
  }

  cheat(id: CheatId): void {
    if (this.state.phase !== "play") return;
    applyCheat(this.state, id);
    this.events.onHud?.();
    if (this.state.result) this.finish();
  }

  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    const state = this.state;
    const result = state.result;
    if (!result) return;

    let best = false;
    if (!state.cheated) {
      if (result.win) {
        this.progress.unlocked = Math.max(
          this.progress.unlocked,
          Math.min(MAX_LEVEL, this.levelIndex + 1),
        );
        this.progress.bestRep = Math.max(this.progress.bestRep, result.reputation);
      }
      const key = String(this.levelIndex);
      const previous = this.progress.best[key];
      if (result.win && (!previous || result.day < previous.days)) {
        this.progress.best[key] = {
          days: result.day,
          reputation: result.reputation,
          money: result.money,
        };
        best = true;
      }
      saveProgress(this.progress);
    }

    this.events.onEnd?.({
      level: this.levelIndex,
      levelName: state.level.name,
      won: result.win,
      reason: result.reason,
      day: result.day,
      timeLimit: state.level.timeLimitSec + state.extraDays,
      money: result.money,
      target: state.level.targetMoney,
      reputation: result.reputation,
      best,
      cheated: state.cheated,
      endless: this.endless,
    });
  }
}

export { STORAGE_KEY };
