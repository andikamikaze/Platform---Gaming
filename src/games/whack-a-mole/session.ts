/*
 * Whack A Mole play session: campaign progress, run score, wave lifecycle and
 * cheats. Rules live in logic.ts; this file is the state around them.
 *
 * Progress uses the gamespace.v2 namespace; the legacy whackAMoleBest /
 * whackAMoleCampaignV1 keys are intentionally ignored (progress reset).
 */
import {
  DECOY_POINTS,
  HIT_POINTS,
  LONG_UPTIME,
  SLOW_MOTION,
  type WaveEvent,
  type WaveState,
  type WhackOutcome,
  buildAutoPlan,
  createWaveState,
  findHint,
  generateWave,
  goalPoints,
  tickWave,
  waveDuration,
  whackEvent,
} from "./logic";
import { CAMPAIGN_LEVELS, clampLevelIndex, levelConfig, type WhackAMoleLevel } from "./levels";
import type { WhackAMoleOnline, WhackOnlineState } from "./online";

const STORAGE_KEY = "gamespace.v2.whack-a-mole";
const SCHEMA = 1;

export interface WhackAMoleProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
  seenHelp: boolean;
}

export interface RunTotals {
  hits: number;
  decoys: number;
  misses: number;
}

export interface LevelResult {
  level: number;
  name: string;
  won: boolean;
  /** True when the run ended (failed wave or cheat victory). */
  final: boolean;
  gain: number;
  need: number;
  reason: string;
  score: number;
  bestScore: number;
  newBest: boolean;
  cheated: boolean;
  campaignComplete: boolean;
  totals: RunTotals;
}

export interface WhackAMoleEvents {
  onHud?: () => void;
  onResult?: (result: LevelResult) => void;
}

export type CheatKey = "slowmo" | "longup" | "auto" | "shield" | "reveal";
export const CHEAT_KEYS: readonly CheatKey[] = ["slowmo", "longup", "auto", "shield", "reveal"];

export const CHEAT_LABELS: Record<CheatKey, string> = {
  slowmo: "Slow motion",
  longup: "Long uptime",
  auto: "Auto-whack",
  shield: "Doll shield",
  reveal: "X-ray tags",
};

/** "12/100" inside the campaign, "101+" after it. */
export function levelLabel(index: number): string {
  return index <= CAMPAIGN_LEVELS ? `${index}/${CAMPAIGN_LEVELS}` : `${index}+`;
}

function freshProgress(): WhackAMoleProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, seenHelp: false };
}

