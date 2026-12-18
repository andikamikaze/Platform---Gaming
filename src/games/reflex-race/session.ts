/*
 * Reflex Race play session: round lifecycle, bot opponent, score, lockout,
 * sudden death, cheats and campaign progress. Rules live in logic.ts; the
 * Phaser scene only renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace on purpose: the legacy
 * reflexRaceCampaignV1 / reflexRaceSettingsV1 keys are ignored, so old
 * progress starts fresh.
 */
import {
  type CardSpec,
  type ObjectSpec,
  type ReflexLevelData,
  botDelay,
  clamp,
  generateRound,
  mulberry32,
  roundSeed,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.reflex-race";
const SCHEMA = 1;
const UNLOCKED_CAP = 99999;

export type Phase = "playing" | "over";
export type SfxName = "good" | "bad" | "bot" | "win" | "lose" | "tick";
export type TapOutcome = "good" | "bad" | "locked" | "ignored";
export type CheatKey = "slowBot" | "reveal" | "freezeBot";

export const CHEAT_KEYS: readonly CheatKey[] = ["slowBot", "reveal", "freezeBot"];

export const CHEAT_LABELS: Record<CheatKey, string> = {
  slowBot: "Slow bot",
  reveal: "Reveal answer",
  freezeBot: "Freeze bot",
};

/** Bot reaction multiplier while the slow-bot cheat is on. */
export const SLOW_BOT_FACTOR = 1.6;

export interface ReflexProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  wins: number;
  sound: boolean;
  vibration: boolean;
  seenHelp: boolean;
}

export interface RoundResult {
  /** 0 player, 1 bot, -1 timeout. */
  seat: number;
  reason: "tap" | "timeout";
}

export interface MatchResult {
  level: number;
  name: string;
  won: boolean;
  draw: boolean;
  scores: [number, number];
  target: number;
  /** True when the win set a new best campaign level. */
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
  endless: boolean;
  unlocked: number;
}

export interface ReflexEvents {
  onHud?: () => void;
  onMatchEnd?: (result: MatchResult) => void;
  onSfx?: (name: SfxName) => void;
  /** Visual feedback for a tap: seat 0 = player, 1 = bot. */
  onFeedback?: (seat: 0 | 1, index: number, correct: boolean) => void;
}

function freshProgress(): ReflexProgress {
  return {
    schema: SCHEMA,
    unlocked: 1,
    bestLevel: 1,
    wins: 0,
    sound: true,
    vibration: true,
    seenHelp: false,
  };
}

function loadProgress(): ReflexProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<ReflexProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clamp(Math.floor(Number(raw.unlocked) || 1), 1, UNLOCKED_CAP),
      bestLevel: clamp(Math.floor(Number(raw.bestLevel) || 1), 1, UNLOCKED_CAP),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      sound: raw.sound !== false,
      vibration: raw.vibration !== false,
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: ReflexProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** "12" inside the campaign, "101+" after it (legacy levelLabel). */
export function levelLabel(index: number): string {
  return String(index) + (index > CAMPAIGN_LEVELS ? "+" : "");
}

export class ReflexRaceSession {
  levelIndex = 1;
  level: ReflexLevelData = levelConfig(1);
  target = 1;
  maxRounds = 8;
  scores: [number, number] = [0, 0];
  roundNo = 0;
  roundActive = false;
  suddenDeath = false;
  phase: Phase = "playing";
  winner: number | null = null;
  card: CardSpec | null = null;
  objects: ObjectSpec[] = [];
  answerIndex = -1;
  isMatch = true;
  roundLeft = 0;
  elapsed = 0;
  gapLeft = 0;
  lockout: [number, number] = [0, 0];
  botNext = 0;
  botAttempts = 0;
  lastResult: RoundResult | null = null;
  paused = false;
  cheats: Record<CheatKey, boolean> = { slowBot: false, reveal: false, freezeBot: false };
  cheated = false;

  private progress: ReflexProgress;
  private botRng: () => number = mulberry32(1);
  private readonly events: ReflexEvents;

  constructor(events: ReflexEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // load() emits nothing: the scene's session field is not assigned yet.
    this.load(this.progress.unlocked, false);
  }

  /* -------------------------------- getters -------------------------------- */

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get wins(): number {
    return this.progress.wins;
  }

  get soundOn(): boolean {
    return this.progress.sound;
  }

  get vibrationOn(): boolean {
    return this.progress.vibration;
  }

