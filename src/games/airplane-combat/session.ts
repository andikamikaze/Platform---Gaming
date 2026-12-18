/*
 * Airplane Combat play session: campaign progress, hangar/launch lifecycle,
 * cheats and result reporting. Rules and the simulation live in logic.ts; the
 * Phaser scene renders this state and forwards input. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy skyArcadeCampaign_v2
 * and sky-arcade-best keys are intentionally ignored (progress reset).
 */
import {
  type AircraftKey,
  type CheatActionKey,
  type CheatFlags,
  type CheatKey,
  type GameState,
  MAX_LEVEL,
  type InputState,
  clearLevel,
  createGameState,
  killFoe,
  normalizeInput,
  setVehicle,
  startLevel,
  stepWorld,
} from "./logic";
import { CAMPAIGN_LEVELS, isEndless, levelConfig, levelLabel, missionName } from "./levels";

const STORAGE_KEY = "gamespace.v2.airplane-combat";
const SCHEMA = 1;

export interface AirplaneProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
  bestLevel: number;
  clears: number;
}

export interface AirplaneResult {
  kind: "clear" | "over";
  level: number;
  name: string;
  score: number;
  best: number;
  bonus: number;
  kills: number;
  campaignComplete: boolean;
  endless: boolean;
}

export interface AirplaneSessionEvents {
  onHud?: () => void;
  onResult?: (result: AirplaneResult) => void;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

export function freshProgress(): AirplaneProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 0, clears: 0 };
}

