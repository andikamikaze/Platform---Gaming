/*
 * Triple campaign session: table/deck state, set scoring, strikes, countdown,
 * hints, cheats and versioned progress. Pure TypeScript (no Phaser/DOM) so the
 * scene stays a thin view and the rules are unit-testable.
 */
import { findSets, hasSet, isSet, shuffledDeck } from "./logic";
import { CAMPAIGN_LEVELS, type TripleLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.triple";
const SCHEMA = 1;

export type TriplePhase = "playing" | "won" | "over";
export type CheatKind = "time" | "strike" | "reveal";

export interface TripleProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
  seenHelp: boolean;
}

export interface TripleResult {
  level: number;
  won: boolean;
  score: number;
  sets: number;
  goalSets: number;
  strikes: number;
  allowedStrikes: number;
  reason: string;
  campaignComplete: boolean;
}

export type SelectOutcome =
  | { kind: "ignored" }
  | { kind: "selected"; index: number }
  | { kind: "deselected"; index: number }
  | { kind: "set"; cards: number[]; points: number; speed: boolean }
  | { kind: "reject"; cards: number[] };

export interface NoSetOutcome {
  correct: boolean;
  added: number;
  points: number;
}

export interface TripleEvents {
  onHud?: () => void;
  onToast?: (message: string) => void;
  onResult?: (result: TripleResult) => void;
}