  get seenHelp(): boolean {
    return this.progress.seenHelp;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get timerRatio(): number {
    const limit = this.level.timeLimitSec * 1000;
    return limit > 0 ? clamp(this.roundLeft / limit, 0, 1) : 0;
  }

  canNavigate(index: number): boolean {
    return Number.isInteger(index) && index >= 1 && index <= this.progress.unlocked;
  }

  /* ------------------------------- lifecycle ------------------------------- */

  /** Loads a level and starts a fresh match. Emits nothing unless asked. */
  load(index: number, emit = true): void {
    this.levelIndex = clamp(Math.floor(Number(index) || 1), 1, UNLOCKED_CAP);
    this.level = levelConfig(this.levelIndex);
    this.target = this.level.targetPoints;
    this.maxRounds = Math.max(8, this.level.targetPoints * 4);
    this.scores = [0, 0];
    this.roundNo = 0;
    this.suddenDeath = false;
    this.phase = "playing";
    this.winner = null;
    this.paused = false;
    this.cheated = CHEAT_KEYS.some((key) => this.cheats[key]);
    this.startRound(false);
    if (emit) this.events.onHud?.();
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    for (const key of CHEAT_KEYS) this.cheats[key] = false;
    this.load(1);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    return true;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress.seenHelp = true;
    saveProgress(this.progress);
  }

  toggleSound(): boolean {
    this.progress.sound = !this.progress.sound;
    saveProgress(this.progress);
    return this.progress.sound;
  }

  toggleVibration(): boolean {
    this.progress.vibration = !this.progress.vibration;
    saveProgress(this.progress);
    return this.progress.vibration;
  }

  /* -------------------------------- campaign ------------------------------- */

  private recordWin(level: number): boolean {
    if (this.cheated) return false;
    const previousBest = this.progress.bestLevel;
    this.progress.unlocked = Math.min(UNLOCKED_CAP, Math.max(this.progress.unlocked, level + 1));
    this.progress.bestLevel = Math.max(this.progress.bestLevel, level);
    this.progress.wins += 1;
    saveProgress(this.progress);
    return level > previousBest;
  }

  /* ---------------------------------- rounds ------------------------------- */

  private startRound(emit = true): void {
    const def = this.level;
    this.roundNo += 1;
    const seed = roundSeed(def.id, this.roundNo);
    const round = generateRound(def, seed);
    this.card = round.card;
    this.objects = round.objects;
    this.answerIndex = round.answerIndex;
    this.isMatch = round.isMatch;
    this.roundLeft = def.timeLimitSec * 1000;
    this.elapsed = 0;
    this.lockout = [0, 0];
    this.botAttempts = 0;
    this.botRng = mulberry32((seed ^ 0xa5a5a5a5) >>> 0);
    this.botNext = botDelay(def, this.botRng) * (this.cheats.slowBot ? SLOW_BOT_FACTOR : 1);
    this.roundActive = true;
    this.lastResult = null;
    if (emit) this.events.onHud?.();
  }

  /** Advances the match clock by real elapsed milliseconds. */
  advance(dtMs: number): void {
    const dt = clamp(dtMs, 0, 250);
    if (dt <= 0 || this.paused || this.phase !== "playing") return;
    this.elapsed += dt;
    this.roundLeft = Math.max(0, this.roundLeft - dt);
    this.lockout[0] = Math.max(0, this.lockout[0] - dt);
    this.lockout[1] = Math.max(0, this.lockout[1] - dt);
    if (this.roundActive) {
      if (this.lockout[1] <= 0 && this.elapsed >= this.botNext) this.botAct();
      if (this.roundActive && this.roundLeft <= 0) this.endRound(-1, "timeout");
    } else if (this.phase === "playing") {
      this.gapLeft -= dt;
      if (this.gapLeft <= 0) this.startRound();
    }
  }

  tap(index: number): TapOutcome {
    if (this.paused || this.phase !== "playing" || !this.roundActive) return "ignored";
    if (this.lockout[0] > 0) return "locked";
    if (index === this.answerIndex) {
      this.events.onFeedback?.(0, index, true);
      this.scorePoint(0);
      return "good";
    }
    this.events.onFeedback?.(0, index, false);
    this.penalize(0);
    this.events.onHud?.();
    return "bad";
  }

  private penalize(seat: 0 | 1): void {
    if (seat === 0) {
      this.scores[0] = Math.max(0, this.scores[0] - this.level.mods.penalty);
      this.lockout[0] = this.level.mods.lockoutMs;
      this.events.onSfx?.("bad");
    } else {
      this.scores[1] = Math.max(0, this.scores[1] - this.level.mods.penalty);
      this.lockout[1] = this.level.mods.lockoutMs;
    }
  }

  private scorePoint(seat: 0 | 1): void {
    if (seat === 0) {
      this.scores[0] += 1;
      this.events.onSfx?.("good");
    } else {
      this.scores[1] += 1;
      this.events.onSfx?.("bot");
    }
    this.endRound(seat, "tap");
  }

  private botAct(): void {
    const def = this.level;
    if (this.cheats.freezeBot) return;
    if (this.botAttempts >= 3) return;
    this.botAttempts += 1;
    const miss = this.botRng() < def.bot.missRate;
    if (miss) {
      const wrong: number[] = [];
      for (let index = 0; index < this.objects.length; index += 1) {
        if (index !== this.answerIndex) wrong.push(index);
      }
      const index = wrong[(this.botRng() * wrong.length) | 0] ?? 0;
      this.events.onFeedback?.(1, index, false);
      this.penalize(1);
      this.botNext =
        this.elapsed +
        def.mods.lockoutMs +
        botDelay(def, this.botRng) * (this.cheats.slowBot ? SLOW_BOT_FACTOR : 1);
      this.events.onHud?.();
    } else {
      this.events.onFeedback?.(1, this.answerIndex, true);
      this.scorePoint(1);
    }
  }

  private endRound(seat: number, reason: "tap" | "timeout"): void {
    if (!this.roundActive) return;
    this.roundActive = false;
    this.lastResult = { seat, reason };
    this.gapLeft = seat >= 0 ? 850 : 650;
    this.events.onHud?.();
    this.checkMatchEnd(seat);
  }

  private checkMatchEnd(seat: number): void {
    if (this.phase !== "playing") return;
    if (this.suddenDeath) {
      if (seat >= 0) this.endMatch(seat);
      return;
    }
    if (seat >= 0 && (this.scores[seat as 0 | 1] ?? 0) >= this.target) {
      this.endMatch(seat);
      return;
    }
    if (this.roundNo >= this.maxRounds) {
      if (this.scores[0] === this.scores[1]) {
        this.suddenDeath = true;
      } else {
        this.endMatch(this.scores[0] > this.scores[1] ? 0 : 1);
        return;
      }
    }
    if (this.roundNo >= this.maxRounds + 12) this.endMatch(-1);
  }

  private endMatch(winner: number): void {
    this.phase = "over";
    this.winner = winner;
    this.roundActive = false;
    let best = false;
    if (winner === 0) {
      best = this.recordWin(this.levelIndex);
      this.events.onSfx?.("win");
    } else if (winner === 1) {
      this.events.onSfx?.("lose");
    }
    this.events.onHud?.();
    this.events.onMatchEnd?.(this.resultInfo(best));
  }

  private resultInfo(best: boolean): MatchResult {
    const winner = this.winner ?? -1;
    return {
      level: this.levelIndex,
      name: this.level.name,
      won: winner === 0,
      draw: winner === -1,
      scores: [this.scores[0], this.scores[1]],
      target: this.target,
      best,
      cheated: this.cheated,
      campaignComplete: winner === 0 && !this.cheated && this.levelIndex >= CAMPAIGN_LEVELS,
      endless: this.endless,
      unlocked: this.progress.unlocked,
    };
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) this.cheated = true;
    if (key === "slowBot" && this.roundActive) {
      const remaining = Math.max(120, this.botNext - this.elapsed);
      this.botNext = this.elapsed + (this.cheats.slowBot ? remaining * SLOW_BOT_FACTOR : remaining / SLOW_BOT_FACTOR);
    }
    this.events.onHud?.();
    return this.cheats[key];
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.cheats[key];
  }

  /* -------------------------------- display -------------------------------- */

  statusText(): string {
    if (this.phase === "over") {
      if (this.winner === 0) return "You win!";
      if (this.winner === 1) return "Bot wins";
      return "Draw";
    }
    if (this.paused) return "Paused";
    if (!this.roundActive) {
      const result = this.lastResult;
      if (result) {
        if (result.seat === 0) return "Point for you!";
        if (result.seat === 1) return "Point for bot";
        return "Too slow - no point";
      }
      return "Get ready";
    }
    if (this.lockout[0] > 0) return `Locked ${(this.lockout[0] / 1000).toFixed(1)}s`;
    if (this.suddenDeath) return "Sudden death!";
    return this.isMatch ? "Find the match" : "Find the odd one out";
  }
}