function loadProgress(): AirplaneProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<AirplaneProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      clears: Math.max(0, Math.floor(Number(raw.clears) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: AirplaneProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class AirplaneCombatSession {
  state: GameState;
  levelIndex: number;

  private progress: AirplaneProgress;
  private readonly events: AirplaneSessionEvents;
  private reported = false;
  private practice = false;
  private runCounter = 0;

  constructor(events: AirplaneSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    // createGameState never emits: the scene's session field is not assigned yet.
    this.state = this.freshState(this.levelIndex);
  }

  /* ------------------------------- getters ------------------------------- */

  get best(): number {
    return Math.max(this.progress.bestScore, this.state.score);
  }

  get storedBest(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get clears(): number {
    return this.progress.clears;
  }

  get endless(): boolean {
    return isEndless(this.levelIndex);
  }

  get name(): string {
    return missionName(this.levelIndex);
  }

  get label(): string {
    return levelLabel(this.levelIndex);
  }

  get cheats(): CheatFlags {
    return this.state.cheats;
  }

  get player() {
    return this.state.players[0];
  }

  /* ------------------------------ lifecycle ------------------------------ */

  selectCraft(key: AircraftKey): void {
    setVehicle(this.state, 0, key);
    this.events.onHud?.();
  }

  launch(): void {
    if (this.state.phase !== "select") return;
    this.practice = false;
    startLevel(this.state, this.levelIndex, levelConfig(this.levelIndex), true);
    this.reported = false;
    this.events.onHud?.();
  }

  next(): void {
    if (this.state.phase !== "clear") return;
    this.practice = false;
    this.levelIndex = clampLevel(this.levelIndex + 1);
    this.reported = false;
    startLevel(this.state, this.levelIndex, levelConfig(this.levelIndex), false);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at mission 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.levelIndex = 1;
    this.state = this.freshState(this.levelIndex);
    this.practice = false;
    this.reported = false;
    startLevel(this.state, this.levelIndex, levelConfig(this.levelIndex), true);
    this.events.onHud?.();
  }

  /** Replays the current mission from a fresh run (also the Retry action). */
  restart(): void {
    const craft = this.player?.veh ?? "fighter";
    const cheats = { ...this.state.cheats };
    this.practice = false;
    this.state = this.freshState(this.levelIndex, craft);
    this.state.cheats = cheats;
    this.reported = false;
    startLevel(this.state, this.levelIndex, levelConfig(this.levelIndex), false);
    this.events.onHud?.();
  }

  /** Jump to any mission (cheat level picker). Keeps craft and cheat flags. */
  load(index: number): boolean {
    if (!Number.isInteger(index) || index < 1 || index > MAX_LEVEL) return false;
    const craft = this.player?.veh ?? "fighter";
    const cheats = { ...this.state.cheats };
    this.levelIndex = clampLevel(index);
    this.state = this.freshState(this.levelIndex, craft);
    this.state.cheats = cheats;
    this.reported = false;
    startLevel(this.state, this.levelIndex, levelConfig(this.levelIndex), false);
    this.practice = true;
    this.events.onHud?.();
    return true;
  }

  /** Back to the hangar (aircraft select) at the highest unlocked mission. */
  toHangar(): void {
    const craft = this.player?.veh ?? "fighter";
    this.practice = false;
    this.levelIndex = this.progress.unlocked;
    this.state = this.freshState(this.levelIndex, craft);
    this.reported = false;
    this.events.onHud?.();
  }

  pause(paused: boolean): void {
    this.state.paused = paused;
  }

  /* -------------------------------- simulation --------------------------- */

  /** Advances the world one frame. Returns the sanitized input actually used. */
  advance(dtReal: number, input: InputState): void {
    if (this.state.phase === "select" || this.state.phase === "clear" || this.state.phase === "over") {
      this.settle();
      return;
    }
    stepWorld(this.state, dtReal, [normalizeInput(input)]);
    this.settle();
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    this.state.cheats[key] = !this.state.cheats[key];
    this.events.onHud?.();
    return this.state.cheats[key];
  }

  cheatAction(key: CheatActionKey): void {
    const s = this.state;
    if (key === "heal") {
      for (const p of s.players) {
        p.hp = p.maxHp;
        p.alive = true;
        p.respawn = 0;
        p.flash = 0.4;
      }
    } else if (key === "refill") {
      for (const p of s.players) p.ammo = p.maxAmmo;
    } else if (key === "pow") {
      for (const p of s.players) p.pow = 2;
    } else if (key === "flare") {
      for (const p of s.players) p.flares = 3;
    } else if (key === "score") {
      s.score += 2500;
    } else if (key === "clear") {
      s.plan.length = 0;
      for (const f of s.foes) killFoe(s, f, 0);
      s.foes = [];
      if (s.phase === "play") clearLevel(s);
      this.settle();
    }
    this.events.onHud?.();
  }

  /* ------------------------------- internals ------------------------------ */

  private seed(): number {
    this.runCounter += 1;
    return ((this.levelIndex * 2654435761) ^ (this.runCounter * 0x9e3779b9)) >>> 0;
  }

  private freshState(level: number, craft: AircraftKey = "fighter"): GameState {
    const state = createGameState({
      seed: this.seed(),
      playerName: "Pilot",
      craft,
      best: this.progress.bestScore,
    });
    state.level = clampLevel(level);
    return state;
  }

  private settle(): void {
    if (this.reported) return;
    const s = this.state;
    if (s.phase === "clear") {
      this.reported = true;
      if (!this.practice) {
        this.progress.unlocked = Math.max(this.progress.unlocked, clampLevel(this.levelIndex + 1));
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.clears += 1;
        this.progress.bestScore = Math.max(this.progress.bestScore, s.score);
        saveProgress(this.progress);
      }
      this.events.onHud?.();
      this.events.onResult?.({
        kind: "clear",
        level: this.levelIndex,
        name: missionName(this.levelIndex),
        score: s.score,
        best: this.progress.bestScore,
        bonus: s.bonus,
        kills: s.kills,
        campaignComplete: !this.practice && this.levelIndex === CAMPAIGN_LEVELS,
        endless: this.endless,
      });
      return;
    }
    if (s.phase === "over") {
      this.reported = true;
      if (!this.practice) {
        this.progress.bestScore = Math.max(this.progress.bestScore, s.score);
        saveProgress(this.progress);
      }
      this.events.onHud?.();
      this.events.onResult?.({
        kind: "over",
        level: this.levelIndex,
        name: missionName(this.levelIndex),
        score: s.score,
        best: this.progress.bestScore,
        bonus: 0,
        kills: s.kills,
        campaignComplete: false,
        endless: this.endless,
      });
    }
  }
}

/** Clamps a numeric input to the campaign range (used by the level picker). */
export function clampCampaignLevel(value: number): number {
  return Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(value) || 1)));
}
