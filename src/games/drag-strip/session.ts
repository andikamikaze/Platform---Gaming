/*
 * Drag Strip play session: staging, Christmas tree, launch, shifts, bot
 * opponent, match flow, cheats, hint and campaign progress. Rules and ET
 * physics live in logic.ts; the Phaser scene only renders this state and
 * forwards input.
 *
 * Progress uses the gamespace.v2 namespace on purpose: the legacy
 * dragStripCampaign_v1 storage is ignored so old progress starts fresh.
 */
import {
  type BotPlan,
  type DragLevelData,
  type RunState,
  type ShiftQuality,
  type Vehicle,
  type VehicleId,
  AUTO_SLEEP,
  GREEN_BASE,
  RESULT_MS,
  applyShift,
  botSkillFor,
  clamp,
  createRun,
  etForRun,
  hasVehicleId,
  makeBotPlan,
  makeRoundFields,
  mulberry32,
  obstacleOf,
  shiftQuality,
  stepRun,
  vehicleById,
  weatherOf,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.drag-strip";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

export type Phase = "pick" | "stage" | "tree" | "run" | "result" | "over";
export type CheatKey = "autoLaunch" | "autoShift" | "slowRev" | "wideBand" | "nitro";
export type Cheats = Record<CheatKey, boolean>;
export type Actor = 0 | 1;

export const CHEAT_LIST: ReadonlyArray<readonly [CheatKey, string, string]> = [
  ["autoLaunch", "Auto launch", "Launch ~0.10s after the green light"],
  ["autoShift", "Auto shift", "Shift in the middle of the perfect zone"],
  ["slowRev", "Slow revs", "RPM climbs 45% slower"],
  ["wideBand", "Wide band", "The perfect zone gets wider"],
  ["nitro", "Nitro", "Cut 0.35s off the ET"],
];

export function emptyCheats(): Cheats {
  return { autoLaunch: false, autoShift: false, slowRev: false, wideBand: false, nitro: false };
}

export interface RoundLog {
  round: number;
  ets: [number | null, number | null];
  winner: Actor;
  falseStart: Actor | null;
}

export interface RoundResult {
  winner: Actor;
  reason: "et" | "fs";
  ets: [number | null, number | null];
}

export interface DragResult {
  level: number;
  name: string;
  won: boolean;
  playerEt: number | null;
  opponentEt: number | null;
  targetEt: number;
  falseStart: boolean;
  best: boolean;
  assisted: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface DragStripEvents {
  onHud?: () => void;
  onResult?: (result: DragResult) => void;
}

export interface DragProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestEt: number | null;
  bestByLevel: Record<string, number>;
}

function freshProgress(): DragProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestEt: null, bestByLevel: {} };
}

