/*
 * Plants vs. Zombies session: owns the current match, the mode (campaign, endless,
 * random, versus bot, local 2P), the speed/pause flags and the campaign
 * progress. Rules live in logic.ts, campaign data in levels.ts.
 * No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy sproutDefenseSave and
 * sproutDefenseCampaign_v1 keys are intentionally ignored so old progress
 * never leaks into the new campaign.
 */
import {
  DT,
  PLANT_KINDS,
  ZOMBIE_KINDS,
  act,
  mulberry32,
  newState,
  plantBot,
  step,
  zombieBot,
  type ActionError,
  type PlantKind,
  type Side,
  type PvzAction,
  type PvzState,
  type ZombieKind,
} from "./logic";
import {
  CAMPAIGN_LEVELS,
  genLevel,
  levelConfig,
  randParams,
  type PlantsVsZombiesLevel,
} from "./levels";

export const PROGRESS_KEY = "gamespace.v2.plants-vs-zombies";
const SCHEMA = 1;

export type PvzMode = "campaign" | "random" | "versusBot" | "local";

export interface PvzResult {
  mode: PvzMode;
  level: number;
  name: string;
  endless: boolean;
  winner: Side | null;
  humanSides: Side[];
  /** True when the first human side won (local mode reports the winner too). */
  win: boolean;
  cheated: boolean;
  cleared: number;
  unlocked: number;
  bestLevel: number;
}

export interface PlantsVsZombiesEvents {
  onHud?: () => void;
  onResult?: (result: PvzResult) => void;
}

export interface Progress {
  schema: number;
  unlocked: number;
  cleared: number;
  bestLevel: number;
  endlessUnlocked: number;
  wins: number;
  losses: number;
  helpSeen: boolean;
  sound: boolean;
  randomSeed: number;
}

export function freshProgress(): Progress {
  return {
    schema: SCHEMA,
    unlocked: 1,
    cleared: 0,
    bestLevel: 0,
    endlessUnlocked: CAMPAIGN_LEVELS + 1,
    wins: 0,
    losses: 0,
    helpSeen: false,
    sound: true,
    randomSeed: 1234,
  };
}

