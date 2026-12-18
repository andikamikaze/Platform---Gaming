/*
 * Stickman Hack Slash play session: campaign progress, round lifecycle,
 * cheats and hint state. Rules/combat live in logic.ts; the Phaser scene
 * renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy
 * stickmanHackSlashCampaignV1 key is intentionally ignored (the migration
 * resets progress).
 */
import {
  type CheatKey,
  type CheatState,
  type HackInput,
  type HackSim,
  type RandomFn,
  type SimEvent,
  IDLE_INPUT,
  beginRound,
  cheatHeal,
  cheatKillAll,
  cheatSkip,
  createSim,
  stepSim,
  syncAbilities,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import { charmMods, loadCharms } from "./charms";
import { crestMods, resolveCrest } from "./crests";

const STORAGE_KEY = "gamespace.v2.stickman-hack-slash";
const SCHEMA = 1;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export interface HackProgress {
  schema: number;
  /** Current campaign level (resumes at the next unplayed level after a win). */
  unlocked: number;
  /** Best score per level id. */
  best: Record<string, number>;
  bestScore: number;
}

export interface HackResult {
  level: number;
  name: string;
  won: boolean;
  score: number;
  kills: number;
  hp: number;
  lives: number;
  boss: string;
  bestScore: number;
  newBest: boolean;
  campaignComplete: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface HackSessionEvents {
  onHud?: () => void;
  onEnd?: (result: HackResult) => void;
  onEvent?: (event: SimEvent) => void;
}

export interface HackSessionDeps {
  random?: RandomFn;
}

function freshProgress(): HackProgress {
  return { schema: SCHEMA, unlocked: 1, best: {}, bestScore: 0 };
}

function loadProgress(): HackProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<HackProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, number> = {};
    if (raw.best && typeof raw.best === "object") {
      for (const [key, value] of Object.entries(raw.best)) {
        const numeric = Number(value);
        if (Number.isFinite(numeric) && numeric > 0) best[key] = Math.floor(numeric);
      }
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      best,
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: HackProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class HackSession {
  levelIndex: number;
  level: ReturnType<typeof levelConfig>;
  sim: HackSim;
  hintOn = false;

  private progress: HackProgress;
  private readonly events: HackSessionEvents;
  private readonly random: RandomFn;
  private input: HackInput = { ...IDLE_INPUT };
  private lastEv = 0;
  private tallied = false;
  private cheatUsed = false;
  private practice = false;

  // Loaded silently: the scene's session field is not assigned during the
  // constructor, so emitting HUD/dialog events here would crash the play page.
  constructor(events: HackSessionEvents = {}, deps: HackSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    this.sim = createSim(this.level, {
      seed: (this.random() * 1e9) | 0,
      charms: charmMods(loadCharms()),
      crest: crestMods(resolveCrest(this.levelIndex)),
    });
  }

  /* ------------------------------- getters ------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestForLevel(): number {
    return this.progress.best[String(this.levelIndex)] ?? 0;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get cheats(): CheatState {
    return this.sim.cheats;
  }

  get phase(): HackSim["phase"] {
    return this.sim.phase;
  }

  /* ------------------------------ campaign ------------------------------- */

  /**
   * Loads a level and starts a fresh round. Emits nothing; callers refresh
   * the HUD after the session field is safely assigned.
   */
  load(index: number, start = true): void {
    const cheats = { ...this.sim.cheats };
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index) || 1));
    this.level = levelConfig(this.levelIndex);
    this.sim = createSim(this.level, {
      seed: (this.random() * 1e9) | 0,
      cheats,
      charms: charmMods(loadCharms()),
      crest: crestMods(resolveCrest(this.levelIndex)),
    });
    this.input = { ...IDLE_INPUT };
    this.lastEv = 0;
    this.tallied = false;
    this.cheatUsed = Object.values(cheats).some(Boolean);
    this.practice = false;
    if (start) beginRound(this.sim);
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  previous(): void {
    this.load(this.levelIndex - 1);
    this.events.onHud?.();
  }

  goTo(index: number): boolean {
    if (index < 1 || index > MAX_LEVEL) return false;
    this.load(index);
    this.events.onHud?.();
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatGoTo(index: number): boolean {
    if (!this.goTo(index)) return false;
    this.practice = true;
    this.cheatUsed = true;
    return true;
  }

  /* -------------------------------- input -------------------------------- */

  start(): void {
    beginRound(this.sim);
    this.events.onHud?.();
  }

  setInput(input: HackInput): void {
    this.input = input;
    this.sim.input = input;
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    const on = !this.sim.cheats[key];
    this.sim.cheats[key] = on;
    syncAbilities(this.sim);
    if (on) this.cheatUsed = true;
    this.events.onHud?.();
    return on;
  }

  cheatAction(action: "heal" | "kill" | "skip"): boolean {
    this.cheatUsed = true;
    if (action === "heal") {
      cheatHeal(this.sim);
      this.events.onHud?.();
      return true;
    }
    if (action === "kill") {
      cheatKillAll(this.sim);
      this.events.onHud?.();
      return true;
    }
    const ok = cheatSkip(this.sim);
    this.drainEvents();
    if (this.sim.phase === "end") this.finish();
    return ok;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  /** Advances the round by a real-time delta and drains gameplay events. */
  advance(dt: number): void {
    const step = Math.min(0.033, Math.max(0, dt));
    if (this.sim.phase === "count" || this.sim.phase === "play") {
      this.sim.input = this.input;
      stepSim(this.sim, step);
    }
    this.drainEvents();
    if (this.sim.phase === "end") this.finish();
  }

  private drainEvents(): void {
    for (const event of this.sim.ev) {
      if (event.i <= this.lastEv) continue;
      this.lastEv = event.i;
      this.events.onEvent?.(event);
    }
  }

  private finish(): void {
    if (this.tallied) return;
    this.tallied = true;
    const me = this.sim.players[0];
    const won = this.sim.winner === 0;
    const previousBest = this.progress.bestScore;
    if (won && !this.practice) {
      const key = String(this.levelIndex);
      this.progress.best[key] = Math.max(this.progress.best[key] ?? 0, this.sim.score);
      this.progress.bestScore = Math.max(this.progress.bestScore, this.sim.score);
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(MAX_LEVEL, this.levelIndex + 1),
      );
      saveProgress(this.progress);
    }
    const result: HackResult = {
      level: this.levelIndex,
      name: this.level.name,
      won,
      score: this.sim.score,
      kills: me?.kills ?? 0,
      hp: Math.max(0, Math.ceil(me?.hp ?? 0)),
      lives: Math.max(0, this.sim.lives),
      boss: this.sim.boss.name,
      bestScore: this.progress.bestScore,
      newBest: won && this.sim.score > previousBest,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
      cheated: this.cheatUsed,
    };
    this.events.onHud?.();
    this.events.onEnd?.(result);
  }
}