function loadProgress(): DragProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<DragProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [key, value] of Object.entries(raw.bestByLevel)) {
        const seconds = Number(value);
        if (Number.isFinite(seconds) && seconds > 0) bestByLevel[key] = seconds;
      }
    }
    const bestEt = Number(raw.bestEt);
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestEt: Number.isFinite(bestEt) && bestEt > 0 ? bestEt : null,
      bestByLevel,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: DragProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class DragStripSession {
  levelIndex = 1;
  level: DragLevelData = levelConfig(1);
  vehicleId: VehicleId | null = null;
  phase: Phase = "pick";
  clockMs = 0;
  round = 1;
  wins: [number, number] = [0, 0];
  log: RoundLog[] = [];
  run: [RunState, RunState] = [createRun(), createRun()];
  staged: [boolean, boolean] = [false, false];
  first: Actor = 0;
  stagger = 0;
  hold = 0;
  treeT0 = 0;
  greenAt: [number, number] = [0, 0];
  result: RoundResult | null = null;
  resultLeft = 0;
  botPlan: BotPlan | null = null;
  cheats: Cheats = emptyCheats();
  hintOn = false;

  private progress: DragProgress;
  private random: () => number = mulberry32(1);
  private lastBest = false;
  private roundCheated = false;
  private readonly events: DragStripEvents;

  constructor(events: DragStripEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // load() emits nothing: the scene's session field is not assigned yet.
    this.load(Math.max(1, Math.min(UNLOCKED_CAP, this.progress.unlocked)), false);
  }

  /* -------------------------------- getters -------------------------------- */

  get playerVehicle(): Vehicle | null {
    return this.vehicleId ? vehicleById(this.vehicleId) : null;
  }

  get opponentVehicle(): Vehicle {
    return vehicleById(this.level.opponent.vehicle);
  }

  get opponentLabel(): string {
    return this.opponentVehicle.name.toUpperCase().slice(0, 10);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get won(): boolean {
    return this.result?.winner === 0;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestEt(): number | null {
    return this.progress.bestEt;
  }

  /** True when the current round used cheats (no best / campaign save). */
  get assisted(): boolean {
    return this.roundCheated || Object.values(this.cheats).some(Boolean);
  }

  bestForLevel(index = this.levelIndex): number | null {
    const value = this.progress.bestByLevel[String(index)];
    return value === undefined ? null : value;
  }

  canNavigate(index: number): boolean {
    return Number.isInteger(index) && index >= 1 && index <= this.progress.unlocked;
  }

  vehicleFor(actor: Actor): Vehicle | null {
    return actor === 0 ? this.playerVehicle : this.opponentVehicle;
  }

  /* -------------------------------- campaign ------------------------------- */

  /** Loads a level and starts a fresh match. Emits nothing unless asked. */
  load(index: number, emit = false): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.round = 1;
    this.wins = [0, 0];
    this.log = [];
    this.random = mulberry32(((this.levelIndex * 2654435761) ^ 0x9e3779b9) >>> 0);
    this.resetRound();
    this.phase = this.vehicleId ? "stage" : "pick";
    if (emit) this.events.onHud?.();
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
    this.load(this.levelIndex + 1, true);
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index, true);
    return true;
  }

  /** Loads any level for practice; best ETs and unlocks are never saved. */
  cheatGoTo(index: number): void {
    this.load(Math.max(1, Math.floor(index)));
    this.roundCheated = true;
  }

  /** Back to the vehicle picker on the current level. */
  repick(): void {
    this.vehicleId = null;
    this.load(this.levelIndex, true);
  }

  pickVehicle(id: string): boolean {
    if (!hasVehicleId(id)) return false;
    this.vehicleId = id;
    this.load(this.levelIndex, true);
    return true;
  }

  /* ---------------------------------- round -------------------------------- */

  private resetRound(): void {
    const fields = makeRoundFields(this.random);
    this.first = fields.first;
    this.stagger = fields.stagger;
    this.hold = fields.hold;
    this.run = [createRun(), createRun()];
    this.staged = [false, false];
    this.treeT0 = 0;
    this.greenAt = [0, 0];
    this.botPlan = null;
    this.result = null;
    this.resultLeft = 0;
    this.clockMs = 0;
    this.lastBest = false;
    this.roundCheated = false;
  }

  /** Press GO in the current phase; returns what the UI should do next. */
  act(): "pick" | "stage" | "launch" | "shift" | "result" | "next" | "retry" | null {
    switch (this.phase) {
      case "pick":
        return "pick";
      case "stage":
        this.stage();
        return "stage";
      case "tree":
        this.launch(0);
        return "launch";
      case "run":
        if (!this.run[0].launched && !this.run[0].fs) {
          this.launch(0);
          return "launch";
        }
        if (!this.run[0].done) {
          this.shift(0);
          return "shift";
        }
        return null;
      case "result":
        this.resultLeft = 0;
        this.finishMatch();
        return "result";
      case "over":
        if (this.won) {
          this.next();
          return "next";
        }
        this.restart();
        return "retry";
    }
  }

  stage(): boolean {
    if (this.phase !== "stage" || !this.vehicleId) return false;
    this.staged[0] = true;
    // Solo: the bot stages itself, exactly like the legacy offline branch.
    this.staged[1] = true;
    this.beginTree();
    return true;
  }

  private beginTree(): void {
    this.treeT0 = this.clockMs;
    const base = this.treeT0 + GREEN_BASE + this.hold;
    this.greenAt[this.first] = base;
    this.greenAt[1 - this.first] = base + this.stagger;
    const rival = this.opponentVehicle;
    this.botPlan = makeBotPlan(rival, botSkillFor(this.level), this.random);
    this.phase = "tree";
    this.events.onHud?.();
  }

  launch(actor: Actor): boolean {
    const run = this.run[actor];
    if ((this.phase !== "tree" && this.phase !== "run") || run.launched || run.fs) return false;
    const rt = this.clockMs - this.greenAt[actor];
    if (rt < 0) {
      this.falseStart(actor);
      return false;
    }
    this.doLaunch(actor, rt);
    return true;
  }

  private doLaunch(actor: Actor, rt: number): void {
    const vehicle = this.vehicleFor(actor);
    const run = this.run[actor];
    if (!vehicle) return;
    run.launched = true;
    run.rt = rt;
    run.rpm = vehicle.launch;
    run.gear = 1;
    run.simMs = 0;
    run.ts = 1;
    run.pin = 0;
    if (this.phase === "tree") this.phase = "run";
    this.events.onHud?.();
  }

  shift(actor: Actor): boolean {
    const run = this.run[actor];
    const vehicle = this.vehicleFor(actor);
    if (this.phase !== "run" || !run.launched || run.done || run.fs || !vehicle) return false;
    if (run.shifts.length >= vehicle.gears - 1) return false;
    const wide = actor === 0 && this.cheats.wideBand;
    this.doShift(actor, shiftQuality(run.rpm, vehicle, wide));
    return true;
  }

  private doShift(actor: Actor, quality: ShiftQuality): void {
    const run = this.run[actor];
    const vehicle = this.vehicleFor(actor);
    if (!vehicle) return;
    if (!applyShift(run, vehicle, quality)) return;
    if (run.shifts.length === vehicle.gears - 1) {
      run.et = etForRun(vehicle, run, this.level, {
        isPlayer: actor === 0,
        nitro: this.cheats.nitro,
      });
    }
    this.events.onHud?.();
  }

  private falseStart(actor: Actor): void {
    this.run[actor].fs = true;
    this.endRound((1 - actor) as Actor, "fs");
  }

  private finishRound(): void {
    const player = this.run[0].et ?? Infinity;
    const rival = this.run[1].et ?? Infinity;
    this.endRound(player <= rival ? 0 : 1, "et");
  }

  private endRound(winner: Actor, reason: "et" | "fs"): void {
    if (this.phase === "result" || this.phase === "over") return;
    const ets: [number | null, number | null] = [this.run[0].et, this.run[1].et];
    this.result = { winner, reason, ets };
    this.wins[winner] += 1;
    this.log.push({
      round: this.round,
      ets,
      winner,
      falseStart: reason === "fs" ? ((1 - winner) as Actor) : null,
    });
    this.saveOutcome(winner);
    this.phase = "result";
    this.resultLeft = RESULT_MS;
    this.events.onHud?.();
  }

  /** Saves best ET (clean runs) and unlocks the next level on a win. */
  private saveOutcome(winner: Actor): void {
    this.lastBest = false;
    if (this.assisted) return;
    const playerEt = this.run[0].et;
    if (playerEt !== null) {
      const key = String(this.levelIndex);
      const previous = this.progress.bestByLevel[key];
      if (previous === undefined || playerEt < previous) {
        this.progress.bestByLevel[key] = playerEt;
        this.lastBest = true;
      }
      if (this.progress.bestEt === null || playerEt < this.progress.bestEt) {
        this.progress.bestEt = playerEt;
      }
    }
    if (winner === 0) {
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(UNLOCKED_CAP, this.levelIndex + 1),
      );
    }
    saveProgress(this.progress);
  }

  private finishMatch(): void {
    if (this.phase !== "result") return;
    this.phase = "over";
    this.events.onHud?.();
    this.events.onResult?.(this.resultInfo());
  }

  private resultInfo(): DragResult {
    const result = this.result;
    const won = result?.winner === 0;
    return {
      level: this.levelIndex,
      name: this.level.name,
      won,
      playerEt: this.run[0].et,
      opponentEt: this.run[1].et,
      targetEt: this.level.targetEt,
      falseStart: result?.reason === "fs",
      best: this.lastBest,
      assisted: this.assisted,
      campaignComplete: won && !this.assisted && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    };
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key] && (this.phase === "stage" || this.phase === "tree" || this.phase === "run")) {
      this.roundCheated = true;
    }
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.cheats[key];
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  /* ------------------------------- simulation ------------------------------ */

  /** Advances the clock and the round by real elapsed milliseconds. */
  advance(dtMs: number): void {
    const dt = clamp(dtMs, 0, 100);
    if (dt <= 0) return;
    if (this.phase === "tree" || this.phase === "run") {
      this.clockMs += dt;
      this.simTick(dt);
    } else if (this.phase === "result") {
      this.clockMs += dt;
      this.resultLeft -= dt;
      if (this.resultLeft <= 0) this.finishMatch();
    }
  }

  private revMultiplier(actor: Actor): number {
    const weather = weatherOf(this.level);
    const obstacle = obstacleOf(this.level);
    const env = weather.grip * (1 - obstacle.rpmDrag * 0.3);
    const slow = actor === 0 && this.cheats.slowRev ? 0.55 : 1;
    return slow * env;
  }

  private estimate(actor: Actor): number {
    const vehicle = this.vehicleFor(actor);
    if (!vehicle) return 9;
    return etForRun(vehicle, this.run[actor], this.level, {
      isPlayer: actor === 0,
      nitro: this.cheats.nitro,
    });
  }

  private simTick(dt: number): void {
    const time = this.clockMs;

    for (const actor of [0, 1] as const) {
      const run = this.run[actor];
      if (run.launched || run.fs || !this.greenAt[actor]) continue;
      if (actor === 1 && this.botPlan) {
        if (time >= this.greenAt[1] + this.botPlan.rt) this.doLaunch(1, this.botPlan.rt);
      } else if (actor === 0 && this.cheats.autoLaunch) {
        if (time >= this.greenAt[0] + 95) this.doLaunch(0, 95 + this.random() * 40);
      } else if (time > this.greenAt[actor] + AUTO_SLEEP) {
        this.doLaunch(actor, AUTO_SLEEP);
      }
    }
    if (this.phase !== "tree" && this.phase !== "run") return;

    for (const actor of [0, 1] as const) {
      const run = this.run[actor];
      const vehicle = this.vehicleFor(actor);
      if (!vehicle) continue;
      const outcome = stepRun(run, vehicle, dt, this.revMultiplier(actor), this.estimate(actor));
      if (outcome.redlineShift) {
        this.doShift(actor, "late");
        continue;
      }
      if (!run.launched || run.done || run.shifts.length >= vehicle.gears - 1) continue;
      if (actor === 1 && this.botPlan) {
        const target = this.botPlan.targets[run.shifts.length] ?? 1;
        if (run.rpm >= target) this.doShift(1, shiftQuality(run.rpm, vehicle, false));
      } else if (actor === 0 && this.cheats.autoShift) {
        if (run.rpm >= (vehicle.band[0] + vehicle.band[1]) / 2) this.doShift(0, "perfect");
      }
    }

    if (this.phase === "run" && this.run[0].done && this.run[1].done) this.finishRound();
  }

  /* ------------------------------- display --------------------------------- */

  statusText(): string {
    switch (this.phase) {
      case "pick":
        return "Choose vehicle";
      case "stage":
        return this.staged[0] ? "Waiting..." : `Level ${this.levelIndex} \u00b7 ${this.level.name}`;
      case "tree":
        return this.greenAt[0] > 0 && this.clockMs >= this.greenAt[0] ? "GO!" : "Wait for green";
      case "run":
        if (this.run[0].fs) return "Red light";
        if (!this.run[0].launched) return "Launch";
        return this.run[0].et !== null ? "Gas!" : "Shift!";
      case "result":
        return this.result?.winner === 0 ? "Level clear!" : "Not cleared";
      case "over":
        return this.won ? "Level complete" : "Try again";
    }
  }

  actionLabel(): string {
    switch (this.phase) {
      case "pick":
        return "Pick";
      case "stage":
        return "Stage";
      case "tree":
        return "Launch";
      case "run":
        if (!this.run[0].launched) return "Launch";
        return this.run[0].et !== null ? "Gas" : "Shift";
      case "result":
        return "Next";
      case "over":
        return this.won ? "Next level" : "Retry";
    }
  }
}
