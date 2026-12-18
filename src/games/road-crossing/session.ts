/*
 * Road Crossing play session: campaign progress, level navigation, cheats,
 * hint and best rows. Rules, the row generator and the race simulation live in
 * logic.ts; the Phaser scene only renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace on purpose: the legacy
 * roadCrossingCampaign_v1 / roadCrossingBest storage is ignored so old
 * progress starts fresh.
 */
import {
  CAMPAIGN_LEVELS,
  type RoadLevel,
  type RunCheats,
  RoadRun,
  STEP_MS,
  emptyCheats,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.road-crossing";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

export type CheatKey = keyof RunCheats;
export const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string]> = [
  ["god", "God mode"],
  ["slow", "Slow motion"],
  ["freeze", "Freeze camera"],
  ["fast", "Quick hops"],
];
export type CheatAction = "lives" | "warp";

export interface RoadCrossingProgress {
  schema: number;
  unlocked: number;
  bestRow: number;
}

export interface RoadCrossingResult {
  level: number;
  endless: boolean;
  won: boolean;
  winner: number | null;
  reason: string;
  cleared: boolean;
  cheated: boolean;
  nextLevel: number | null;
  maxRow: number;
  rivalRow: number;
  target: number;
  timeMs: number;
  lives: number;
  bestRow: number;
  campaignComplete: boolean;
}

export interface RoadCrossingEvents {
  onHud?: () => void;
  onResult?: (result: RoadCrossingResult) => void;
}

function freshProgress(): RoadCrossingProgress {
  return { schema: SCHEMA, unlocked: 1, bestRow: 0 };
}

function loadProgress(): RoadCrossingProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<RoadCrossingProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestRow: Math.max(0, Math.floor(Number(raw.bestRow) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: RoadCrossingProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** One Road Crossing campaign race plus the menus around it. */
export class RoadCrossingSession {
  levelIndex = 1;
  level: RoadLevel = levelConfig(1);
  run: RoadRun;
  hintOn = false;
  cheats: RunCheats = emptyCheats();

  private progress: RoadCrossingProgress;
  private readonly events: RoadCrossingEvents;
  private accumulator = 0;
  private resultSent = false;

  constructor(events: RoadCrossingEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // Resume at the saved level: levelIndex, level and the run all derive from
    // progress.unlocked so the HUD and next/restart flow agree with the save.
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    // No HUD/result events here: the scene's session field is not assigned yet.
    this.run = this.makeRun();
  }

  /* -------------------------------- progress -------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestRow(): number {
    return this.progress.bestRow;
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

  private makeRun(): RoadRun {
    const run = new RoadRun(this.level);
    run.cheats = { ...this.cheats };
    return run;
  }

  private load(index: number, emit: boolean): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.run = this.makeRun();
    this.run.cheatsUsed = Object.values(this.cheats).some(Boolean);
    this.accumulator = 0;
    this.resultSent = false;
    if (emit) this.events.onHud?.();
  }

  start(index = this.levelIndex, emit = true): void {
    this.load(index, emit);
  }

  restart(): void {
    this.load(this.levelIndex, true);
  }

  next(): void {
    this.load(this.levelIndex + 1, true);
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index, true);
    return true;
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.cheats = emptyCheats();
    this.hintOn = false;
    this.load(1, true);
  }

  /** Loads any level for practice; the race never saves progress or best rows. */
  cheatGoTo(index: number): void {
    this.load(Math.max(1, Math.floor(index)), true);
    this.run.cheatsUsed = true;
  }

  /** Leaves the intro overlay and starts the 3-2-1 countdown. */
  begin(): void {
    this.run.beginCountdown();
    this.events.onHud?.();
  }

  /* --------------------------------- input ---------------------------------- */

  hop(dr: number, dc: number): boolean {
    const before = { row: this.player.row, x: this.player.x };
    const outcome = this.run.hop(0, dr, dc);
    const moved = this.player.row !== before.row || this.player.x !== before.x;
    if (moved || outcome === "finished") this.events.onHud?.();
    return moved;
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    this.run.cheats[key] = this.cheats[key];
    if (this.cheats[key]) this.run.cheatsUsed = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.cheats[key];
  }

  cheatAction(action: CheatAction): void {
    this.run.applyCheatAction(action);
    this.events.onHud?.();
  }

  /* -------------------------------- ticking --------------------------------- */

  /**
   * Advances the race on the fixed simulation step and emits the result once
   * when the run ends.
   */
  advance(dtMs: number): void {
    if (this.resultSent) return;
    if (this.run.phase === "finished") {
      this.maybeFinish();
      return;
    }
    this.accumulator += dtMs;
    let steps = 0;
    while (this.accumulator >= STEP_MS && steps < 24) {
      this.run.step(STEP_MS);
      this.accumulator -= STEP_MS;
      steps += 1;
      if (this.isFinished()) {
        this.accumulator = 0;
        this.maybeFinish();
        return;
      }
    }
    if (steps >= 24) this.accumulator = 0;
  }

  private isFinished(): boolean {
    return this.run.phase === "finished";
  }

  private maybeFinish(): void {
    if (this.resultSent) return;
    this.resultSent = true;
    const result = this.buildResult();
    this.run.cleared = result.cleared;
    this.run.nextLevel = result.nextLevel;
    this.saveResult(result);
    this.events.onHud?.();
    this.events.onResult?.(result);
  }

  private buildResult(): RoadCrossingResult {
    const run = this.run;
    const won = run.winner === 0;
    const cleared = won && !run.cheatsUsed;
    return {
      level: this.levelIndex,
      endless: this.endless,
      won,
      winner: run.winner,
      reason: run.reason,
      cleared,
      cheated: run.cheatsUsed,
      nextLevel: cleared ? this.levelIndex + 1 : null,
      maxRow: run.player.maxRow,
      rivalRow: run.rival.maxRow,
      target: this.level.target,
      timeMs: Math.max(0, run.finishGt - run.cdEnd),
      lives: run.player.lives,
      bestRow: this.progress.bestRow,
      campaignComplete: cleared && this.levelIndex >= CAMPAIGN_LEVELS,
    };
  }

  private saveResult(result: RoadCrossingResult): void {
    if (result.cheated) return;
    this.progress.bestRow = Math.max(this.progress.bestRow, result.maxRow);
    if (result.cleared) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(result.level + 1, UNLOCKED_CAP),
      );
    }
    saveProgress(this.progress);
  }

  /* --------------------------------- display -------------------------------- */

  levelLabel(): string {
    return this.endless ? `Endless ${this.levelIndex}` : `Level ${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  /** Level chip text for the HUD: "42/100" in the campaign, "E3" in endless. */
  chipLabel(): string {
    return this.endless ? `E${this.levelIndex - CAMPAIGN_LEVELS}` : `${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  bestLabel(): string {
    return String(this.progress.bestRow);
  }

  timeText(): string {
    const end = this.run.phase === "finished" ? this.run.finishGt : this.run.gt;
    const seconds = Math.max(0, (end - this.run.cdEnd) / 1000);
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  }

  statusText(paused: boolean): string {
    if (paused) return "Paused";
    if (this.run.phase === "finished") {
      if (this.run.winner === 0) return "Finished";
      return this.run.winner === null ? "Draw" : "Lost";
    }
    if (this.run.phase === "countdown") return "Get set";
    if (this.run.phase === "running") return this.hintOn ? "Racing · Hint" : "Racing";
    return "Ready";
  }
}
