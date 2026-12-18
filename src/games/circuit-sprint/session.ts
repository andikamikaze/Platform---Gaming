/*
 * Circuit Sprint play session: race phases, fixed-step simulation, cheats,
 * hint state, campaign progress and best times. Rules/physics live in
 * logic.ts; the Phaser scene only renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace on purpose: the legacy
 * circuitSprintCampaign_v1 storage is ignored so old progress starts fresh.
 */
import {
  type CheatKey,
  type Cheats,
  type CircuitLevelData,
  type Controls,
  type Kart,
  type Track,
  STEP_MS,
  buildTrack,
  emptyCheats,
  makeKarts,
  mulberry32,
  raceOrder,
  racePosition,
  stepRace,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.circuit-sprint";
const SCHEMA = 1;
const UNLOCKED_CAP = 9999;

export type Phase = "count" | "race" | "over";

export interface CircuitProgress {
  schema: number;
  unlocked: number;
  cleared: number;
  bestByLevel: Record<string, number>;
  bestOverall: number | null;
}

export interface RaceEntry {
  kart: number;
  ms: number | null;
}

export interface CircuitResult {
  level: number;
  position: number;
  finished: boolean;
  timeMs: number | null;
  targetTime: number;
  targetPos: number;
  cleared: boolean;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
  order: readonly RaceEntry[];
  winnerKart: number;
}

export interface CircuitEvents {
  onHud?: () => void;
  onResult?: (result: CircuitResult) => void;
}

function freshProgress(): CircuitProgress {
  return { schema: SCHEMA, unlocked: 1, cleared: 0, bestByLevel: {}, bestOverall: null };
}

function loadProgress(): CircuitProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<CircuitProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    if (raw.bestByLevel && typeof raw.bestByLevel === "object") {
      for (const [key, value] of Object.entries(raw.bestByLevel)) {
        const seconds = Number(value);
        if (Number.isFinite(seconds) && seconds > 0) bestByLevel[key] = seconds;
      }
    }
    const overall = Number(raw.bestOverall);
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      cleared: Math.max(0, Math.floor(Number(raw.cleared) || 0)),
      bestByLevel,
      bestOverall: Number.isFinite(overall) && overall > 0 ? overall : null,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: CircuitProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

function anyCheat(cheats: Cheats): boolean {
  return Object.values(cheats).some(Boolean);
}

export class CircuitSprintSession {
  levelIndex = 1;
  level: CircuitLevelData = levelConfig(1);
  track: Track = buildTrack(this.level.track);
  karts: Kart[] = [];
  phase: Phase = "count";
  countMs = 0;
  raceMs = 0;
  topSpeed = 0;
  results: RaceEntry[] | null = null;
  cheats: Cheats = emptyCheats();
  cheated = false;
  hintOn = false;
  controls: Controls = { up: false, down: false, steer: 0 };

  private progress: CircuitProgress;
  private accumulator = 0;
  private readonly events: CircuitEvents;

  constructor(events: CircuitEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // start() emits nothing: the scene's session field is not assigned yet.
    this.start(this.progress.unlocked, false);
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get cleared(): number {
    return this.progress.cleared;
  }

  get bestOverall(): number | null {
    return this.progress.bestOverall;
  }

  get playerKart(): Kart | undefined {
    return this.karts[0];
  }

  get position(): number {
    return racePosition(this.karts, 0);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  bestForLevel(index = this.levelIndex): number | null {
    const value = this.progress.bestByLevel[String(index)];
    return value === undefined ? null : value;
  }

  canNavigate(index: number): boolean {
    return Number.isInteger(index) && index >= 1 && index <= this.progress.unlocked;
  }

  start(index: number, emit = true): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.track = buildTrack(this.level.track);
    this.karts = makeKarts(this.track, this.level, mulberry32((this.levelIndex * 40503 + 7919) >>> 0));
    this.phase = "count";
    this.countMs = 3000;
    this.raceMs = 0;
    this.results = null;
    this.accumulator = 0;
    this.topSpeed = 0;
    this.cheated = anyCheat(this.cheats);
    this.controls = { up: false, down: false, steer: 0 };
    if (emit) this.events.onHud?.();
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

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.start(index);
    return true;
  }

  setControls(controls: Controls): void {
    this.controls = controls;
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key] && this.phase === "race") this.cheated = true;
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

  /**
   * Advances the race by real elapsed milliseconds. The simulation itself
   * runs on the legacy 120 Hz fixed step; at most 16 steps per frame.
   */
  advance(dtMs: number): void {
    if (this.phase === "count") {
      this.countMs -= dtMs;
      if (this.countMs <= 0) {
        this.countMs = 0;
        this.phase = "race";
        this.raceMs = 0;
        this.accumulator = 0;
      }
      return;
    }
    if (this.phase !== "race") return;

    this.accumulator += dtMs;
    let steps = 0;
    while (this.accumulator >= STEP_MS && steps < 16) {
      this.raceMs += STEP_MS;
      const finished = stepRace(
        {
          track: this.track,
          laps: this.level.laps,
          raceMs: this.raceMs,
          cheats: this.cheats,
          humanIndex: 0,
        },
        this.karts,
        this.controls,
        STEP_MS / 1000,
      );
      this.accumulator -= STEP_MS;
      steps += 1;
      const player = this.karts[0];
      if (player && player.sp > this.topSpeed) this.topSpeed = player.sp;
      if (finished) {
        this.accumulator = 0;
        this.endRace();
        return;
      }
    }
    if (steps >= 16) this.accumulator = 0;
  }

  private endRace(): void {
    this.phase = "over";
    const order = raceOrder(this.karts);
    this.results = order.map((kart) => ({
      kart,
      ms: this.karts[kart]?.fin ? this.karts[kart]?.finMs ?? null : null,
    }));
    const player = this.karts[0];
    const position = order.indexOf(0) + 1;
    const finished = Boolean(player?.fin);
    const timeMs = finished ? player?.finMs ?? null : null;
    const cleared =
      finished && position <= this.level.targetPos && (timeMs ?? Infinity) / 1000 <= this.level.targetTime;
    const best = this.saveBest(timeMs, cleared);

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      position,
      finished,
      timeMs,
      targetTime: this.level.targetTime,
      targetPos: this.level.targetPos,
      cleared,
      best,
      cheated: this.cheated,
      campaignComplete: cleared && this.levelIndex >= CAMPAIGN_LEVELS,
      order: this.results,
      winnerKart: order[0] ?? 0,
    });
  }

  /** Saves a best time and campaign unlock. Cheated runs never count. */
  private saveBest(timeMs: number | null, cleared: boolean): boolean {
    if (this.cheated || timeMs === null) return false;
    const seconds = timeMs / 1000;
    const key = String(this.levelIndex);
    const previous = this.progress.bestByLevel[key];
    let best = false;
    if (previous === undefined || seconds < previous) {
      this.progress.bestByLevel[key] = seconds;
      best = true;
    }
    if (this.progress.bestOverall === null || seconds < this.progress.bestOverall) {
      this.progress.bestOverall = seconds;
    }
    if (cleared) {
      this.progress.cleared = Math.max(this.progress.cleared, this.levelIndex);
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
    }
    saveProgress(this.progress);
    return best;
  }
}
