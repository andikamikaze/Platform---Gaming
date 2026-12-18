/*
 * Stickman Ninja play session: campaign progress, match lifecycle, cheats,
 * hint and mute state. Rules/stealth live in logic.ts; the Phaser scene
 * renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy stickmanNinjaBest_v2
 * and stickmanNinjaCampaign_v1 keys are intentionally ignored (the migration
 * resets progress).
 */
import {
  ALARM_MAX,
  type CheatAction,
  type CheatKey,
  type CheatState,
  CHEAT_KEYS,
  CHEAT_LABELS,
  GADGET_MAX,
  type InputState,
  MAX_PREDEF,
  type MatchKind,
  type MatchState,
  type Racer,
  buildLevel,
  cheatsActive,
  clamp,
  createMatch,
  endMatch,
  freshCheats,
  rating,
  stepMatch,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v4.stickman-ninja";
const SCHEMA = 1;
export const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export interface NinjaProgress {
  schema: number;
  /** Current campaign level. */
  level: number;
  /** Highest level unlocked. */
  unlocked: number;
  /** Best rating score (solo wins only, no cheats). */
  bestScore: number;
  /** Highest level cleared. */
  bestLevel: number;
  wins: number;
  losses: number;
  mode: MatchKind;
  muted: boolean;
}

export interface NinjaResult {
  level: number;
  endless: boolean;
  won: boolean;
  score: number;
  rank: string;
  time: number;
  alarms: number;
  takedowns: number;
  coins: number;
  best: boolean;
  bestScore: number;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface NinjaSessionEvents {
  onEnd?: (result: NinjaResult) => void;
  onHud?: () => void;
}

export interface NinjaSessionDeps {
  random?: () => number;
}

function freshProgress(): NinjaProgress {
  return { schema: SCHEMA, level: 1, unlocked: 1, bestScore: 0, bestLevel: 0, wins: 0, losses: 0, mode: "solo", muted: false };
}

function loadProgress(): NinjaProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<NinjaProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(raw.level) || 1))),
      unlocked: Math.min(MAX_LEVEL, Math.max(1, Math.floor(Number(raw.unlocked) || 1))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      bestLevel: Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(raw.bestLevel) || 0))),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
      mode: raw.mode === "bot" ? "bot" : "solo",
      muted: raw.muted === true,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: NinjaProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

const STEP = 1 / 60;

export class NinjaSession {
  levelIndex: number;
  match: MatchState;
  hintOn = false;
  cheats: CheatState = freshCheats();

  private progress: NinjaProgress;
  private readonly events: NinjaSessionEvents;
  private readonly random: () => number;
  private accumulator = 0;
  private finished = false;
  private cheated = false;
  private practice = false;

  constructor(events: NinjaSessionEvents = {}, deps: NinjaSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    // Emits nothing: the scene's session field is not assigned yet.
    this.match = this.createMatch();
  }

  /* ------------------------------- getters ------------------------------- */

