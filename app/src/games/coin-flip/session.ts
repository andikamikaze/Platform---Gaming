/*
 * Coin Flip campaign session: current level, live match, cheats, saved
 * progress and the best-streak record. Rules live in logic.ts; this file is
 * the playable state around them. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy coinFlipCampaign_v1
 * and coinFlipBestStreak_v1 keys are intentionally ignored.
 */
import { CoinMatch, type CheatKey, type CoinLevel, type Face, type FlipResult } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.coin-flip";
const SCHEMA = 1;

export interface CoinResult {
  level: number;
  target: number;
  won: boolean;
  draw: boolean;
  you: number;
  rival: number;
  flips: number;
  streak: number;
  cheated: boolean;
  campaignComplete: boolean;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestStreak: number;
  wins: number;
  losses: number;
}

export interface CoinSessionEvents {
  onHud?: () => void;
  onResult?: (result: CoinResult) => void;
}

export class CoinSession {
  levelIndex = 1;
  level: CoinLevel;
  match: CoinMatch;
  cheated = false;

  private progress: Progress;
  private readonly events: CoinSessionEvents;
  private reported = false;

  constructor(events: CoinSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(1);
    this.match = new CoinMatch(this.level);
    // setup() never emits: the scene's this.session is not assigned yet.
    this.setup(this.progress.unlocked);
  }

  get bestStreak(): number {
    return this.progress.bestStreak;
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

  get over(): boolean {
    return this.match.phase === "over";
  }

  get won(): boolean {
    return this.match.winner === 0;
  }

  get draw(): boolean {
    return this.match.winner === "draw";
  }

  /* -------------------------------- lifecycle ------------------------------ */

  restart(): void {
    this.setup(this.levelIndex);
    this.events.onHud?.();
  }

  next(): void {
    this.setup(this.levelIndex + 1);
    this.events.onHud?.();
  }

  load(index: number): void {
    this.setup(index);
    this.events.onHud?.();
  }

  private setup(index: number): void {
    const requested = Math.max(1, Math.floor(index));
    this.levelIndex = Math.min(requested, this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.match = new CoinMatch(this.level);
    this.cheated = false;
    this.reported = false;
  }

  /* -------------------------------- gameplay ------------------------------- */

  call(call: Face): boolean {
    return this.match.call(0, call);
  }

  resolve(): FlipResult | null {
    const result = this.match.resolve();
    if (!result) return null;
    if (this.match.seats[0].best > this.progress.bestStreak) {
      this.progress.bestStreak = this.match.seats[0].best;
      saveProgress(this.progress);
    }
    if (this.match.phase === "over") this.finish();
    this.events.onHud?.();
    return result;
  }

  botCall(): Face {
    return this.match.botCall();
  }

  /* --------------------------------- cheats -------------------------------- */

  cheat(key: CheatKey): void {
    this.cheated = true;
    this.match.cheat(0, key);
    if (this.match.phase === "over") this.finish();
    this.events.onHud?.();
  }

  /* -------------------------------- internals ------------------------------ */

  private finish(): void {
    if (this.reported) return;
    this.reported = true;

    const match = this.match;
    const won = match.winner === 0;
    if (won) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(9999, this.levelIndex + 1),
      );
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.wins += 1;
    } else if (match.winner !== null) {
      this.progress.losses += 1;
    }
    this.progress.bestStreak = Math.max(this.progress.bestStreak, match.seats[0].best);
    saveProgress(this.progress);

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      target: match.target,
      won,
      draw: match.winner === "draw",
      you: match.seats[0].correct,
      rival: match.seats[1].correct,
      flips: match.seats[0].used + match.seats[1].used,
      streak: match.seats[0].best,
      cheated: this.cheated,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestStreak: 0, wins: 0, losses: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestStreak: Math.max(0, Math.floor(Number(raw.bestStreak) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