/** Legacy clock text: "m:ss", or the infinity sign when untimed. */
export function formatTime(ms: number): string {
  if (!Number.isFinite(ms)) return "\u221E";
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, "0")}`;
}

export class TripleSession {
  levelIndex = 1;
  level: TripleLevel;
  deck: number[] = [];
  deckPtr = 0;
  table: number[] = [];
  selected: number[] = [];
  score = 0;
  sets = 0;
  strikes = 0;
  hintsLeft = 0;
  playMs = 0;
  timeLeftMs = Infinity;
  lastSetMs = 0;
  phase: TriplePhase = "playing";
  reason = "";
  hintCards: number[] = [];
  shakeCards: number[] = [];

  private progress: TripleProgress;
  private lastHudSec = -1;
  private practice = false;
  private readonly events: TripleEvents;

  constructor(events: TripleEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlockedLevel(): number {
    return this.progress.unlocked;
  }

  get deckRemaining(): number {
    return Math.max(0, this.deck.length - this.deckPtr);
  }

  get timeLimitSec(): number {
    return this.level.limits?.timeSeconds ?? 0;
  }

  /** Loads a level and deals its seeded table. Does not emit events. */
  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(100000, Math.floor(index) || 1));
    this.level = levelConfig(this.levelIndex);
    this.deck = shuffledDeck(this.level.seed);
    const tableSize = Math.max(9, Math.min(21, this.level.tableSize || 12));
    this.deckPtr = tableSize;
    this.table = this.deck.slice(0, tableSize);
    this.selected = [];
    this.score = 0;
    this.sets = 0;
    this.strikes = 0;
    this.hintsLeft = this.level.hints;
    this.playMs = 0;
    this.timeLeftMs = this.timeLimitSec > 0 ? this.timeLimitSec * 1000 : Infinity;
    this.lastSetMs = 0;
    this.phase = "playing";
    this.reason = "";
    this.hintCards = [];
    this.shakeCards = [];
    this.lastHudSec = -1;
    this.practice = false;
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatGoTo(index: number): void {
    this.start(index);
    this.practice = true;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Advances the shared clock; the scene feeds Phaser's delta while unblocked. */
  tick(dtMs: number): void {
    if (this.phase !== "playing") return;
    let dt = dtMs;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    if (dt > 500) dt = 500;
    this.playMs += dt;
    if (Number.isFinite(this.timeLeftMs)) {
      this.timeLeftMs = Math.max(0, this.timeLeftMs - dt);
      if (this.timeLeftMs <= 0) {
        this.finish(false, "Time's up!");
        return;
      }
    }
    const sec = Math.ceil(this.timeLeftMs / 1000);
    if (sec !== this.lastHudSec) {
      this.lastHudSec = sec;
      this.events.onHud?.();
    }
  }

  select(index: number): SelectOutcome {
    if (this.phase !== "playing") return { kind: "ignored" };
    if (!Number.isInteger(index) || index < 0 || index >= this.table.length) return { kind: "ignored" };

    const position = this.selected.indexOf(index);
    if (position >= 0) {
      this.selected.splice(position, 1);
      this.events.onHud?.();
      return { kind: "deselected", index };
    }

    this.hintCards = [];
    if (this.selected.length >= 3) this.selected = [];
    this.selected.push(index);
    if (this.selected.length < 3) {
      this.events.onHud?.();
      return { kind: "selected", index };
    }

    const cards = this.selected
      .map((tableIndex) => this.table[tableIndex])
      .filter((card): card is number => card !== undefined);
    const [a, b, c] = cards;
    if (a !== undefined && b !== undefined && c !== undefined && isSet(a, b, c)) {
      return this.resolveSet(cards);
    }
    return this.rejectSet(cards);
  }

  /** Clears the current selection; returns true when something was selected. */
  clearSelection(): boolean {
    if (this.selected.length === 0) return false;
    this.selected = [];
    this.events.onHud?.();
    return true;
  }

  /**
   * "No Set - Add 3": a correct call is +5 and draws 3 cards; calling it while
   * a set is visible costs a strike.
   */
  callNoSet(): NoSetOutcome | null {
    if (this.phase !== "playing") return null;
    if (hasSet(this.table)) {
      this.strikes += 1;
      this.events.onToast?.("There is a set - strike!");
      this.checkEnd();
      this.events.onHud?.();
      return { correct: false, added: 0, points: 0 };
    }

    this.score += 5;
    let added = 0;
    if (this.deckPtr < this.deck.length && this.table.length < 21) {
      for (let d = 0; d < 3 && this.deckPtr < this.deck.length; d += 1) {
        const card = this.deck[this.deckPtr];
        this.deckPtr += 1;
        if (card !== undefined) {
          this.table.push(card);
          added += 1;
        }
      }
      this.events.onToast?.("No set - 3 cards added (+5)");
    } else {
      this.events.onToast?.("No set - deck empty (+5)");
    }
    this.checkEnd();
    this.events.onHud?.();
    return { correct: true, added, points: 5 };
  }

  /** Paid hint (-5 points, one per level). Returns the highlighted cards. */
  useHint(): number[] | null {
    if (this.phase !== "playing") return null;
    if (this.hintsLeft <= 0) {
      this.events.onToast?.("No hints left");
      return null;
    }
    const sets = findSets(this.table);
    const first = sets[0];
    if (!first) {
      this.events.onToast?.("No set here - use Add 3");
      return null;
    }
    this.hintsLeft -= 1;
    this.score = Math.max(0, this.score - 5);
    this.hintCards = first.map((tableIndex) => this.table[tableIndex]).filter((card): card is number => card !== undefined);
    this.events.onToast?.("Hint: -5 points");
    this.events.onHud?.();
    return [...this.hintCards];
  }

  applyCheat(kind: CheatKind): string | null {
    if (this.phase !== "playing") return null;
    let text: string;
    if (kind === "time") {
      if (Number.isFinite(this.timeLeftMs)) this.timeLeftMs = Math.min(999000, this.timeLeftMs + 30000);
      text = "+30 seconds";
    } else if (kind === "strike") {
      this.strikes = Math.max(0, this.strikes - 1);
      text = "Strike cleared";
    } else {
      const first = findSets(this.table)[0];
      if (first) {
        this.hintCards = first
          .map((tableIndex) => this.table[tableIndex])
          .filter((card): card is number => card !== undefined);
        text = "Set revealed";
      } else {
        text = "No set here";
      }
    }
    this.events.onToast?.(text);
    this.events.onHud?.();
    return text;
  }

  clearHint(): void {
    this.hintCards = [];
  }

  clearShake(): void {
    this.shakeCards = [];
  }

  /** Marks the legacy first-run guide as seen; true only the first time. */
  shouldShowHelp(): boolean {
    if (this.progress.seenHelp) return false;
    this.progress.seenHelp = true;
    saveProgress(this.progress);
    return true;
  }

  private resolveSet(cards: number[]): SelectOutcome {
    const drop = new Set(this.selected);
    this.selected = [];
    const speed = this.playMs - this.lastSetMs <= this.level.speedBonusSec * 1000;
    const bonus = speed ? 5 : 0;
    this.lastSetMs = this.playMs;
    this.score += 10 + bonus;
    this.sets += 1;
    this.table = this.table.filter((_, index) => !drop.has(index));
    for (let drawn = 0; drawn < 3 && this.deckPtr < this.deck.length; drawn += 1) {
      const card = this.deck[this.deckPtr];
      this.deckPtr += 1;
      if (card !== undefined) this.table.push(card);
    }
    this.events.onToast?.(speed ? `Set! +${10 + bonus} (speed)` : "Set! +10");
    this.checkEnd();
    this.events.onHud?.();
    return { kind: "set", cards, points: 10 + bonus, speed };
  }

  private rejectSet(cards: number[]): SelectOutcome {
    this.selected = [];
    this.strikes += 1;
    this.shakeCards = cards;
    this.events.onToast?.("Not a set - strike!");
    this.checkEnd();
    this.events.onHud?.();
    return { kind: "reject", cards };
  }

  private checkEnd(): void {
    if (this.phase !== "playing") return;
    if (this.sets >= this.level.goalSets) {
      this.finish(true, "Goal reached!");
    } else if (this.strikes >= this.level.strikes) {
      this.finish(false, "All strikes used.");
    } else if (this.deckPtr >= this.deck.length && !hasSet(this.table)) {
      this.finish(false, "The deck is empty and no sets are left.");
    }
  }

  private finish(won: boolean, reason: string): void {
    this.phase = won ? "won" : "over";
    this.reason = reason;
    this.selected = [];
    this.hintCards = [];
    if (!this.practice) {
      this.progress.bestScore = Math.max(this.progress.bestScore, this.score);
      if (won) this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won,
      score: this.score,
      sets: this.sets,
      goalSets: this.level.goalSets,
      strikes: this.strikes,
      allowedStrikes: this.level.strikes,
      reason,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
    });
  }
}

function freshProgress(): TripleProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, seenHelp: false };
}

function loadProgress(): TripleProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<TripleProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(100000, Math.floor(Number(raw.unlocked) || 1))),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: TripleProgress): void {
  try {
    globalThis.localStorage?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        schema: progress.schema,
        unlocked: progress.unlocked,
        bestScore: progress.bestScore,
        seenHelp: progress.seenHelp,
      }),
    );
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