  get mode(): MatchKind {
    return this.progress.mode;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get wins(): number {
    return this.progress.wins;
  }

  get losses(): number {
    return this.progress.losses;
  }

  get muted(): boolean {
    return this.progress.muted;
  }

  get endless(): boolean {
    return this.levelIndex > MAX_PREDEF;
  }

  get finishedMatch(): boolean {
    return this.match.phase === "end";
  }

  get racer(): Racer | null {
    return this.match.racers[0];
  }

  get level(): ReturnType<typeof levelConfig> {
    return levelConfig(this.levelIndex);
  }

  /* ------------------------------ campaign ------------------------------- */

  private createMatch(): MatchState {
    const def = levelConfig(this.levelIndex);
    const first = this.random() < 0.5 ? 0 : 1;
    const seed = (this.random() * 0xffffffff) >>> 0;
    return createMatch({
      layout: buildLevel(def.seed, def),
      levelNum: this.levelIndex,
      kind: this.progress.mode,
      seed,
      first,
      cheats: this.cheats,
    });
  }

  /** Loads a level and starts a fresh match. Emits HUD only after construction. */
  load(index: number, practice = false): void {
    this.levelIndex = clamp(Math.floor(index), 1, MAX_LEVEL);
    if (!practice) {
      this.progress.level = this.levelIndex;
      saveProgress(this.progress);
    }
    this.match = this.createMatch();
    this.accumulator = 0;
    this.finished = false;
    this.cheated = practice;
    this.practice = practice;
    this.events.onHud?.();
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  previous(): void {
    this.load(this.levelIndex - 1);
  }

  goTo(index: number): boolean {
    if (!Number.isFinite(index) || index < 1 || index > MAX_LEVEL) return false;
    this.load(Math.floor(index));
    return true;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatGoTo(index: number): boolean {
    if (!Number.isFinite(index) || index < 1 || index > MAX_LEVEL) return false;
    this.load(Math.floor(index), true);
    return true;
  }

  toggleMode(): MatchKind {
    this.progress.mode = this.progress.mode === "solo" ? "bot" : "solo";
    saveProgress(this.progress);
    this.load(this.levelIndex);
    return this.progress.mode;
  }

  /* ------------------------------- cheats -------------------------------- */

  cheatActive(): boolean {
    return cheatsActive(this.cheats);
  }

  cheatState(): CheatState {
    return { ...this.cheats };
  }

  applyCheat(key: CheatKey | CheatAction): string | null {
    if (CHEAT_KEYS.includes(key as CheatKey)) {
      const toggle = key as CheatKey;
      this.cheats[toggle] = !this.cheats[toggle];
      this.match.cheats[toggle] = this.cheats[toggle];
      if (this.cheats[toggle]) this.cheated = true;
      return `${CHEAT_LABELS[toggle]} ${this.cheats[toggle] ? "ON" : "OFF"}`;
    }
    const racer = this.racer;
    if (!racer) return null;
    if (key === "tp-scroll") {
      racer.x = this.match.layout.scroll.x - 20;
      racer.y = this.match.layout.scroll.y;
      racer.vy = 0;
      this.cheated = true;
      return "Teleport ke gulungan";
    }
    if (key === "tp-gate") {
      racer.x = this.match.layout.gate.x - 40;
      racer.y = this.match.layout.scroll.y;
      racer.vy = 0;
      this.cheated = true;
      return "Teleport ke gerbang";
    }
    if (key === "win") {
      if (this.match.phase !== "run") return "Mulai run dulu.";
      racer.scroll = true;
      this.match.scrollTaken = racer.seat;
      racer.finished = true;
      this.cheated = true;
      endMatch(this.match, racer.seat);
      return "Level diselesaikan (cheat)";
    }
    return null;
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.events.onHud?.();
    return this.hintOn;
  }

  toggleMute(): boolean {
    this.progress.muted = !this.progress.muted;
    saveProgress(this.progress);
    return this.progress.muted;
  }

  /* ------------------------------ lifecycle ------------------------------ */

  /** Advances the match by a real-time delta with the player's current input. */
  advance(dt: number, input: InputState): void {
    if (this.match.phase === "end") {
      if (!this.finished) this.finish();
      return;
    }
    this.accumulator += clamp(dt, 0, 0.1);
    let steps = 0;
    while (this.accumulator >= STEP && steps < 8) {
      this.accumulator -= STEP;
      steps += 1;
      const ended = stepMatch(this.match, STEP, input);
      if (ended) {
        this.finish();
        return;
      }
    }
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    const match = this.match;
    const racer = match.racers[0];
    const won = match.winner === 0;
    const rate = racer ? rating(match, racer) : { score: 0, rank: "C" as const };
    const previousBest = this.progress.bestScore;

    if (won && !this.cheated) {
      this.progress.wins += 1;
      this.progress.bestScore = Math.max(this.progress.bestScore, rate.score);
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.unlocked = Math.min(MAX_LEVEL, Math.max(this.progress.unlocked, this.levelIndex + 1));
      this.progress.level = Math.min(MAX_LEVEL, Math.max(this.progress.level, this.levelIndex + 1));
    } else if (!won && !this.practice) {
      this.progress.losses += 1;
    }
    if (!this.practice) saveProgress(this.progress);

    const result: NinjaResult = {
      level: this.levelIndex,
      endless: this.endless,
      won,
      score: rate.score,
      rank: rate.rank,
      time: match.t,
      alarms: racer?.alarms ?? 0,
      takedowns: racer?.kos ?? 0,
      coins: racer?.coins ?? 0,
      best: won && !this.cheated && rate.score > previousBest,
      bestScore: this.progress.bestScore,
      cheated: this.cheated,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
    };
    this.events.onHud?.();
    this.events.onEnd?.(result);
  }
}

/* --------------------------------- helpers -------------------------------- */

export function hintLine(match: MatchState, mode: MatchKind): string {
  if (match.phase === "count") return "Bersiap... ambil gulungan lalu capai gerbang torii.";
  if (match.phase === "end") {
    if (match.winner === 0) return "Misi selesai! Lanjut ke level berikutnya.";
    if (match.winner === -1) return "Alarm habis. Coba lagi dengan lebih hati-hati.";
    return "Lawan menang. Coba rute lain atau pakai smoke bomb.";
  }
  const racer = match.racers[0];
  if (!racer) return "";
  if (racer.stun > 0) return "Tertangkap / terjatuh - menunggu checkpoint.";
  if (racer.scroll) return "Gulungan dibawa! Capai gerbang torii di ujung kanan.";
  if (racer.meter > 60) return "Deteksi tinggi! Crouch di semak atau pakai smoke bomb (1).";
  if (racer.alarms > 0) return `Alarm ${racer.alarms}/${ALARM_MAX}. Hindari kerucut pandang lampu.`;
  if (mode === "bot") return "Balapan: ambil gulungan dulu, lawan bisa merebutnya.";
  return "Jalan ke kanan, ambil gulungan. E di belakang penjaga untuk takedown.";
}

export function gadgetText(racer: Racer | null, unlimited: boolean): string {
  const count = (value: number): string => (unlimited ? "\u221e" : String(value));
  if (!racer) return `${GADGET_MAX.smoke}\u00b7${GADGET_MAX.stone}\u00b7${GADGET_MAX.arrow}`;
  return `${count(racer.gad.smoke)}\u00b7${count(racer.gad.stone)}\u00b7${count(racer.gad.arrow)}`;
}

export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
