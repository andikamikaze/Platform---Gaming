/*
 * Lane Rush play session: campaign progress, race phases, cheats, hint,
 * vehicle/duel selection and best times. Rules and simulation live in
 * logic.ts; the Phaser scene only renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace on purpose: the legacy
 * laneRushCampaign_v1 / laneRushBest storage is ignored so old progress
 * starts fresh.
 */
import {
  CAMPAIGN_LEVELS,
  type LaneRushLevel,
  type RideId,
  type RunCheats,
  STEP_SECONDS,
  type SafeRow,
  LaneRushRun,
  emptyCheats,
  formatTenths,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.lane-rush";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

export type CheatKey = keyof RunCheats;
export const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string]> = [
  ["god", "Invincible"],
  ["ghost", "Ghost traffic"],
  ["slow", "Slow traffic"],
  ["auto", "Autopilot"],
];
export type CheatAction = "repair" | "jump" | "win";

export interface LaneRushProgress {
  schema: number;
  unlocked: number;
  bestTimes: Record<string, number>;
  bestOverall: number | null;
}

export interface LaneRushResult {
  level: number;
  duel: boolean;
  won: boolean;
  winner: number | null;
  finished: boolean;
  wrecked: boolean;
  timeMs: number;
  targetTime: number;
  dist: number;
  progress: number;
  hp: number;
  maxHp: number;
  rivalProgress: number;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface LaneRushEvents {
  onHud?: () => void;
  onResult?: (result: LaneRushResult) => void;
}

function freshProgress(): LaneRushProgress {
  return { schema: SCHEMA, unlocked: 1, bestTimes: {}, bestOverall: null };
}

function loadProgress(): LaneRushProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<LaneRushProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const bestTimes: Record<string, number> = {};
    if (raw.bestTimes && typeof raw.bestTimes === "object") {
      for (const [key, value] of Object.entries(raw.bestTimes)) {
        const seconds = Number(value);
        if (Number.isFinite(seconds) && seconds > 0) bestTimes[key] = seconds;
      }
    }
    const overall = Number(raw.bestOverall);
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestTimes,
      bestOverall: Number.isFinite(overall) && overall > 0 ? overall : null,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: LaneRushProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** One Lane Rush campaign race plus the menus around it. */
export class LaneRushSession {
  levelIndex = 1;
  level: LaneRushLevel = levelConfig(1);
  run: LaneRushRun;
  vehicle: RideId = "hatch";
  duel = false;
  hintOn = false;
  cheats: RunCheats = emptyCheats();
  cheated = false;

  private progress: LaneRushProgress;
  private readonly events: LaneRushEvents;
  private accumulator = 0;
  private resultSent = false;

  constructor(events: LaneRushEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // Resume at the furthest unlocked level so the run, HUD label, best-time
    // lookup and next/restart flow all use the saved level, not level 1.
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    // No HUD/result events here: the scene's session field is not assigned yet.
    this.run = this.makeRun();
  }

  /* -------------------------------- progress -------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestOverall(): number | null {
    return this.progress.bestOverall;
  }

  bestForLevel(index = this.levelIndex): number | null {
    const value = this.progress.bestTimes[String(index)];
    return value === undefined ? null : value;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get player() {
    return this.run.player;
  }

  get rival() {
    return this.run.rival;
  }

  canNavigate(index: number): boolean {
    return Number.isInteger(index) && index >= 1 && index <= this.progress.unlocked;
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private makeRun(): LaneRushRun {
    const run = new LaneRushRun({
      level: this.level,
      vehicle: this.vehicle,
      duel: this.duel,
      bot: this.duel,
    });
    run.cheats = { ...this.cheats };
    return run;
  }

  private load(index: number, emit: boolean): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.run = this.makeRun();
    this.accumulator = 0;
    this.resultSent = false;
    this.cheated = this.anyCheat();
    if (emit) this.events.onHud?.();
  }

  start(index = this.levelIndex, emit = true): void {
    this.load(index, emit);
  }

  restart(): void {
    this.load(this.levelIndex, true);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1, true);
  }

  next(): void {
    // Always advance one level: at the resume frontier levelIndex already
    // equals progress.unlocked, so clamping here would replay the same level.
    this.load(this.levelIndex + 1, true);
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index, true);
    return true;
  }

  selectLevel(index: number): boolean {
    return this.goTo(index);
  }

  /** Loads any level for practice; the run never saves progress or best times. */
  cheatJump(index: number): void {
    this.load(index, true);
    this.cheated = true;
  }

  setVehicle(id: RideId): void {
    this.vehicle = id;
    this.load(this.levelIndex, true);
  }

  setDuel(duel: boolean): void {
    this.duel = duel;
    this.load(this.levelIndex, true);
  }

  /* --------------------------------- input ---------------------------------- */

