/*
 * Kelola Kos campaign session: level lifecycle, run timer, saved progress and
 * the cosmetic/meta actions (quests, trophies, shop, franchise, prestige).
 * Rules live in logic.ts, rendering in scene.ts.
 *
 * Progress uses the gamespace.v2 namespace; legacy "kelolaKosSave" /
 * "kelolaKosCampaignV1" keys are intentionally ignored.
 */
import {
  OFFLINE_CAP,
  adjustTariff,
  buyExpansion,
  buyFacility,
  buyFloor,
  buyPerk,
  buyShopItem,
  buyTalent,
  checkPeriods,
  claimQuest,
  claimTrophy,
  collectAll,
  collectRoom,
  doPrestige,
  formatMoney,
  franchiseBuy,
  franchiseHireManager,
  franchiseUpgradeTier,
  grantOffline,
  makeLevelState,
  mulberry32,
  pickTenant,
  renovate,
  spawnTenant,
  tickKos,
  upgradeClass,
  upgradeRoom,
  type KosActionResult,
  type KosLevel,
  type KosRoom,
  type KosState,
  type QuestPeriodKey,
} from "./logic";
import { KOS_LEVELS, levelConfig } from "./levels";

export const STORAGE_KEY = "gamespace.v2.kelola-kos";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

export type KosCheatId = "money" | "fill" | "facilities" | "mood" | "win";

export interface KosRun {
  levelNum: number;
  elapsed: number;
  done: boolean;
  won: boolean;
  reason: "target" | "time" | "";
  cheated: boolean;
}

interface SavedRun {
  levelNum: number;
  elapsed: number;
  done: boolean;
  won: boolean;
  reason: string;
  cheated: boolean;
  savedAt: number;
  state: KosState;
}

interface Progress {
  schema: number;
  unlocked: number;
  current: number;
  cleared: Record<string, { time: number; income: number }>;
  endlessBest: number;
  bestIncome: number;
  run: SavedRun | null;
}

export interface KosResult {
  level: number;
  levelName: string;
  endless: boolean;
  won: boolean;
  reason: "target" | "time" | "";
  income: number;
  target: number;
  elapsed: number;
  timeLimit: number;
  cash: number;
  best: boolean;
  cheated: boolean;
}

export interface KosSessionEvents {
  onHud?: () => void;
  onEnd?: (result: KosResult) => void;
}

function clampLevel(value: number): number {
  return Math.max(1, Math.min(MAX_LEVEL, Math.floor(value) || 1));
}

function freshProgress(): Progress {
  return {
    schema: SCHEMA,
    unlocked: 1,
    current: 1,
    cleared: {},
    endlessBest: 0,
    bestIncome: 0,
    run: null,
  };
}

function isKosState(value: unknown): value is KosState {
  if (!value || typeof value !== "object") return false;
  const state = value as Partial<KosState>;
  return (
    state.v === 1 &&
    Array.isArray(state.rooms) &&
    state.rooms.length > 0 &&
    Array.isArray(state.fac) &&
    Array.isArray(state.fr) &&
    Boolean(state.stats)
  );
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const cleared: Record<string, { time: number; income: number }> = {};
    if (raw.cleared && typeof raw.cleared === "object") {
      for (const [key, entry] of Object.entries(raw.cleared)) {
        if (!entry || typeof entry !== "object") continue;
        cleared[key] = {
          time: Math.max(0, Math.floor(Number(entry.time) || 0)),
          income: Math.max(0, Math.floor(Number(entry.income) || 0)),
        };
      }
    }
    const unlocked = clampLevel(Number(raw.unlocked) || 1);
    const saved = raw.run;
    const run: SavedRun | null =
      saved && isKosState(saved.state) && Number(saved.levelNum) === clampLevel(Number(raw.current) || unlocked)
        ? {
            levelNum: clampLevel(Number(saved.levelNum)),
            elapsed: Math.max(0, Number(saved.elapsed) || 0),
            done: Boolean(saved.done),
            won: Boolean(saved.won),
            reason: saved.reason === "target" || saved.reason === "time" ? saved.reason : "",
            cheated: Boolean(saved.cheated),
            savedAt: Math.max(0, Number(saved.savedAt) || 0),
            state: saved.state,
          }
        : null;
    return {
      schema: SCHEMA,
      unlocked,
      current: Math.max(1, Math.min(unlocked, clampLevel(Number(raw.current) || unlocked))),
      cleared,
      endlessBest: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.endlessBest) || 0))),
      bestIncome: Math.max(0, Math.floor(Number(raw.bestIncome) || 0)),
      run,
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

export class KelolaKosSession {
  levelIndex = 1;
  level: KosLevel;
  state: KosState;
  run: KosRun;
  paused = false;
  readonly messages: string[] = [];

  private progress: Progress;
  private rng: () => number;
  private readonly now: () => number;
  private readonly events: KosSessionEvents;
  private readonly trophyNotify = new Set<string>();
  private saveTimer = 0;
  private lastBest = false;

