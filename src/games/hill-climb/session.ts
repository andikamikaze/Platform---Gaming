/*
 * Hill Climb play session: race phases, countdown and head start, cheats,
 * hint, garage economy and campaign progress. Rules/physics live in logic.ts;
 * the Phaser scene only renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace on purpose: the legacy
 * hillClimbCampaignV1 / hillClimbBest keys are ignored so old progress starts
 * fresh.
 */
import {
  CAMPAIGN_LEVELS,
  COUNTDOWN,
  HEAD_START,
  MAX_UPGRADE,
  UPGRADES,
  type Car,
  type CheatKey,
  type Cheats,
  type DriveInput,
  type HillLevel,
  type RaceWorld,
  type Seat,
  type Track,
  type UpgradeKey,
  type UpgradeLevels,
  anyCheat,
  clamp,
  createRace,
  deg,
  driverThink,
  emptyCheats,
  emptyUpgrades,
  engineStats,
  fuelCap,
  makeTrack,
  resolveRace,
  stepCar,
  upgradeCost,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.hill-climb";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;
const WIN_BANK = 15;

export type Phase = "garage" | "countdown" | "race" | "result";
export type RaceReason = "flag" | "stall";

export interface HillProgress {
  schema: number;
  unlocked: number;
  bank: number;
  upgrades: UpgradeLevels;
  bestTimes: Record<string, number>;
  bestOverall: number | null;
}

export interface HillResult {
  level: number;
  name: string;
  won: boolean;
  reason: RaceReason;
  time: number;
  targetTime: number;
  targetMet: boolean;
  coins: number;
  gap: number;
  best: boolean;
  cheated: boolean;
  practice: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface HillEvents {
  onHud?: () => void;
  onResult?: (result: HillResult) => void;
}

export interface HillDeps {
  random?: () => number;
}

export interface CheatEntry {
  key: CheatKey;
  label: string;
}

export const CHEAT_LIST: readonly CheatEntry[] = [
  { key: "infFuel", label: "Unlimited fuel" },
  { key: "noCrash", label: "No crash" },
  { key: "turbo", label: "Turbo engine" },
  { key: "magnet", label: "Pickup magnet" },
  { key: "lowGrav", label: "Low gravity" },
];

function freshProgress(): HillProgress {
  return {
    schema: SCHEMA,
    unlocked: 1,
    bank: 0,
    upgrades: emptyUpgrades(),
    bestTimes: {},
    bestOverall: null,
  };
}

function sanitizeUpgrades(value: unknown): UpgradeLevels {
  const raw = (value ?? {}) as Partial<Record<UpgradeKey, unknown>>;
  return {
    engine: clamp(Math.floor(Number(raw.engine) || 0), 0, MAX_UPGRADE),
    tank: clamp(Math.floor(Number(raw.tank) || 0), 0, MAX_UPGRADE),
    armor: clamp(Math.floor(Number(raw.armor) || 0), 0, MAX_UPGRADE),
  };
}

function loadProgress(): HillProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<HillProgress> | null;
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
      bank: Math.max(0, Math.floor(Number(raw.bank) || 0)),
      upgrades: sanitizeUpgrades(raw.upgrades),
      bestTimes,
      bestOverall: Number.isFinite(overall) && overall > 0 ? overall : null,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: HillProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export class HillClimbSession {
  levelIndex = 1;
  level: HillLevel = levelConfig(1);
  track: Track = makeTrack(this.level);
  world: RaceWorld = createRace(this.track);
  phase: Phase = "garage";
  countdown = COUNTDOWN;
  raceTime = 0;
  first: Seat = 0;
  winner: Seat | null = null;
  reason: RaceReason | null = null;
  winTime: number | null = null;
  cheats: Cheats = emptyCheats();
  hintOn = false;
  cheated = false;

  private progress: HillProgress;
  private practice = false;
  private readonly events: HillEvents;
  private readonly random: () => number;

  constructor(events: HillEvents = {}, deps: HillDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
    this.progress = loadProgress();
    // load() emits nothing: the scene's session field is not assigned yet.
    this.load(this.progress.unlocked);
  }

  /* ------------------------------- getters ------------------------------- */

  get bank(): number {
    return this.progress.bank;
  }

  get upgrades(): UpgradeLevels {
    return this.progress.upgrades;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestOverall(): number | null {
    return this.progress.bestOverall;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get playerCar(): Car {
    return this.world.cars[0];
  }

  get rivalCar(): Car {
    return this.world.cars[1];
  }

  get playerFuelCap(): number {
    return fuelCap(this.progress.upgrades);
  }

  get playerEngineMax(): number {
    return engineStats(this.progress.upgrades).max;
  }

  bestForLevel(index = this.levelIndex): number | null {
    const value = this.progress.bestTimes[String(index)];
    return value === undefined ? null : value;
  }

  canNavigate(index: number): boolean {
    return Number.isInteger(index) && index >= 1 && index <= this.progress.unlocked;
  }

  /* ------------------------------- campaign ------------------------------ */

  /** Loads a level into the garage (idle). Emits nothing. */
  private load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.track = makeTrack(this.level);
    this.world = createRace(this.track, {
      cheats: { ...this.cheats },
      upgrades: { ...this.progress.upgrades },
      botSkill: this.level.bot,
    });
    this.phase = "garage";
    this.countdown = COUNTDOWN;
    this.raceTime = 0;
    this.winner = null;
    this.reason = null;
    this.winTime = null;
    this.first = this.random() < 0.5 ? 0 : 1;
    this.cheated = anyCheat(this.cheats);
    this.practice = false;
  }

  /** Opens a level in the garage and refreshes the HUD. */
  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    this.events.onHud?.();
    return true;
  }

  /** Loads any level for practice; wins never save coins, progress or bests. */
  cheatGoTo(index: number): void {
    this.load(index);
    this.practice = true;
    this.events.onHud?.();
  }

  previous(): void {
    this.goTo(Math.max(1, this.levelIndex - 1));
  }

  toGarage(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Starts (or restarts) the race on the current level. */
  startRace(): void {
    this.track = makeTrack(this.level);
    this.world = createRace(this.track, {
      cheats: { ...this.cheats },
      upgrades: { ...this.progress.upgrades },
      botSkill: this.level.bot,
    });
    this.phase = "countdown";
    this.countdown = COUNTDOWN;
    this.raceTime = 0;
    this.winner = null;
    this.reason = null;
    this.winTime = null;
    this.first = this.random() < 0.5 ? 0 : 1;
    this.cheated = anyCheat(this.cheats);
    this.events.onHud?.();
  }

  restart(): void {
    this.startRace();
  }

  /** Pause menu: wipes saved progress, upgrades and coins, then opens level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    if (!this.canNavigate(this.levelIndex + 1)) return;
    this.load(this.levelIndex + 1);
    this.startRace();
  }

  /* -------------------------------- racing ------------------------------- */

  /** Advances the countdown and the two-car race by real elapsed seconds. */
  advance(dt: number, input: DriveInput): void {
    if (this.phase === "countdown") {
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.countdown = 0;
        this.phase = "race";
        this.raceTime = 0;
        this.world.cars[this.first].rel = true;
        this.events.onHud?.();
      }
      return;
    }
    if (this.phase !== "race") return;

    this.raceTime += dt;
    const second: Seat = this.first === 0 ? 1 : 0;
    if (!this.world.cars[second].rel && this.raceTime >= HEAD_START) {
      this.world.cars[second].rel = true;
    }
    const botInput = driverThink(this.world, 1, this.world.botSkill);
    stepCar(this.world, 0, dt, input);
    stepCar(this.world, 1, dt, botInput);
    const outcome = resolveRace(this.world);
    if (outcome) this.endRace(outcome.winner, outcome.reason);
  }

  private endRace(winner: Seat, reason: RaceReason): void {
    this.winner = winner;
    this.reason = reason;
    const time = round2(this.raceTime);
    this.winTime = time;
    this.phase = "result";
    const playerWon = winner === 0;
    let best = false;

    if (playerWon && !this.practice) {
      this.progress.bank += WIN_BANK;
      if (reason === "flag" && !this.cheated) {
        const key = String(this.levelIndex);
        const previous = this.progress.bestTimes[key];
        if (previous === undefined || time < previous) {
          this.progress.bestTimes[key] = time;
          best = true;
        }
        if (this.progress.bestOverall === null || time < this.progress.bestOverall) {
          this.progress.bestOverall = time;
        }
      }
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(this.levelIndex + 1, UNLOCKED_CAP),
      );
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.level.name,
      won: playerWon,
      reason,
      time: this.winTime,
      targetTime: this.level.targetTime,
      targetMet: this.winTime !== null && this.winTime <= this.level.targetTime,
      coins: this.world.coins[0],
      gap: Math.round(this.world.cars[0].x - this.world.cars[1].x),
      best,
      cheated: this.cheated,
      practice: this.practice,
      campaignComplete: playerWon && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    });
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) this.cheated = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.cheats[key];
  }

  /** One-shot cheat actions from the legacy cheat card. */
  cheatOnce(action: "refill" | "skip" | "win"): void {
    if (this.phase !== "race") return;
    const car = this.world.cars[0];
    this.cheated = true;
    if (action === "refill") {
      car.fuel = this.playerFuelCap;
    } else if (action === "skip") {
      car.x = Math.min(this.track.len - 1, car.x + 250);
      car.air = false;
      car.y = this.track.groundY(car.x) - 17;
      car.a = deg(this.track.slopeAt(car.x));
    } else {
      car.x = this.track.len;
    }
    this.events.onHud?.();
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  /** Suggested gas/brake for the hint overlay (perfect driver). */
  hintAdvice(): DriveInput {
    return driverThink(this.world, 0, 1);
  }

  /* -------------------------------- garage ------------------------------- */

  /** Buys the next tier of an upgrade. Returns true when it was purchased. */
  buyUpgrade(key: UpgradeKey): boolean {
    const current = this.progress.upgrades[key];
    if (current >= MAX_UPGRADE) return false;
    const cost = upgradeCost(key, current + 1);
    if (this.progress.bank < cost) return false;
    this.progress.bank -= cost;
    this.progress.upgrades[key] = current + 1;
    saveProgress(this.progress);
    this.events.onHud?.();
    return true;
  }

  upgradeLabel(key: UpgradeKey): string {
    return UPGRADES[key].label;
  }

  upgradeCostFor(key: UpgradeKey): number | null {
    const current = this.progress.upgrades[key];
    return current >= MAX_UPGRADE ? null : upgradeCost(key, current + 1);
  }

  upgradeLevel(key: UpgradeKey): number {
    return this.progress.upgrades[key];
  }

  /* -------------------------------- helpers ------------------------------ */

  fuelPercent(seat: Seat = 0): number {
    const car = this.world.cars[seat];
    const cap = seat === 0 ? this.playerFuelCap : 100;
    return clamp((car.fuel / Math.max(1, cap)) * 100, 0, 100);
  }
}
