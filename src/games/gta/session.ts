/**
 * GTA play session: campaign progress, fixed-step clock and the thin
 * bridge between the pure simulation in `logic.ts` and the Phaser scene.
 *
 * Progress lives under the v2 namespace. The legacy `miniGtaCampaignV1` /
 * `miniGtaSave` keys are intentionally ignored (progress reset).
 */
import {
  EMPTY_INPUT,
  doUse,
  exportRun,
  hintText,
  hudSnapshot,
  importRun,
  newGame,
  respawn,
  runCheatAction,
  startMission,
  stepGame,
  swapWeapon,
  toggleCheat,
  useMedkit,
  buyItem,
} from "./logic";
import type {
  BuyResult,
  CheatAction,
  CheatToggle,
  GtaEvent,
  GtaState,
  HudSnapshot,
  InputState,
  MissionDef,
  ShopId,
} from "./logic";
import { MAX_LEVEL, levelDataFor } from "./levels";
import { clamp, missionForLevel } from "./logic";

export const STORAGE_KEY = "gamespace.v2.gta";
export const SAVE_KEY = "gamespace.v2.gta.save";
const SCHEMA = 1;
const STEP = 1 / 60;

export interface MiniGtaProgress {
  schema: number;
  /** Next unlocked level (1-based). */
  unlocked: number;
  /** Fastest clear time in seconds per completed level. */
  best: Record<string, number>;
  helpSeen: boolean;
}

export function emptyProgress(): MiniGtaProgress {
  return { schema: SCHEMA, unlocked: 1, best: {}, helpSeen: false };
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function storage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function loadProgress(): MiniGtaProgress {
  const store = storage();
  if (!store) return emptyProgress();
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return emptyProgress();
    const record = parsed as Record<string, unknown>;
    if (record.schema !== SCHEMA) return emptyProgress();
    const best: Record<string, number> = {};
    if (typeof record.best === "object" && record.best !== null) {
      for (const [key, value] of Object.entries(record.best as Record<string, unknown>)) {
        const seconds = Number(value);
        if (Number.isFinite(seconds) && seconds > 0) best[key] = seconds;
      }
    }
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(record.unlocked) || 1),
      best,
      helpSeen: record.helpSeen === true,
    };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(progress: MiniGtaProgress): void {
  const store = storage();
  if (!store) return;
  try {
    store.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: SCHEMA,
        unlocked: clampLevel(progress.unlocked),
        best: progress.best,
        helpSeen: progress.helpSeen,
      }),
    );
  } catch {
    /* storage blocked: progress stays in memory */
  }
}

export class MiniGtaSession {
  readonly state: GtaState;
  hintOn = false;

  private progress: MiniGtaProgress;
  private accumulator = 0;
  private practice = false;

  constructor(seed?: number) {
    this.progress = loadProgress();
    this.state = this.createState(this.progress.unlocked, seed);
  }

  /* ------------------------------- getters ------------------------------- */

  get levelIndex(): number {
    return this.state.done + 1;
  }

  get bestSeconds(): number | null {
    return this.progress.best[String(this.levelIndex)] ?? null;
  }

