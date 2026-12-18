/*
 * Stickman War play session: campaign progress, battle lifecycle, cheats and
 * hint state. Rules/combat live in logic.ts; the Phaser scene renders this
 * state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy stickmanWarCampaignV1
 * key is intentionally ignored (the migration resets progress).
 */
import {
  type Army,
  type CheatKey,
  type SimState,
  type StickmanLevel,
  type UnitKey,
  UNITS,
  applyCheat,
  buyUnit,
  clampLevel,
  createSim,
  idleStep,
  setSpeed,
  spawnConfetti,
  startPlay,
  stepSim,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { StickmanOnline, StickmanOnlineState } from "./online";

const STORAGE_KEY = "gamespace.v2.stickman-war";
const SCHEMA = 1;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export interface StickmanProgress {
  schema: number;
  /** Current campaign level (resumes at the next unplayed level after a win). */
  level: number;
  /** Highest level cleared. */
  bestLevel: number;
  wins: number;
  losses: number;
}

export interface StickmanResult {
  level: number;
  name: string;
  won: boolean;
  kills: number;
  earned: number;
  time: number;
  best: boolean;
  campaignComplete: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface StickmanSessionEvents {
  onEnd?: (result: StickmanResult) => void;
  onHud?: () => void;
}

export interface StickmanSessionDeps {
  random?: () => number;
}

function freshProgress(): StickmanProgress {
  return { schema: SCHEMA, level: 1, bestLevel: 0, wins: 0, losses: 0 };
}

function loadProgress(): StickmanProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<StickmanProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: Math.min(MAX_LEVEL, clampLevel(Number(raw.level) || 1)),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: StickmanProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class StickmanSession {
  levelIndex: number;
  level: StickmanLevel;
  sim: SimState;
  hintOn = false;
  /** Set when the player panned the camera away from auto-follow. */
  follow = true;
  speed = 1;
  online: StickmanOnline | null = null;

  private progress: StickmanProgress;
  private readonly events: StickmanSessionEvents;
  private readonly random: () => number;
  private tallied = false;

  constructor(events: StickmanSessionEvents = {}, deps: StickmanSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    this.level = levelConfig(this.levelIndex);
    // start() emits nothing: the scene's session field is not assigned yet.
    this.sim = this.createSim();
  }

  /* ------------------------------- getters ------------------------------- */

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get wins(): number {
    return this.progress.wins;
  }

  get losses(): number {
    return this.progress.losses;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get canNavigate(): boolean {
    return this.levelIndex < MAX_LEVEL;
  }

  get playerArmy(): Army {
    return this.online ? this.online.seat : this.sim.sides[0];
  }

  get opponentArmy(): Army {
    return (1 - this.playerArmy) as Army;
  }

  get phase(): SimState["phase"] {
    return this.sim.phase;
  }

  /* ------------------------------ campaign ------------------------------- */

  private createSim(): SimState {
    const seed = (this.random() * 1e9) | 0;
    const sides: [Army, Army] = this.random() < 0.5 ? [0, 1] : [1, 0];
    const initiative: Army = this.random() < 0.5 ? 0 : 1;
    return createSim({ level: this.level, seed, sides, initiative });
  }

  /** Loads a level and starts a fresh battle. Emits nothing. */
  load(index: number): void {
    this.levelIndex = Math.min(MAX_LEVEL, clampLevel(index));
    this.level = levelConfig(this.levelIndex);
    this.sim = this.createSim();
    this.speed = 1;
    this.tallied = false;
  }

  restart(): void {
    if (this.online) return;
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  next(): void {
    if (this.online) return;
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  previous(): void {
    if (this.online) return;
    this.load(this.levelIndex - 1);
    this.events.onHud?.();
  }

  goTo(index: number): boolean {
    if (this.online) return false;
    if (index < 1 || index > MAX_LEVEL) return false;
    this.load(index);
    this.events.onHud?.();
    return true;
  }

  /** Pause menu: wipe progress and start the campaign over. No-op online. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  /* ------------------------------- online -------------------------------- */

  setOnline(online: StickmanOnline): void {
    this.online = online;
    this.events.onHud?.();
  }

  /** Adopts the authoritative realtime snapshot for rendering and HUD. */
  applyOnlineState(state: StickmanOnlineState): void {
    this.sim = { ...state.sim, rnd: () => 0 };
    this.events.onHud?.();
  }

  /* -------------------------------- input -------------------------------- */

  start(): void {
    if (this.online) {
      this.online.startMatch();
      return;
    }
    startPlay(this.sim);
    this.events.onHud?.();
  }

  buy(key: UnitKey): boolean {
    if (this.online) {
      this.online.buy(key);
      return true;
    }
    const ok = buyUnit(this.sim, key);
    if (ok) this.events.onHud?.();
    return ok;
  }

  toggleSpeed(): number {
    if (this.online) return this.speed;
    this.speed = setSpeed(this.sim, this.speed === 1 ? 2 : 1);
    this.events.onHud?.();
    return this.speed;
  }

  toggleFollow(): boolean {
    this.follow = !this.follow;
    return this.follow;
  }

  toggleHint(): boolean {
    if (this.online) return false;
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  /* -------------------------------- cheats ------------------------------- */

  applyCheat(key: CheatKey): string | null {
    if (this.online) return null;
    const message = applyCheat(this.sim, key);
    this.events.onHud?.();
    return message;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  /** Advances the battle by a real-time delta. */
  advance(dt: number): void {
    if (this.online) {
      this.online.update();
      return;
    }
    if (this.tallied) return;
    const step = Math.min(0.05, Math.max(0, dt));
    if (this.sim.phase === "play") {
      const rounds = this.sim.speed === 2 ? 2 : 1;
      for (let i = 0; i < rounds && this.sim.phase === "play"; i += 1) stepSim(this.sim, step);
    } else {
      idleStep(this.sim, step);
      for (const u of this.sim.units) u.swing = Math.max(0, u.swing - step * 3);
    }
    if (this.sim.phase === "ended") this.finish();
  }

  private finish(): void {
    if (this.tallied) return;
    this.tallied = true;
    const sim = this.sim;
    const my = sim.sides[0];
    const won = sim.winner === my;
    const previousBest = this.progress.bestLevel;

    if (won && !sim.cheated) {
      this.progress.wins += 1;
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.level = Math.min(MAX_LEVEL, Math.max(this.progress.level, this.levelIndex + 1));
    } else if (!won) {
      this.progress.losses += 1;
    }
    saveProgress(this.progress);

    if (won) spawnConfetti(sim, (1 - my) as Army);

    const result: StickmanResult = {
      level: this.levelIndex,
      name: this.level.name,
      won,
      kills: sim.kills[my],
      earned: sim.earned[my],
      time: sim.time,
      best: won && !sim.cheated && this.levelIndex > previousBest,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
      cheated: sim.cheated,
    };
    this.events.onHud?.();
    this.events.onEnd?.(result);
  }
}

/* --------------------------------- hint --------------------------------- */

export function hintLine(sim: SimState, level: StickmanLevel): string {
  const my = sim.sides[0];
  if (sim.phase === "ready") return `Level ${level.id}: ${level.name} - tekan Enter / ketuk medan untuk mulai, 1-4 rekrut pasukan.`;
  if (sim.phase === "ended") return sim.winner === my ? "Markas lawan rata! Lanjut ke level berikutnya." : "Markasmu hancur. Coba komposisi lain dan ulangi.";
  const mine = sim.units.filter((u) => u.army === my && u.hp > 0);
  const has = (key: UnitKey): boolean => mine.some((u) => u.key === key);
  const gold = sim.gold[my];
  const base = sim.bases[my];
  if (base.hp / base.max < 0.4) return "Markasmu lemah - habiskan emas sekarang dan hentikan gelombang musuh!";
  if (gold < UNITS.sword.cost) return `Emas ${Math.floor(gold)} - tunggu income; membunuh musuh memberi bonus emas.`;
  if (!has("shield")) return "Beli Shieldman (3) untuk menahan musuh di garis depan.";
  if (!has("archer")) return "Beli Archer (2) - menembak dari jarak jauh di belakang shield.";
  if (!has("medic") && gold >= UNITS.medic.cost) return "Medic (4) menyembuhkan pasukan terdekat.";
  if (sim.units.filter((u) => u.army !== my && u.hp > 0).length > mine.length) return "Musuh lebih banyak - tambah pasukan atau bertahan di dekat markas.";
  return "Komposisi seimbang: Shield di depan, Archer di belakang, Medic menyembuhkan.";
}