  constructor(events: KosSessionEvents = {}, options: { now?: () => number } = {}) {
    this.events = events;
    this.now = options.now ?? (() => Date.now());
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.current);
    this.level = levelConfig(this.levelIndex);
    this.rng = mulberry32((this.levelIndex * 2654435761) >>> 0);
    const saved = this.progress.run;
    if (saved && saved.levelNum === this.levelIndex) {
      this.state = saved.state;
      this.run = {
        levelNum: saved.levelNum,
        elapsed: saved.elapsed,
        done: saved.done,
        won: saved.won,
        reason: saved.reason === "target" || saved.reason === "time" ? saved.reason : "",
        cheated: saved.cheated,
      };
      if (!this.run.done) this.resumeOffline(saved.savedAt);
    } else {
      this.state = this.buildLevel(this.levelIndex);
      this.run = this.freshRun(this.levelIndex);
    }
  }

  /* ------------------------------- getters ------------------------------- */

  get endless(): boolean {
    return this.levelIndex > KOS_LEVELS;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestIncome(): number {
    return this.progress.bestIncome;
  }

  get cheated(): boolean {
    return this.run.cheated;
  }

  get levelLabel(): string {
    return this.endless ? `Endless ${this.levelIndex - KOS_LEVELS}` : `Level ${this.levelIndex}/${KOS_LEVELS}`;
  }

  get timeLeft(): number {
    return Math.max(0, this.level.timeLimitSec - this.run.elapsed);
  }

  /* ------------------------------- lifecycle ----------------------------- */

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  start(index: number): void {
    const next = Math.max(1, Math.min(this.progress.unlocked, clampLevel(index)));
    this.levelIndex = next;
    this.level = levelConfig(next);
    this.rng = mulberry32((next * 2654435761) >>> 0);
    this.state = this.buildLevel(next);
    this.run = this.freshRun(next);
    this.progress.current = next;
    this.saveTimer = 0;
    this.lastBest = false;
    this.messages.push(`Level ${next}: ${this.level.name} - target ${formatMoney(this.level.targetMoney)}`);
    if (this.level.note) this.messages.push(this.level.note);
    this.save();
    this.events.onHud?.();
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  next(): void {
    if (!this.run.done || !this.run.won) return;
    this.start(this.levelIndex + 1);
  }

  tick(dt: number): void {
    if (this.paused || this.run.done) return;
    if (!Number.isFinite(dt) || dt <= 0) return;
    const step = Math.min(0.25, dt);
    const report = tickKos(this.state, step, {
      rng: this.rng,
      incomeMul: this.level.modifiers.incomeMul,
      eventBias: this.level.modifiers.eventBias,
      skill: this.level.ai.skill,
      aggression: this.level.ai.aggression,
      now: this.now(),
      trophyNotify: this.trophyNotify,
    });
    if (report.messages.length > 0) this.messages.push(...report.messages);
    this.run.elapsed += step;
    this.checkRun();
    this.saveTimer += step;
    if (this.saveTimer >= 5) {
      this.saveTimer = 0;
      this.save();
    }
  }

  /** Drains queued toast messages (tenant arrivals, quests, offline income...). */
  takeMessages(): string[] {
    return this.messages.splice(0, this.messages.length);
  }

  result(): KosResult | null {
    if (!this.run.done) return null;
    return {
      level: this.levelIndex,
      levelName: this.level.name,
      endless: this.endless,
      won: this.run.won,
      reason: this.run.reason,
      income: Math.floor(this.state.stats.income),
      target: this.level.targetMoney,
      elapsed: this.run.elapsed,
      timeLimit: this.level.timeLimitSec,
      cash: Math.floor(this.state.money),
      best: this.lastBest,
      cheated: this.run.cheated,
    };
  }

  /* -------------------------------- actions ------------------------------ */

  collect(room: KosRoom): number {
    if (this.run.done) return 0;
    const value = collectRoom(this.state, room);
    if (value > 0) this.messages.push(`💰 +${formatMoney(value)}`);
    this.events.onHud?.();
    return value;
  }

  collectAllRooms(): void {
    if (this.run.done) return;
    const { total, rooms } = collectAll(this.state);
    if (rooms > 0) this.messages.push(`💰 +${formatMoney(total)} (${rooms} kamar)`);
    this.events.onHud?.();
  }

  renovate(room: KosRoom): KosActionResult {
    return this.after(renovate(this.state, room, this.level.modifiers.costMul));
  }

  upgrade(room: KosRoom): KosActionResult {
    return this.after(upgradeRoom(this.state, room, this.level.modifiers.costMul));
  }

  buyFacility(index: number): KosActionResult {
    return this.after(buyFacility(this.state, index, this.level.modifiers.costMul));
  }

  buyFloor(): KosActionResult {
    return this.after(buyFloor(this.state));
  }

  upgradeClass(): KosActionResult {
    return this.after(upgradeClass(this.state));
  }

  buyExpansion(): KosActionResult {
    return this.after(buyExpansion(this.state));
  }

  buyTalent(id: string): KosActionResult {
    return this.after(buyTalent(this.state, id));
  }

  buyPerk(id: string): KosActionResult {
    return this.after(buyPerk(this.state, id));
  }

  buyShop(id: string): KosActionResult {
    return this.after(buyShopItem(this.state, id, this.rng));
  }

  franchiseBuy(index: number): KosActionResult {
    return this.after(franchiseBuy(this.state, index));
  }

  franchiseTier(index: number): KosActionResult {
    return this.after(franchiseUpgradeTier(this.state, index));
  }

  franchiseManager(index: number): KosActionResult {
    return this.after(franchiseHireManager(this.state, index));
  }

  prestige(): KosActionResult {
    return this.after(doPrestige(this.state, this.rng));
  }

  adjustRent(delta: number): void {
    adjustTariff(this.state, delta);
    this.events.onHud?.();
  }

  claimQuest(period: QuestPeriodKey, id: string): KosActionResult {
    return this.after(claimQuest(this.state, period, id));
  }

  claimTrophy(id: string): KosActionResult {
    return this.after(claimTrophy(this.state, id));
  }

  /** Rolls quest periods + the weekly board (the scene calls this when a tab needs it). */
  refreshPeriods(): void {
    const messages = checkPeriods(this.state, this.now(), this.rng, this.level.ai.skill);
    if (messages.length > 0) this.messages.push(...messages);
  }

  cheat(id: KosCheatId): void {
    if (this.run.done) return;
    this.run.cheated = true;
    if (id === "money") this.state.money += 100e6;
    else if (id === "fill") {
      for (const room of this.state.rooms) {
        if (!room.t) {
          room.state = "ready";
          spawnTenant(this.state, room, pickTenant(this.state, this.rng), this.rng);
        }
      }
    } else if (id === "facilities") {
      this.state.fac = this.state.fac.map(() => 5);
    } else if (id === "mood") {
      for (const room of this.state.rooms) if (room.t) room.t.mood = 100;
    } else if (id === "win") {
      this.state.stats.income = Math.max(this.state.stats.income, this.level.targetMoney);
    }
    this.state.rev += 1;
    this.checkRun();
    this.save();
    this.events.onHud?.();
  }

  save(): void {
    this.progress.run = {
      levelNum: this.levelIndex,
      elapsed: this.run.elapsed,
      done: this.run.done,
      won: this.run.won,
      reason: this.run.reason,
      cheated: this.run.cheated,
      savedAt: this.now(),
      state: this.state,
    };
    this.progress.bestIncome = Math.max(this.progress.bestIncome, Math.floor(this.state.stats.income));
    saveProgress(this.progress);
  }

  dispose(): void {
    this.save();
  }

  /* -------------------------------- private ------------------------------ */

  private buildLevel(index: number): KosState {
    return makeLevelState(levelConfig(index), { now: this.now(), rng: this.rng, owner: "Player" });
  }

  private freshRun(index: number): KosRun {
    return { levelNum: index, elapsed: 0, done: false, won: false, reason: "", cheated: false };
  }

  private resumeOffline(savedAt: number): void {
    const away = Math.max(0, (this.now() - savedAt) / 1000);
    if (away < 60) return;
    const granted = grantOffline(this.state, Math.min(away, OFFLINE_CAP), this.level.modifiers.incomeMul);
    if (granted > 0) this.messages.push(`☁️ Pendapatan offline +${formatMoney(granted)}`);
  }

  private after(result: KosActionResult): KosActionResult {
    if (result.msg) this.messages.push(result.msg);
    this.events.onHud?.();
    return result;
  }

  private checkRun(): void {
    if (this.run.done) return;
    if (this.state.stats.income >= this.level.targetMoney) this.finish(true, "target");
    else if (this.run.elapsed >= this.level.timeLimitSec) this.finish(false, "time");
  }

  private finish(won: boolean, reason: "target" | "time"): void {
    if (this.run.done) return;
    this.run.done = true;
    this.run.won = won;
    this.run.reason = reason;
    const income = Math.floor(this.state.stats.income);
    this.lastBest = !this.run.cheated && income > this.progress.bestIncome;
    if (won && !this.run.cheated) {
      this.progress.cleared[String(this.levelIndex)] = {
        time: Math.ceil(this.run.elapsed),
        income,
      };
      this.progress.unlocked = Math.min(MAX_LEVEL, Math.max(this.progress.unlocked, this.levelIndex + 1));
      if (this.levelIndex > KOS_LEVELS) {
        this.progress.endlessBest = Math.max(this.progress.endlessBest, this.levelIndex);
      }
    }
    this.progress.bestIncome = Math.max(this.progress.bestIncome, income);
    this.save();
    this.events.onHud?.();
    const result = this.result();
    if (result) this.events.onEnd?.(result);
  }
}