function loadProgress(): WhackAMoleProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<WhackAMoleProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevelIndex(Number(raw.unlocked) || 1),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: WhackAMoleProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class WhackAMoleSession {
  levelIndex: number;
  score = 0;
  totals: RunTotals = { hits: 0, decoys: 0, misses: 0 };
  waveState: WaveState;
  cheats: Record<CheatKey, boolean> = {
    slowmo: false,
    longup: false,
    auto: false,
    shield: false,
    reveal: false,
  };
  cheated = false;
  online: WhackAMoleOnline | null = null;

  private progress: WhackAMoleProgress;
  private readonly events: WhackAMoleEvents;
  private waveAttempt = 0;
  private resultSent = false;
  private autoPlan: Array<{ at: number; hole: number }> = [];
  private practice = false;

  constructor(events: WhackAMoleEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    // createWave() never emits: the scene's session field is not assigned yet.
    this.waveState = this.createWave();
  }

  /* ------------------------------- getters ------------------------------- */

  get level(): WhackAMoleLevel {
    return levelConfig(this.levelIndex);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get seenHelp(): boolean {
    return this.progress.seenHelp;
  }

  get upScale(): number {
    return this.cheats.longup ? LONG_UPTIME : 1;
  }

  get slowFactor(): number {
    return this.cheats.slowmo ? SLOW_MOTION : 1;
  }

  get need(): number {
    return goalPoints(this.waveState.wave, this.level.goalPct);
  }

  get passed(): boolean {
    return this.waveState.waveGain >= this.need;
  }

  get timeRemaining(): number {
    return Math.max(0, waveDuration(this.waveState.wave, this.upScale) - this.waveState.elapsed);
  }

  get ended(): boolean {
    return this.waveState.status === "ended";
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): number {
    return this.online?.seat ?? 0;
  }

  get onlineOver(): boolean {
    return this.online?.state.over ?? false;
  }

  get onlineWinner(): number | null {
    return this.online?.state.winner ?? null;
  }

  get onlineScores(): readonly number[] {
    return this.online?.state.scores ?? [];
  }

  setOnline(online: WhackAMoleOnline): void {
    this.online = online;
    this.events.onHud?.();
  }

  /** Host snapshot bridge: the scene renders the authoritative board. */
  applyOnlineState(state: WhackOnlineState): void {
    this.waveState = state.board;
    this.score = state.scores[this.online?.seat ?? 0] ?? 0;
    this.events.onHud?.();
  }

  /* ------------------------------- lifecycle ------------------------------ */

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress.seenHelp = true;
    saveProgress(this.progress);
  }

  /** Resets the run (score, totals, level back to the unlocked one). */
  restartRun(): void {
    this.levelIndex = this.progress.unlocked;
    this.score = 0;
    this.totals = { hits: 0, decoys: 0, misses: 0 };
    this.cheated = CHEAT_KEYS.some((key) => this.cheats[key]);
    this.waveAttempt = 0;
    this.loadWave(true);
  }

  /** Pause menu: wipes saved progress and starts the run over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.restartRun();
  }

  /** Continues to the next level after a cleared wave. */
  nextLevel(): void {
    this.levelIndex = clampLevelIndex(this.levelIndex + 1);
    this.loadWave(true);
  }

  /** Loads any level for practice; progress and best score are never saved. */
  cheatJump(index: number): void {
    this.levelIndex = clampLevelIndex(index);
    this.waveAttempt = 0;
    this.loadWave(true);
    this.practice = true;
  }

  tick(elapsed: number): void {
    tickWave(this.waveState, elapsed, this.upScale);
    if (this.waveState.status !== "playing") this.settle();
  }

  whack(hole: number, at = this.waveState.elapsed): WhackOutcome {
    const outcome = whackEvent(this.waveState, hole, at, {
      shield: this.cheats.shield,
      upScale: this.upScale,
    });
    if (outcome.kind) {
      if (outcome.kind === "mole") {
        this.score += HIT_POINTS;
      } else if (outcome.kind === "decoy") {
        this.score = Math.max(0, this.score + DECOY_POINTS);
      }
      this.events.onHud?.();
    }
    if (this.waveState.status !== "playing") this.settle();
    return outcome;
  }

  hint(): WaveEvent | null {
    return findHint(this.waveState);
  }

  /** Auto-whack cheat: whacks planned moles as their windows open. */
  autoStep(): void {
    if (!this.cheats.auto || this.waveState.status !== "playing") return;
    while (this.autoPlan.length > 0) {
      const next = this.autoPlan[0];
      if (!next || next.at > this.waveState.elapsed) break;
      this.autoPlan.shift();
      this.whack(next.hole, next.at);
      if (this.waveState.status !== "playing") break;
    }
  }

  /* -------------------------------- cheats -------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) this.cheated = true;
    if (key === "auto") {
      this.autoPlan = this.cheats.auto
        ? buildAutoPlan(this.waveState.wave, this.waveState.elapsed + 0.05)
        : [];
    }
    this.events.onHud?.();
    return this.cheats[key];
  }

  resetCheats(): void {
    for (const key of CHEAT_KEYS) this.cheats[key] = false;
    this.autoPlan = [];
    this.events.onHud?.();
  }

  addScore(points = 100): void {
    this.cheated = true;
    this.score += points;
    this.events.onHud?.();
  }

  /** Cheat victory: clears the wave without playing it. */
  instantWin(): void {
    if (this.waveState.status !== "playing") return;
    this.cheated = true;
    this.score = Math.max(this.score, 300);
    this.waveState.waveGain = Math.max(this.waveState.waveGain, this.need);
    this.waveState.status = "ended";
    this.waveState.endReason = "time";
    this.settle(true);
  }

  /* ------------------------------- internals ------------------------------ */

  private loadWave(emit: boolean): void {
    this.practice = false;
    this.waveState = this.createWave();
    this.resultSent = false;
    this.autoPlan = this.cheats.auto ? buildAutoPlan(this.waveState.wave, 0) : [];
    if (emit) this.events.onHud?.();
  }

  private createWave(): WaveState {
    const level = this.level;
    const state = createWaveState(
      this.levelIndex,
      generateWave(level, this.waveAttempt),
      level.missLimit,
    );
    this.waveAttempt += 1;
    return state;
  }

  private settle(forced = false): void {
    if (this.resultSent) return;
    this.resultSent = true;

    const won = forced || this.passed;
    const final = forced || !won;
    this.totals.hits += this.waveState.waveHits;
    this.totals.decoys += this.waveState.waveDecoys;
    this.totals.misses += this.waveState.waveMisses;

    if (!this.cheated && !this.practice && won) {
      this.progress.unlocked = clampLevelIndex(Math.max(this.progress.unlocked, this.levelIndex + 1));
      saveProgress(this.progress);
    }

    let newBest = false;
    if (final && !this.cheated && !this.practice) {
      if (this.score > this.progress.bestScore) {
        this.progress.bestScore = this.score;
        newBest = true;
      }
      saveProgress(this.progress);
    }

    const reason = forced
      ? "Cheat victory."
      : this.waveState.endReason === "misses"
        ? "Miss limit reached."
        : "Time up.";

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      final,
      gain: this.waveState.waveGain,
      need: this.need,
      reason,
      score: this.score,
      bestScore: this.progress.bestScore,
      newBest,
      cheated: this.cheated || this.practice,
      campaignComplete: won && this.levelIndex >= CAMPAIGN_LEVELS,
      totals: { ...this.totals },
    });
  }
}