export function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(PROGRESS_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(CAMPAIGN_LEVELS + 9999, Math.floor(Number(raw.unlocked) || 1))),
      cleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, Math.floor(Number(raw.cleared) || 0))),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      endlessUnlocked: Math.max(CAMPAIGN_LEVELS + 1, Math.floor(Number(raw.endlessUnlocked) || CAMPAIGN_LEVELS + 1)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
      helpSeen: Boolean(raw.helpSeen),
      sound: raw.sound !== false,
      randomSeed: Math.abs(Math.floor(Number(raw.randomSeed) || 1234)) || 1234,
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

const OTHER: Record<Side, Side> = { plants: "zombies", zombies: "plants" };

export class PlantsVsZombiesSession {
  mode: PvzMode = "campaign";
  levelIndex = 1;
  state: PvzState;
  speed = 1;
  paused = false;
  humanSides: Side[] = ["plants"];
  botSide: Side | null = null;
  cheated = false;
  randomSeed = 1234;

  private progress: Progress;
  private readonly events: PlantsVsZombiesEvents;
  private rng: () => number;
  private accumulator = 0;
  private botClock = 1.5;
  private reported = false;

  constructor(events: PlantsVsZombiesEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.randomSeed = this.progress.randomSeed;
    this.state = this.buildLevelState(levelConfig(this.levelIndex), "campaign", this.levelIndex);
    this.rng = mulberry32(this.state.seed);
  }

  /* ------------------------------- progress -------------------------------- */

  get progressData(): Progress {
    return this.progress;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get cleared(): number {
    return this.progress.cleared;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get endlessUnlocked(): number {
    return this.progress.endlessUnlocked;
  }

  get wins(): number {
    return this.progress.wins;
  }

  get losses(): number {
    return this.progress.losses;
  }

  get helpSeen(): boolean {
    return this.progress.helpSeen;
  }

  get soundOn(): boolean {
    return this.progress.sound;
  }

  markHelpSeen(): void {
    if (this.progress.helpSeen) return;
    this.progress.helpSeen = true;
    saveProgress(this.progress);
  }

  toggleSound(): boolean {
    this.progress.sound = !this.progress.sound;
    saveProgress(this.progress);
    return this.progress.sound;
  }

  /* ------------------------------- read state ------------------------------ */

  get over(): boolean {
    return this.state.phase === "over";
  }

  get endless(): boolean {
    return Boolean(this.state.level?.endless);
  }

  get levelName(): string {
    return this.state.level?.name ?? "Skirmish";
  }

  get isPvp(): boolean {
    return this.state.mode === "pvp";
  }

  get resultWinner(): Side | null {
    return this.state.winner;
  }

  /* -------------------------------- lifecycle ------------------------------ */

  startCampaign(index: number): void {
    const level = Math.max(1, Math.floor(Number(index) || 1));
    this.mode = "campaign";
    this.levelIndex = level;
    this.humanSides = ["plants"];
    this.botSide = null;
    this.state = this.buildLevelState(levelConfig(level), "campaign", level);
    this.afterStart();
  }

  startRandom(seed: number): void {
    const normalized = Math.abs(Math.floor(Number(seed) || 1234)) || 1234;
    this.mode = "random";
    this.levelIndex = 0;
    this.randomSeed = normalized;
    this.progress.randomSeed = normalized;
    saveProgress(this.progress);
    this.humanSides = ["plants"];
    this.botSide = null;
    const level = genLevel(randParams(normalized));
    const first: Side = mulberry32((normalized ^ 0x9e3779b9) >>> 0)() < 0.5 ? "plants" : "zombies";
    this.state = this.buildLevelState(
      { ...level, name: `Seed #${normalized}`, first },
      "random",
      0,
    );
    this.afterStart();
  }

  startVersus(kind: "versusBot" | "local", humanSide: Side, seed = Date.now()): void {
    this.mode = kind;
    this.levelIndex = 0;
    this.humanSides = kind === "local" ? ["plants", "zombies"] : [humanSide];
    this.botSide = kind === "versusBot" ? OTHER[humanSide] : null;
    const sides: Side[] = kind === "local" ? ["plants", "zombies"] : [humanSide, OTHER[humanSide]];
    const normalizedSeed = seed >>> 0;
    this.state = newState({
      mode: "pvp",
      lanes: 5,
      plants: PLANT_KINDS,
      zombies: ZOMBIE_KINDS,
      waves: [],
      sides,
      first: mulberry32(normalizedSeed)() < 0.5 ? "plants" : "zombies",
      sunStart: 150,
      sunInc: 6,
      brainStart: 100,
      brainInc: 6,
      limit: 180,
      seed: normalizedSeed,
    });
    this.afterStart();
  }

  restart(): void {
    if (this.mode === "campaign") this.startCampaign(this.levelIndex);
    else if (this.mode === "random") this.startRandom(this.randomSeed);
    else this.startVersus(this.mode, this.humanSides[0] ?? "plants");
  }

  next(): void {
    if (this.mode === "campaign") this.startCampaign(this.levelIndex + 1);
    else if (this.mode === "random") this.startRandom(this.randomSeed + 1);
    else this.startVersus(this.mode, this.humanSides[0] ?? "plants");
  }

  previous(): void {
    if (this.mode === "campaign") this.startCampaign(Math.max(1, this.levelIndex - 1));
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    this.randomSeed = this.progress.randomSeed;
    saveProgress(this.progress);
    this.startCampaign(1);
  }

  /** Loads any campaign level for practice; progress is never saved. */
  cheatGoTo(index: number): void {
    this.startCampaign(index);
    this.cheated = true;
  }

  private afterStart(): void {
    this.reported = false;
    this.accumulator = 0;
    this.botClock = 1.5;
    this.speed = 1;
    this.paused = false;
    this.cheated = false;
    this.rng = mulberry32(this.state.seed);
    this.events.onHud?.();
  }

  private buildLevelState(level: PlantsVsZombiesLevel, kind: string, number: number): PvzState {
    const first = level.first;
    const at = first === "zombies" ? 3 : 12;
    return newState({
      mode: "pve",
      lanes: level.lanes,
      plants: level.plants,
      zombies: level.zombies,
      waves: level.waves.map((wave) => ({ ...wave, t: wave.t + at })),
      sides: ["plants", "zombies"],
      first,
      sunStart: level.sun,
      sunInc: level.sunInc,
      brainStart: 0,
      brainInc: 0,
      hpMul: level.hpMul,
      spdMul: level.spdMul,
      level: {
        kind,
        no: Math.max(0, number - 1),
        seed: level.seed,
        name: level.name,
        endless: level.endless,
      },
      seed: level.seed,
    });
  }

  /* -------------------------------- gameplay ------------------------------- */

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  setSpeed(speed: number): void {
    this.speed = Math.max(1, Math.min(3, Math.floor(speed) || 1));
    this.events.onHud?.();
  }

  apply(side: Side, action: PvzAction): ActionError | null {
    const error = act(this.state, side, action);
    if (!error) this.events.onHud?.();
    return error;
  }

  place(kind: PlantKind, lane: number, col: number, side: Side = "plants"): ActionError | null {
    return this.apply(side, { type: "place", kind, lane, col });
  }

  spawn(kind: ZombieKind, lane: number, side: Side = "zombies"): ActionError | null {
    return this.apply(side, { type: "spawn", kind, lane });
  }

  /** Advances the fixed-step simulation, including the versus bot. */
  step(deltaSeconds: number): void {
    if (this.paused || this.state.phase !== "play") return;
    this.accumulator += Math.min(deltaSeconds, 0.25) * this.speed;
    let guard = 0;
    while (this.accumulator >= DT && this.state.phase === "play" && guard < 240) {
      this.accumulator -= DT;
      step(this.state);
      this.botTick();
      guard += 1;
    }
    if (this.accumulator > DT * 240) this.accumulator = 0;
    this.finish();
  }

  private botTick(): void {
    const side = this.botSide;
    if (!side) return;
    this.botClock -= DT;
    if (this.botClock > 0) return;
    this.botClock = side === "plants" ? 0.9 + this.rng() * 0.7 : 1.4 + this.rng();
    const action = side === "plants" ? plantBot(this.state) : zombieBot(this.state, this.rng);
    if (action) act(this.state, side, action);
  }

  /* --------------------------------- cheats -------------------------------- */

  cheat(kind: "sun" | "nocd" | "freeze" | "god" | "kill" | "win" | "speed"): void {
    const state = this.state;
    if (state.phase !== "play") return;
    this.cheated = true;
    const me = this.humanSides[0] ?? "plants";
    if (kind === "sun") state.res[me] += 500;
    else if (kind === "nocd" || kind === "freeze" || kind === "god") state.cheat[kind] = !state.cheat[kind];
    else if (kind === "kill") state.zombies = [];
    else if (kind === "win") {
      state.phase = "over";
      state.winner = me;
    } else if (kind === "speed") this.speed = this.speed >= 3 ? 1 : this.speed + 1;
    this.events.onHud?.();
    if (state.phase === "over") this.finish();
  }

  /* --------------------------------- result -------------------------------- */

  private finish(): void {
    if (this.reported || this.state.phase !== "over") return;
    this.reported = true;
    const winner = this.state.winner;
    const firstHuman = this.humanSides[0] ?? "plants";
    const win = winner === firstHuman;
    if (this.mode === "campaign" && !this.cheated) {
      if (win) {
        const level = this.levelIndex;
        if (level <= CAMPAIGN_LEVELS) {
          this.progress.cleared = Math.max(this.progress.cleared, level);
          this.progress.unlocked = Math.max(this.progress.unlocked, level + 1);
        } else {
          this.progress.endlessUnlocked = Math.max(this.progress.endlessUnlocked, level + 1);
        }
        this.progress.bestLevel = Math.max(this.progress.bestLevel, level);
        this.progress.wins += 1;
      } else {
        this.progress.losses += 1;
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      mode: this.mode,
      level: this.levelIndex,
      name: this.levelName,
      endless: this.endless,
      winner,
      humanSides: [...this.humanSides],
      win,
      cheated: this.cheated,
      cleared: this.progress.cleared,
      unlocked: this.progress.unlocked,
      bestLevel: this.progress.bestLevel,
    });
  }
}
