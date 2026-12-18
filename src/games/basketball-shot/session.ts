/*
 * Basketball Shot campaign session: match state, turns, the bot, cheats and
 * progress. Rules/physics live in logic.ts; the Phaser scene only renders this
 * state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace on purpose: the legacy
 * basketballShotCampaignV1 key is ignored so old progress starts fresh.
 */
import {
  HAND_Y,
  MAX_ANGLE,
  MIN_ANGLE,
  clamp,
  clamp01,
  findSolution,
  levelTotalRounds,
  makeSpot,
  mulberry32,
  pointsFor,
  simulateShot,
  spotInfo,
  spotsForLevel,
  threePointX,
  type BasketballLevel,
  type LiveSpot,
  type RandomFn,
  type Seat,
  type ShotResult,
  type ShotSolution,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.basketball-shot";
const SCHEMA = 1;
const UNLOCKED_CAP = 9999;

export type Phase = "aim" | "flight" | "over";
export type Winner = Seat | "draw" | null;
export type CheatKey = "preview" | "slow" | "blind" | "perfect";

export interface Cheats {
  preview: boolean;
  slow: boolean;
  blind: boolean;
  perfect: boolean;
}

export interface ShotRecord {
  id: number;
  by: Seat;
  x0: number;
  angle: number;
  power: number;
  sim: ShotResult;
}

export interface RoundResult {
  level: number;
  name: string;
  won: boolean;
  draw: boolean;
  score: [number, number];
  best: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface BasketballEvents {
  onHud?: () => void;
  onRoundEnd?: (result: RoundResult) => void;
}

export interface Progress {
  schema: number;
  unlocked: number;
  best: Record<string, number>;
}

export const CHEAT_LIST: ReadonlyArray<{ key: CheatKey; label: string }> = [
  { key: "preview", label: "Trajectory preview" },
  { key: "slow", label: "Slow power bar" },
  { key: "blind", label: "Bot always misses" },
  { key: "perfect", label: "Perfect shot marker" },
];

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, best: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, number> = {};
    if (raw.best && typeof raw.best === "object") {
      for (const [key, value] of Object.entries(raw.best)) {
        const score = Number(value);
        if (Number.isFinite(score) && score > 0) best[key] = Math.floor(score);
      }
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      best,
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

export class BasketballShotSession {
  levelIndex = 1;
  level: BasketballLevel = levelConfig(1);
  spots: LiveSpot[] = [];
  scores: [number, number] = [0, 0];
  makes: [number, number] = [0, 0];
  shots: [number, number] = [0, 0];
  first: Seat = 0;
  turn: Seat = 0;
  phase: Phase = "aim";
  winner: Winner = null;
  clock = 0;
  pending: ShotRecord | null = null;
  last: ShotRecord | null = null;
  cheats: Cheats = { preview: false, slow: false, blind: false, perfect: false };

  private progress: Progress;
  private practice = false;
  private seed = 1;
  private seq = 0;
  private botAt = Number.POSITIVE_INFINITY;
  private botPlan: ShotSolution | null = null;
  private readonly events: BasketballEvents;
  private readonly random: RandomFn;

  constructor(events: BasketballEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    // start() emits nothing: the scene's session field is not assigned yet.
    this.start(this.progress.unlocked);
  }

  /* ------------------------------- getters ------------------------------- */

  get totalRounds(): number {
    return levelTotalRounds(this.level);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get threeX(): number {
    return threePointX(this.level);
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get botAim(): ShotSolution | null {
    return this.botPlan;
  }

  get cheated(): boolean {
    return this.cheats.preview || this.cheats.slow || this.cheats.blind || this.cheats.perfect;
  }

  bestForLevel(index: number = this.levelIndex): number {
    return this.progress.best[String(index)] ?? 0;
  }

  canNavigate(index: number): boolean {
    return Number.isInteger(index) && index >= 1 && index <= this.progress.unlocked;
  }

  roundOf(): number {
    return Math.floor((this.shots[0] + this.shots[1]) / 2);
  }

  currentSpot(): LiveSpot | null {
    if (this.spots.length === 0) return null;
    return this.spots[Math.min(this.roundOf(), this.spots.length - 1)] ?? null;
  }

  canAim(): boolean {
    return this.phase === "aim" && this.winner === null && this.turn === 0 && this.pending === null;
  }

  canShoot(): boolean {
    return this.canAim();
  }

  /* ------------------------------- campaign ------------------------------ */

  /** Loads a level into a fresh match. Emits nothing (constructor-safe). */
  start(index: number): void {
    this.levelIndex = Math.min(9999, Math.max(1, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.spots = spotsForLevel(this.level);
    const handicap = this.level.handicap;
    this.scores = [clamp(Math.floor(handicap.player), 0, 99), clamp(Math.floor(handicap.bot), 0, 99)];
    this.makes = [0, 0];
    this.shots = [0, 0];
    this.clock = 0;
    this.phase = "aim";
    this.winner = null;
    this.pending = null;
    this.last = null;
    this.seq = 0;
    this.practice = false;
    this.seed = Math.floor(this.random() * 2147483647);
    this.first = this.random() < 0.5 ? 0 : 1;
    this.turn = this.first;
    this.scheduleBot();
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  previous(): void {
    this.goTo(this.levelIndex - 1);
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.start(index);
    this.events.onHud?.();
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.start(index);
    this.practice = true;
    this.events.onHud?.();
  }

  /* -------------------------------- shots -------------------------------- */

  /** Advances the clock and lets the bot take its planned shot. */
  advance(dt: number): void {
    if (this.phase === "over") return;
    this.clock += dt;
    if (this.phase !== "aim" || this.turn !== 1) return;
    if (!this.botPlan) this.scheduleBot();
    if (this.botPlan && this.clock >= this.botAt) {
      const plan = this.botPlan;
      this.botPlan = null;
      this.botAt = Number.POSITIVE_INFINITY;
      this.beginShot(1, plan.angle, plan.power);
    }
  }

  /** Player shot. Returns the record the scene should animate, or null. */
  shoot(angle: number, power: number): ShotRecord | null {
    if (!this.canShoot()) return null;
    return this.beginShot(0, angle, power);
  }

  private beginShot(by: Seat, angle: number, power: number): ShotRecord | null {
    const spot = this.currentSpot();
    if (!spot) return null;
    const shotAngle = Math.round(clamp(angle, MIN_ANGLE, MAX_ANGLE) * 10) / 10;
    const shotPower = Math.round(clamp01(power) * 1000) / 1000;
    const sim = simulateShot(spot.x, HAND_Y, shotAngle, shotPower);
    this.seq += 1;
    this.pending = {
      id: this.seq,
      by,
      x0: spot.x,
      angle: shotAngle,
      power: shotPower,
      sim,
    };
    this.phase = "flight";
    this.botPlan = null;
    this.botAt = Number.POSITIVE_INFINITY;
    return this.pending;
  }

  /** Applies the animated shot's result and moves the match on. */
  resolvePending(): ShotRecord | null {
    const shot = this.pending;
    if (!shot) return null;
    this.pending = null;
    const points = shot.sim.made ? pointsFor(shot.x0, this.threeX) : 0;
    this.scores[shot.by] += points;
    this.makes[shot.by] += shot.sim.made ? 1 : 0;
    this.shots[shot.by] += 1;
    this.last = shot;

    const total = this.shots[0] + this.shots[1];
    if (total >= this.spots.length * 2) {
      if (this.scores[0] !== this.scores[1]) {
        this.winner = this.scores[0] > this.scores[1] ? 0 : 1;
        this.phase = "over";
      } else if (this.spots.length < this.totalRounds + 3) {
        const previous = this.spots[this.spots.length - 1];
        const random = mulberry32((this.seed + this.spots.length * 7919) >>> 0);
        const spot = makeSpot(random, previous?.band ?? -1);
        this.spots.push(spotInfo(spot.x, this.threeX));
        this.phase = "aim";
        this.turn = this.first;
        this.scheduleBot();
      } else {
        this.winner = "draw";
        this.phase = "over";
      }
    } else {
      this.phase = "aim";
      this.turn = total % 2 === 0 ? this.first : ((1 - this.first) as Seat);
      this.scheduleBot();
    }

    if (this.phase === "over") this.finishRound();
    this.events.onHud?.();
    return shot;
  }

  /* --------------------------------- bot --------------------------------- */

  private scheduleBot(): void {
    if (this.phase !== "aim" || this.winner !== null || this.turn !== 1) {
      this.botPlan = null;
      this.botAt = Number.POSITIVE_INFINITY;
      return;
    }
    this.botPlan = this.planBot();
    const min = Math.max(0.35, this.level.ai.thinkMin / 1000);
    const max = Math.max(min, this.level.ai.thinkMax / 1000);
    this.botAt = this.clock + min + this.random() * (max - min);
  }

  /** Legacy bot: aim at a verified solution, then miss on purpose sometimes. */
  private planBot(): ShotSolution {
    const spot = this.currentSpot();
    const solution = spot ? findSolution(spot.x) : null;
    if (!spot || !solution) return { angle: 75, power: 0.25 };
    const ai = this.level.ai;
    const makeChance = clamp(Number(ai.make) || 0.62, 0.05, 0.95);
    if (!this.cheats.blind && this.random() < makeChance) {
      return { angle: solution.angle, power: solution.power };
    }
    const jitterA = Math.max(2, Number(ai.jitterA) || 8);
    const jitterP = Math.max(0.03, Number(ai.jitterP) || 0.12);
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const angle = clamp(
        solution.angle +
          (this.random() < 0.5 ? -1 : 1) * (jitterA * 0.4 + this.random() * jitterA),
        MIN_ANGLE,
        MAX_ANGLE,
      );
      const power = clamp01(
        solution.power + (this.random() < 0.5 ? -1 : 1) * (jitterP * 0.4 + this.random() * jitterP),
      );
      if (!simulateShot(spot.x, HAND_Y, angle, power).made) {
        return { angle: Math.round(angle * 10) / 10, power: Math.round(power * 1000) / 1000 };
      }
    }
    return { angle: 75, power: 0.25 };
  }

  /* --------------------------------- meta --------------------------------- */

  hint(): (ShotSolution & { x: number }) | null {
    const spot = this.currentSpot();
    if (!spot || this.phase === "over") return null;
    const solution = findSolution(spot.x);
    return solution ? { ...solution, x: spot.x } : null;
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.cheats[key];
  }

  private finishRound(): void {
    const won = this.winner === 0;
    const draw = this.winner === "draw";
    let best = false;
    if (won && !this.practice) {
      const key = String(this.levelIndex);
      const previous = this.progress.best[key] ?? 0;
      if (this.scores[0] > previous) {
        this.progress.best[key] = this.scores[0];
        best = true;
      }
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(UNLOCKED_CAP, this.levelIndex + 1),
      );
      saveProgress(this.progress);
    }
    this.events.onRoundEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      draw,
      score: [this.scores[0], this.scores[1]],
      best,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    });
  }
}
