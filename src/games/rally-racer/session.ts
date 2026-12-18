/*
 * Rally Racer play session: race phases, the fixed-step simulation, bot
 * field, ghost recording, cheats and campaign progress. Rules, track
 * generation and physics live in logic.ts; the Phaser scene only renders
 * this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace on purpose: the legacy
 * rrCampaign_v1 / rr.ghost.* keys are ignored so old progress starts fresh.
 */
import {
  CAMPAIGN_LEVELS,
  FIXED_DT,
  RALLY_STYLES,
  RALLY_THEMES,
  type RallyCar,
  type RallyCheatKey,
  type RallyCheats,
  type RallyInput,
  type RallyLevelData,
  type RallyStyle,
  type RallyTheme,
  type RallyTrack,
  carSeed,
  clamp,
  collideCars,
  emptyCheats,
  formatTime,
  hashString,
  idleInput,
  levelTarget,
  makeCar,
  makeSolvable,
  mulberry32,
  pointAt,
  progress,
  project,
  rankCars,
  stepCar,
  aiInput,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.rally-racer";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;
const MAX_GHOSTS = 40;
/** Legacy countdown length in seconds. */
const COUNTDOWN_SECONDS = 3.5;
const MAX_FRAME_STEPS = 6;

export type RallyMode = "campaign" | "trial" | "rally" | "daily";
export type RacePhase = "countdown" | "race" | "done";
export type RallyCheatAction = "repair" | "nitro" | "checkpoint";

export interface RallyModeInfo {
  id: RallyMode;
  label: string;
  short: string;
  description: string;
}

export const MODE_LIST: readonly RallyModeInfo[] = [
  { id: "campaign", label: "Campaign 1-100", short: "Stage", description: "100 curated stages with target times; 101+ is endless." },
  { id: "trial", label: "Time trial + ghost", short: "Trial", description: "One lap against your best time and ghost." },
  { id: "rally", label: "Rally stage", short: "Rally", description: "Mixed surfaces, damage and pace notes." },
  { id: "daily", label: "Daily challenge", short: "Daily", description: "A deterministic stage for today's date." },
];

export interface RallyProgress {
  schema: number;
  unlocked: number;
  current: number;
  bestLevel: number;
  bestTimes: Record<string, number>;
  bestOverall: number | null;
  ghosts: Record<string, number[]>;
  daily: Record<string, number>;
}

export interface RallyResult {
  mode: RallyMode;
  level: number;
  name: string;
  endless: boolean;
  finished: boolean;
  time: number | null;
  targetTime: number | null;
  par: number | null;
  position: number;
  fieldSize: number;
  cleared: boolean;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
  damage: number;
  dailyBest: number | null;
}

export interface RallyEvents {
  onHud?: () => void;
  onResult?: (result: RallyResult) => void;
}

export interface RallySessionOptions {
  /** Injectable date key for the daily challenge (defaults to today, UTC). */
  dateKey?: () => string;
}

interface ModeConfig {
  seed: string;
  surface: RallyLevelData["surface"];
  style: RallyStyle;
  theme: RallyTheme;
  laps: number;
  rivals: number;
  skill: number;
  damage: boolean;
  notes: boolean;
  targetPace: number | null;
}

function freshProgress(): RallyProgress {
  return {
    schema: SCHEMA,
    unlocked: 1,
    current: 1,
    bestLevel: 0,
    bestTimes: {},
    bestOverall: null,
    ghosts: {},
    daily: {},
  };
}

function loadProgress(): RallyProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<RallyProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();

    const bestTimes: Record<string, number> = {};
    if (raw.bestTimes && typeof raw.bestTimes === "object") {
      for (const [key, value] of Object.entries(raw.bestTimes)) {
        const numeric = Number(value);
        if (Number.isFinite(numeric) && numeric > 0) bestTimes[key] = numeric;
      }
    }
    const ghosts: Record<string, number[]> = {};
    if (raw.ghosts && typeof raw.ghosts === "object") {
      for (const [key, value] of Object.entries(raw.ghosts)) {
        if (Array.isArray(value) && value.length >= 3 && value.every((frame) => Number.isFinite(Number(frame)))) {
          ghosts[key] = value.map(Number);
        }
      }
    }
    const daily: Record<string, number> = {};
    if (raw.daily && typeof raw.daily === "object") {
      for (const [key, value] of Object.entries(raw.daily)) {
        const numeric = Number(value);
        if (Number.isFinite(numeric) && numeric > 0) daily[key] = numeric;
      }
    }
    const overall = Number(raw.bestOverall);
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      current: Math.max(1, Math.floor(Number(raw.current) || 1)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestTimes,
      bestOverall: Number.isFinite(overall) && overall > 0 ? overall : null,
      ghosts,
      daily,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progressData: RallyProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progressData));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class RallySession {
  mode: RallyMode = "campaign";
  levelIndex = 1;
  level: RallyLevelData;
  track: RallyTrack;
  player!: RallyCar;
  cars: RallyCar[] = [];
  humans: RallyCar[] = [];
  phase: RacePhase = "countdown";
  countdown = COUNTDOWN_SECONDS;
  /** Race clock in seconds (legacy g.t). */
  t = 0;
  step = 0;
  laps = 1;
  damage = false;
  notes = false;
  par: number | null = null;
  targetTime: number | null = null;
  ghostFrames: number[] | null = null;
  frames: number[] = [];
  cheats: RallyCheats = emptyCheats();
  cheated = false;
  controls: RallyInput = idleInput();
  /** Incremented on every load so the view can rebuild its car nodes. */
  version = 0;
  marks: Array<[number, number] | null> = new Array(700).fill(null);
  markIndex = 0;
  markVersion = 0;

  private progress: RallyProgress;
  private accumulator = 0;
  private readonly events: RallyEvents;
  private readonly dateKey: () => string;

  constructor(events: RallyEvents = {}, options: RallySessionOptions = {}) {
    this.events = events;
    this.dateKey = options.dateKey ?? (() => new Date().toISOString().slice(0, 10));
    this.progress = loadProgress();
    this.level = levelConfig(1);
    this.track = makeSolvable(this.level.seed, this.level.surface, {
      style: this.level.style,
      theme: this.level.theme,
    });
    // load() emits nothing: the scene's session field is not assigned yet.
    this.load(clamp(this.progress.current, 1, this.progress.unlocked), false);
  }

  /* ------------------------------- getters ------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestOverall(): number | null {
    return this.progress.bestOverall;
  }

  get endless(): boolean {
    return this.mode === "campaign" && this.levelIndex > CAMPAIGN_LEVELS;
  }

  get modeInfo(): RallyModeInfo {
    return MODE_LIST.find((entry) => entry.id === this.mode) ?? MODE_LIST[0] ?? {
      id: "campaign",
      label: "Campaign",
      short: "Stage",
      description: "",
    };
  }

  get position(): number {
    return rankCars(this.cars).indexOf(this.player) + 1;
  }

  get maxLaps(): number {
    return this.laps;
  }

  get bestForMode(): number | null {
    const value = this.progress.bestTimes[this.progressKey()];
    return value === undefined ? null : value;
  }

  get dailyBest(): number | null {
    const value = this.progress.daily[this.dateKey()];
    return value === undefined ? null : value;
  }

  /** The target time formatted for the HUD. */
  get targetLabel(): string {
    return this.targetTime === null ? "--:--.--" : formatTime(this.targetTime);
  }

  /* ------------------------------- campaign ------------------------------ */

  /**
   * Loads a level (and the current mode) and starts a fresh race. Emits
   * nothing unless `emit` is true.
   */
  load(index: number, emit = true, practice = false): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    const config = this.modeConfig();
    this.track = makeSolvable(config.seed, config.surface, { style: config.style, theme: config.theme });
    this.par = this.track.par;
    this.targetTime =
      config.targetPace !== null && this.par !== null
        ? levelTarget({ ...this.level, pace: config.targetPace }, this.par)
        : null;
    this.laps = config.laps;
    this.damage = config.damage;
    this.notes = config.notes;
    this.setupCars(config);
    this.phase = "countdown";
    this.countdown = COUNTDOWN_SECONDS;
    this.t = 0;
    this.step = 0;
    this.accumulator = 0;
    this.frames = [];
    this.ghostFrames = this.progress.ghosts[this.progressKey()] ?? null;
    this.marks = new Array(700).fill(null);
    this.markIndex = 0;
    this.markVersion += 1;
    this.controls = idleInput();
    this.cheats = emptyCheats();
    this.cheated = practice;
    this.version += 1;

    if (this.mode === "campaign" && !practice) {
      this.progress.current = this.levelIndex;
      saveProgress(this.progress);
    }
    if (emit) this.events.onHud?.();
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Pause menu: wipes saved progress, ghosts and daily records, then restarts level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  previous(): void {
    this.load(Math.max(1, this.levelIndex - 1));
  }

  canNavigate(index: number): boolean {
    if (!Number.isInteger(index) || index < 1) return false;
    if (index <= CAMPAIGN_LEVELS) return true;
    return index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    return true;
  }

  /** Loads any level for practice; records and unlocks are never saved. */
  cheatLoad(index: number): void {
    this.load(Math.max(1, Math.floor(index)), true, true);
  }

  setMode(mode: RallyMode): void {
    this.mode = mode;
    this.load(this.levelIndex);
  }

  /* --------------------------------- race -------------------------------- */

  setControls(controls: RallyInput): void {
    this.controls = controls;
  }

  toggleCheat(key: RallyCheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) this.cheated = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatEnabled(key: RallyCheatKey): boolean {
    return this.cheats[key];
  }

  cheatAction(action: RallyCheatAction): void {
    const car = this.player;
    this.cheated = true;
    if (action === "repair") car.dmg = 0;
    else if (action === "nitro") car.nitro = 100;
    else if (action === "checkpoint" && !car.finished) {
      const base =
        car.nextCp < this.track.cp.length
          ? car.lap * this.track.N + (this.track.cp[car.nextCp] ?? 0)
          : (car.lap + 1) * this.track.N;
      const point = pointAt(this.track, base);
      const speed = Math.hypot(car.vx, car.vy);
      const angle = this.track.ang[Math.floor(((base % this.track.N) + this.track.N) % this.track.N)] ?? car.a;
      car.x = point[0];
      car.y = point[1];
      car.a = angle;
      car.vx = Math.cos(angle) * speed;
      car.vy = Math.sin(angle) * speed;
      project(this.track, car, true);
      car.lastIdx = car.idx;
      car.prog = base + 0.6;
      car.maxProg = car.prog;
      car.idx = (base + 0.6) % this.track.N;
      car.lastIdx = car.idx;
    }
    this.events.onHud?.();
  }

  /** Advances by real elapsed milliseconds using the legacy 60 Hz step. */
  advance(dtMs: number): void {
    if (this.phase === "done") return;
    if (this.phase === "countdown") {
      this.countdown -= dtMs / 1000;
      if (this.countdown <= 0) {
        this.countdown = 0;
        this.phase = "race";
        this.t = 0;
        this.accumulator = 0;
      }
      return;
    }

    this.accumulator += dtMs / 1000;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < MAX_FRAME_STEPS && this.phase === "race") {
      this.tick(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps += 1;
    }
    if (steps >= MAX_FRAME_STEPS) this.accumulator = 0;
  }

  private tick(dt: number): void {
    this.t += dt;
    this.step += 1;
    for (const car of this.cars) {
      const human = car.human !== null && !car.finished;
      const input = human
        ? this.cheats.assist
          ? aiInput(this.track, car, this.cars, this.t, 1)
          : this.controls
        : aiInput(this.track, car, this.cars, this.t, this.cheats.slow ? 0.7 : 1);
      stepCar(this.track, car, input, dt, { dmg: this.damage, cheat: human ? this.cheats : null });
      if (car.skid && this.step % 2 === 0) {
        this.marks[this.markIndex] = [car.x, car.y];
        this.markIndex = (this.markIndex + 1) % this.marks.length;
        this.markVersion += 1;
      }
      const event = progress(this.track, car, this.t, this.laps);
      if (car.human !== null && event) {
        car.flash = {
          t:
            event === "finish"
              ? `Finish ${formatTime(car.finishTime)}`
              : event === "lap"
                ? `Lap ${car.lap} \u00b7 ${formatTime(car.lapTimes[car.lapTimes.length - 1])}`
                : "Checkpoint",
          u: this.t + 2,
        };
      }
    }

    collideCars(this.cars, this.damage, this.cheats);

    if (this.step % 6 === 0) {
      rankCars(this.cars).forEach((car, index) => {
        car.pos = index + 1;
      });
    }

    if ((this.step - 1) % 3 === 0 && !this.player.finished) {
      this.frames.push(Math.round(this.player.x), Math.round(this.player.y), Math.round(this.player.a * 100));
    }

    if (this.humans.every((car) => car.finished)) this.endRace();
  }

  private endRace(): void {
    this.phase = "done";
    const player = this.player;
    const order = rankCars(this.cars);
    const position = order.indexOf(player) + 1;
    const time = player.finished ? player.finishTime : null;
    const cleared =
      this.mode === "campaign"
        ? time !== null && this.targetTime !== null && time <= this.targetTime
        : time !== null;
    const best = this.saveResult(time, cleared);

    this.events.onHud?.();
    this.events.onResult?.({
      mode: this.mode,
      level: this.levelIndex,
      name: this.level.name,
      endless: this.endless,
      finished: player.finished,
      time,
      targetTime: this.targetTime,
      par: this.par,
      position,
      fieldSize: this.cars.length,
      cleared,
      best,
      cheated: this.cheated,
      campaignComplete: this.mode === "campaign" && cleared && this.levelIndex >= CAMPAIGN_LEVELS,
      damage: player.dmg,
      dailyBest: this.dailyBest,
    });
  }

  /** Saves best time/ghost and campaign unlock. Cheated runs never count. */
  private saveResult(time: number | null, cleared: boolean): boolean {
    if (time === null || this.cheated) return false;
    const key = this.progressKey();
    let best = false;
    const previous = this.progress.bestTimes[key];
    if (previous === undefined || time < previous) {
      this.progress.bestTimes[key] = time;
      best = true;
      if (this.frames.length > 0) {
        this.progress.ghosts[key] = this.frames.slice();
        this.trimGhosts();
      }
    }
    if (this.progress.bestOverall === null || time < this.progress.bestOverall) {
      this.progress.bestOverall = time;
    }
    if (this.mode === "daily") {
      const day = this.dateKey();
      const daily = this.progress.daily[day];
      if (daily === undefined || time < daily) this.progress.daily[day] = time;
    }
    if (this.mode === "campaign" && cleared) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(UNLOCKED_CAP, this.levelIndex + 1),
      );
      this.progress.current = Math.min(this.progress.unlocked, this.levelIndex + 1);
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
    }
    saveProgress(this.progress);
    return best;
  }

  private trimGhosts(): void {
    const keys = Object.keys(this.progress.ghosts);
    while (keys.length > MAX_GHOSTS) {
      const oldest = keys.shift();
      if (oldest === undefined) break;
      delete this.progress.ghosts[oldest];
    }
  }

  private progressKey(): string {
    return this.mode === "daily" ? `daily:${this.dateKey()}` : `${this.mode}:${this.levelIndex}`;
  }

  /* ------------------------------- internals ------------------------------ */

  private modeConfig(): ModeConfig {
    const level = this.level;
    switch (this.mode) {
      case "trial":
        return {
          seed: level.seed,
          surface: level.surface,
          style: level.style ?? "circuit",
          theme: level.theme ?? "fields",
          laps: 1,
          rivals: 0,
          skill: 0.9,
          damage: false,
          notes: false,
          targetPace: null,
        };
      case "rally":
        return {
          seed: level.seed,
          surface: "mixed",
          style: level.style ?? "winding",
          theme: level.theme ?? "forest",
          laps: 1,
          rivals: Math.min(3, level.rivals + 1),
          skill: level.skill,
          damage: true,
          notes: true,
          targetPace: null,
        };
      case "daily": {
        const stamp = hashString(`RR-D${this.dateKey()}`);
        return {
          seed: `RR-D${this.dateKey()}`,
          surface: "mixed",
          style: RALLY_STYLES[stamp % RALLY_STYLES.length] ?? "winding",
          theme: RALLY_THEMES[(stamp >>> 4) % RALLY_THEMES.length] ?? "forest",
          laps: 1,
          rivals: 0,
          skill: 0.9,
          damage: true,
          notes: true,
          targetPace: null,
        };
      }
      case "campaign":
      default:
        return {
          seed: level.seed,
          surface: level.surface,
          style: level.style ?? "circuit",
          theme: level.theme ?? "fields",
          laps: level.laps,
          rivals: level.rivals,
          skill: level.skill,
          damage: level.damage,
          notes: level.notes,
          targetPace: level.pace,
        };
    }
  }

  private setupCars(config: ModeConfig): void {
    const total = 1 + config.rivals;
    const order = Array.from({ length: total }, (_, index) => index);
    const colors = ["#f59e0b", "#10b981", "#8b5cf6", "#64748b", "#ec4899"];
    const names = ["Bima", "Sari", "Joko", "Dewi", "Raka"];
    const seeded = mulberry32(carSeed(this.track.seed, this.levelIndex, this.mode));

    this.cars = [];
    this.humans = [];
    const player = makeCar(this.track, {
      name: "You",
      color: "#ef4444",
      slot: order[0] ?? 0,
      human: 0,
      skill: 0.9,
      bias: 1,
      phase: 0,
      lane: 0,
    });
    this.player = player;
    this.cars.push(player);
    this.humans.push(player);

    for (let k = 0; k < config.rivals; k += 1) {
      this.cars.push(
        makeCar(this.track, {
          name: names[k] ?? `Bot ${k + 1}`,
          color: colors[k] ?? "#94a3b8",
          slot: order[1 + k] ?? k + 1,
          skill: config.skill * (0.97 + seeded() * 0.03),
          lane: (seeded() * 2 - 1) * 0.5,
          bias: seeded() < 0.5 ? -1 : 1,
          phase: seeded() * 6,
          random: seeded,
        }),
      );
    }
  }
}