  steer(dir: number): void {
    if (this.run.phase === "done") return;
    this.run.setLane(0, this.player.input.lane + Math.sign(dir));
  }

  setThrottle(thr: number): void {
    this.run.setThrottle(0, thr);
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    this.run.cheats[key] = this.cheats[key];
    if (this.cheats[key]) this.cheated = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.cheats[key];
  }

  private anyCheat(): boolean {
    return Object.values(this.cheats).some(Boolean);
  }

  /** Instant cheat actions from the cheat dialog. */
  cheatAction(action: CheatAction): void {
    if (this.run.phase !== "race") return;
    const player = this.player;
    this.cheated = true;
    if (action === "repair") {
      if (!player.wreck) player.hp = player.maxHp;
    } else if (action === "jump") {
      player.d = Math.min(this.level.dist - 40, player.d + 250);
      player.cars = player.cars.filter((car) => Math.abs(car.d - player.d) > 25);
      player.inv = 1200;
    } else {
      player.d = this.level.dist;
    }
    this.events.onHud?.();
  }

  /* -------------------------------- ticking --------------------------------- */

  /**
   * Advances the race by real elapsed milliseconds on the fixed simulation
   * step. Emits the result exactly once when the run ends.
   */
  advance(dtMs: number): void {
    if (this.run.done) {
      this.maybeFinish();
      return;
    }
    this.accumulator += dtMs;
    let steps = 0;
    while (this.accumulator >= STEP_SECONDS * 1000 && steps < 24) {
      this.run.step(STEP_SECONDS);
      this.accumulator -= STEP_SECONDS * 1000;
      steps += 1;
      if (this.run.done) {
        this.accumulator = 0;
        this.maybeFinish();
        return;
      }
    }
    if (steps >= 24) this.accumulator = 0;
  }

  private maybeFinish(): void {
    if (this.resultSent) return;
    this.resultSent = true;
    const result = this.buildResult();
    this.saveResult(result);
    this.events.onHud?.();
    this.events.onResult?.(result);
  }

  private buildResult(): LaneRushResult {
    const run = this.run;
    const player = this.player;
    const won = run.winner === 0;
    const seconds = (player.finished ? player.finishT : run.t) / 1000;
    const previous = this.bestForLevel();
    const best = !this.cheated && won && player.finished && (previous === null || seconds < previous);
    return {
      level: this.levelIndex,
      duel: this.duel,
      won,
      winner: run.winner,
      finished: player.finished,
      wrecked: player.wreck,
      timeMs: player.finished ? player.finishT : run.t,
      targetTime: this.level.targetTime,
      dist: this.level.dist,
      progress: run.progressOf(0),
      hp: player.hp,
      maxHp: player.maxHp,
      rivalProgress: run.progressOf(1),
      best,
      cheated: this.cheated,
      campaignComplete: won && this.levelIndex >= CAMPAIGN_LEVELS && !this.cheated,
    };
  }

  private saveResult(result: LaneRushResult): void {
    if (result.cheated || !result.won || !result.finished) return;
    const seconds = result.timeMs / 1000;
    const key = String(this.levelIndex);
    const previous = this.progress.bestTimes[key];
    if (previous === undefined || seconds < previous) {
      this.progress.bestTimes[key] = Math.round(seconds * 10) / 10;
    }
    this.progress.unlocked = Math.max(
      this.progress.unlocked,
      Math.min(this.levelIndex + 1, UNLOCKED_CAP),
    );
    if (
      !result.duel &&
      (this.progress.bestOverall === null || seconds < this.progress.bestOverall)
    ) {
      this.progress.bestOverall = seconds;
    }
    saveProgress(this.progress);
  }

  /* --------------------------------- display -------------------------------- */

  levelLabel(): string {
    return this.endless ? `Endless ${this.levelIndex}` : `Level ${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  /** Compact level chip for the HUD (the scene renders it verbatim). */
  hudLevelText(): string {
    return this.endless
      ? `E${this.levelIndex - CAMPAIGN_LEVELS}`
      : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  timeText(): string {
    return formatTenths(this.run.t / 1000);
  }

  statusText(paused: boolean): string {
    if (paused) return "Paused";
    if (this.run.phase === "done") {
      if (this.run.winner === 0) return "Finished";
      return this.duel ? (this.run.winner === -1 ? "Draw" : "Lost") : "Wrecked";
    }
    if (this.run.phase === "countdown") return "Set…";
    return this.hintOn ? "Racing · Hint" : "Racing";
  }

  /** Hint rows for the player's track inside the upcoming window. */
  hintRows(): SafeRow[] {
    const player = this.player;
    return this.run.safeRowsAhead(0, player.d - 4, player.d + SPAWN_WINDOW_M);
  }
}

/** How far ahead the hint overlay looks, in metres. */
const SPAWN_WINDOW_M = 120;
