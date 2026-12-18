/*
 * Dice-roller campaign session: match state, bot turn, cheats, progress and
 * best scores. Rules live in logic.ts; this file is the playable state around
 * them. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy diceRollerCampaignV1
 * key is intentionally ignored.
 */
import {
  type CheatKind,
  type CountOdds,
  type LastRoll,
  type MatchState,
  applyCheat,
  applyRoll,
  canAct,
  countOdds,
  createMatch,
  rollFor,
  scoreRoll,
} from "./logic";
import { CAMPAIGN_LEVELS, type DiceRollerLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.dice-roller";
const SCHEMA = 1;

export interface DiceRollerResult {
  level: number;
  won: boolean;
  draw: boolean;
  scores: [number, number];
  target: number;
  assisted: boolean;
  best: boolean;
}

export interface DiceRollerEvents {
  onHud?: () => void;
  onResult?: (result: DiceRollerResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  wins: number;
  losses: number;
  best: Record<string, number>;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

export class DiceRollerSession {
  levelIndex = 1;
  level: DiceRollerLevel;
  match: MatchState;
  assisted = false;

  private progress: Progress;
  private readonly events: DiceRollerEvents;

  constructor(events: DiceRollerEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(1);
    this.match = createMatch(this.level, 1);
    // setup() never emits: the scene is not assigned yet.
    this.setup(this.progress.unlocked);
  }

  /* ------------------------------- read state ------------------------------ */

  get bestScore(): number {
    return this.progress.best[String(this.levelIndex)] ?? 0;
  }

  get bestLabel(): string {
    const best = this.bestScore;
    return best > 0 ? String(best) : "\u2014";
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

  get label(): string {
    return levelLabel(this.levelIndex);
  }

  get canRoll(): boolean {
    return canAct(this.match, 0);
  }

  seatName(seat: 0 | 1): string {
    return seat === 0 ? "You" : "Bot";
  }

  hint(): CountOdds[] {
    return countOdds();
  }

  /**
   * Exact best count for the next player roll: campaign dice are deterministic
   * per count, so every option can be previewed without consuming the roll.
   * Using it marks the round assisted.
   */
  bestCount(): { count: number; total: number; bonusName: string } | null {
    const match = this.match;
    if (!canAct(match, 0)) return null;
    let best: { count: number; total: number; bonusName: string } | null = null;
    for (let count = 1; count <= 6; count += 1) {
      const score = scoreRoll(rollFor(match.seed, match.rollId, 0, count));
      if (!best || score.total > best.total) {
        best = { count, total: score.total, bonusName: score.bonusName };
      }
    }
    this.assisted = true;
    return best;
  }

  /* -------------------------------- lifecycle ------------------------------ */

  restart(): void {
    this.setup(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.setup(1);
    this.events.onHud?.();
  }

  next(): void {
    this.setup(this.levelIndex + 1);
    this.events.onHud?.();
  }

  previous(): void {
    this.setup(Math.max(1, this.levelIndex - 1));
    this.events.onHud?.();
  }

  load(index: number): void {
    this.setup(index);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the round never changes saved progress. */
  cheatLoad(index: number): void {
    this.load(index);
    this.assisted = true;
  }

  private setup(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.match = createMatch(this.level, this.levelIndex);
    this.assisted = false;
  }

  /* -------------------------------- gameplay ------------------------------- */

  setCount(value: number): boolean {
    if (!this.canRoll) return false;
    const count = Math.max(1, Math.min(6, Math.floor(value)));
    this.match = { ...this.match, counts: [count, this.match.counts[1]] };
    this.events.onHud?.();
    return true;
  }

  roll(): LastRoll | null {
    const next = applyRoll(this.match, 0);
    if (!next) return null;
    this.match = next;
    this.afterRoll();
    return next.last;
  }

  needsBot(): boolean {
    const match = this.match;
    return match.phase === "play" && match.turn === 1 && match.left[1] > 0;
  }

  botRoll(): LastRoll | null {
    const next = applyRoll(this.match, 1);
    if (!next) return null;
    this.match = next;
    this.afterRoll();
    return next.last;
  }

  cheat(kind: CheatKind): boolean {
    const next = applyCheat(this.match, kind);
    if (!next) return false;
    this.match = next;
    this.assisted = true;
    if (this.match.phase === "over") this.finish();
    else this.events.onHud?.();
    return true;
  }

  private afterRoll(): void {
    if (this.match.phase === "over") this.finish();
    else this.events.onHud?.();
  }

  private finish(): void {
    const match = this.match;
    const won = match.winner === 0;
    const draw = match.winner === "draw";
    const key = String(this.levelIndex);
    const previousBest = this.progress.best[key] ?? 0;
    const score = match.scores[0];
    const best = !this.assisted && score > previousBest;

    if (!this.assisted) {
      if (won) {
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.wins += 1;
      } else if (!draw) {
        this.progress.losses += 1;
      }
      if (best) this.progress.best[key] = score;
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won,
      draw,
      scores: [match.scores[0], match.scores[1]],
      target: match.target,
      assisted: this.assisted,
      best,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, wins: 0, losses: 0, best: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const best: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.best ?? {})) {
      const score = Math.floor(Number(value) || 0);
      if (score > 0) best[key] = score;
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
      best,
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