  get helpSeen(): boolean {
    return this.progress.helpSeen;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  private makeSeed(level: number): number {
    return ((Date.now() >>> 0) ^ Math.imul(level, 2654435761)) >>> 0;
  }

  private createState(level: number, seed?: number): GtaState {
    const index = clampLevel(level);
    this.accumulator = 0;
    this.hintOn = false;
    return newGame(seed ?? this.makeSeed(index), index - 1);
  }

  /** Loads a level (bounded by the unlocked progress). */
  loadLevel(level: number): boolean {
    if (!Number.isFinite(level)) return false;
    const index = clampLevel(level);
    if (index > this.progress.unlocked) return false;
    this.practice = false;
    const fresh = this.createState(index);
    Object.assign(this.state, fresh);
    return true;
  }

  /** Loads any level for practice; clears never save progress or bests. */
  cheatJump(level: number): void {
    if (!Number.isFinite(level)) return;
    const fresh = this.createState(clampLevel(level));
    Object.assign(this.state, fresh);
    this.practice = true;
  }

  restart(): void {
    if (this.practice) {
      this.cheatJump(this.levelIndex);
      return;
    }
    this.loadLevel(this.levelIndex);
  }

  /** Pause menu: wipes saved progress, the quick save and starts at level 1. */
  newGame(): void {
    this.progress = emptyProgress();
    saveProgress(this.progress);
    const store = storage();
    try {
      store?.removeItem(SAVE_KEY);
    } catch {
      /* storage blocked: nothing to clear */
    }
    this.practice = false;
    Object.assign(this.state, this.createState(1));
  }

  nextLevel(): void {
    this.loadLevel(this.levelIndex + 1);
  }

  previousLevel(): void {
    this.loadLevel(this.levelIndex - 1);
  }

  /* -------------------------------- input -------------------------------- */

  /** Advances the simulation in fixed 1/60 s steps and returns this frame's events. */
  advance(dtReal: number, input: InputState = EMPTY_INPUT): GtaEvent[] {
    const dt = clamp(dtReal, 0, 0.1);
    if (dt > 0) {
      this.accumulator += dt;
      let steps = 0;
      while (this.accumulator >= STEP && steps < 8) {
        stepGame(this.state, STEP, input);
        this.accumulator -= STEP;
        steps += 1;
      }
      if (steps >= 8) this.accumulator = 0;
    }
    return this.drainEvents();
  }

  /** Pulls queued simulation events (and records campaign progress). */
  drainEvents(): GtaEvent[] {
    const events = this.state.events.splice(0);
    for (const event of events) this.record(event);
    return events;
  }

  private record(event: GtaEvent): void {
    if (event.type !== "mission-complete" || this.practice) return;
    this.progress.unlocked = Math.max(
      this.progress.unlocked,
      clampLevel(event.level + 1),
    );
    const key = String(event.level);
    const previous = this.progress.best[key];
    if (previous === undefined || event.seconds < previous) {
      this.progress.best[key] = event.seconds;
    }
    saveProgress(this.progress);
  }

  /* ------------------------------- missions ------------------------------ */

  /** The mission offered at the bar for the current campaign level. */
  offerMission(): MissionDef {
    return missionForLevel(levelDataFor(this.levelIndex));
  }

  acceptMission(mission: MissionDef): void {
    startMission(this.state, mission);
  }

  declineMission(): void {
    this.state.offerCd = 5;
  }

  /* ------------------------------- actions ------------------------------- */

  doUse(): ShopId | null {
    return doUse(this.state);
  }

  swapWeapon(): void {
    swapWeapon(this.state);
  }

  useMedkit(): void {
    useMedkit(this.state);
  }

  hint(): string {
    this.hintOn = true;
    this.state.hintUntil = this.state.time + 4;
    return hintText(this.state);
  }

  toggleCheat(key: CheatToggle): boolean {
    return toggleCheat(this.state, key);
  }

  runCheatAction(action: CheatAction): void {
    runCheatAction(this.state, action);
  }

  buy(shop: ShopId, id: string): BuyResult {
    return buyItem(this.state, shop, id);
  }

  respawn(): void {
    respawn(this.state);
  }

  /* -------------------------------- save --------------------------------- */

  save(): boolean {
    const store = storage();
    if (!store) return false;
    try {
      store.setItem(SAVE_KEY, exportRun(this.state));
      return true;
    } catch {
      return false;
    }
  }

  load(): boolean {
    const store = storage();
    if (!store) return false;
    try {
      const raw = store.getItem(SAVE_KEY);
      if (!raw) return false;
      return importRun(this.state, raw);
    } catch {
      return false;
    }
  }

  /* --------------------------------- hud --------------------------------- */

  hud(): HudSnapshot {
    return hudSnapshot(this.state, this.bestSeconds);
  }

  markHelpSeen(): void {
    if (this.progress.helpSeen) return;
    this.progress.helpSeen = true;
    saveProgress(this.progress);
  }
}
