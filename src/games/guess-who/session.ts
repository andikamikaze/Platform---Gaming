/*
 * Campaign session for guess-who: owns the round state, lives, saved progress
 * and the best score. No Phaser, no DOM.
 *
 * Progress is versioned under gamespace.v2.guess-who; legacy keys are ignored.
 */
import {
  type GuessOutcome,
  type RoundState,
  applyGuess,
  clampLevel,
  markAnswer,
  prepareRound,
  restoreLife,
  revealAllClues,
  revealNextClue,
  solveRound,
  unlock,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.guess-who";
const SCHEMA = 1;

export interface GuessWhoProgress {
  schema: number;
  /** Highest campaign level cleared (0-100). */
  highestCleared: number;
  /** Level the player resumes on. */
  currentLevel: number;
  /** Highest endless level cleared (starts at 100). */
  endlessBest: number;
}

export interface WinResult {
  level: number;
  answer: string;
  nextLevel: number;
}

export interface LoseResult {
  level: number;
  answer: string;
}

export interface GuessWhoSessionEvents {
  onHud?: () => void;
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
}

export class GuessWhoSession {
  levelIndex: number;
  round: RoundState;

  private progress: GuessWhoProgress;
  private practice = false;
  private readonly events: GuessWhoSessionEvents;

  constructor(events: GuessWhoSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.currentLevel);
    this.round = prepareRound(this.levelIndex, levelConfig(this.levelIndex));
  }

  /* ------------------------------- progress ------------------------------- */

  get highestCleared(): number {
    return this.progress.highestCleared;
  }

  get endlessBest(): number {
    return this.progress.endlessBest;
  }

  /** Compact best-score label for the HUD chip. */
  get bestLabel(): string {
    if (this.progress.endlessBest > CAMPAIGN_LEVELS) return `E${this.progress.endlessBest}`;
    if (this.progress.highestCleared > 0) return `${this.progress.highestCleared}/${CAMPAIGN_LEVELS}`;
    return "\u2014";
  }

  /* -------------------------------- lifecycle ----------------------------- */

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.round = prepareRound(this.levelIndex, levelConfig(this.levelIndex));
    this.practice = false;
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /* ------------------------------- gameplay ------------------------------- */

  revealClue(): boolean {
    const before = this.round;
    this.round = revealNextClue(this.round);
    if (this.round === before) return false;
    this.events.onHud?.();
    return true;
  }

  guess(optionIndex: number): GuessOutcome {
    const before = this.round;
    const result = applyGuess(this.round, optionIndex);
    this.round = result.state;
    if (this.round !== before) this.afterGuess(result.outcome);
    return result.outcome;
  }

  /** Releases the legacy 900 ms post-guess lock. */
  unlock(): void {
    const before = this.round;
    this.round = unlock(this.round);
    if (this.round !== before) this.events.onHud?.();
  }

  /* --------------------------------- cheats ------------------------------- */

  revealAllCluesCheat(): void {
    this.round = revealAllClues(this.round);
    this.events.onHud?.();
  }

  markAnswerCheat(): void {
    this.round = markAnswer(this.round);
    this.events.onHud?.();
  }

  solveCheat(): GuessOutcome {
    const result = solveRound(this.round);
    this.round = result.state;
    this.afterGuess(result.outcome);
    return result.outcome;
  }

  restoreLifeCheat(): void {
    this.round = restoreLife(this.round);
    this.events.onHud?.();
  }

  /* -------------------------------- internals ----------------------------- */

  private afterGuess(outcome: GuessOutcome): void {
    this.events.onHud?.();
    if (outcome.kind === "correct") {
      if (!this.practice) this.persistClear(this.levelIndex);
      this.events.onWin?.({
        level: this.levelIndex,
        answer: this.round.answer,
        nextLevel: this.levelIndex + 1,
      });
    } else if (outcome.kind === "lost") {
      if (!this.practice) this.persistRetry(this.levelIndex);
      this.events.onLose?.({ level: this.levelIndex, answer: this.round.answer });
    }
  }

  /** Mirrors the legacy persistProgressOnClear(). */
  private persistClear(level: number): void {
    const n = clampLevel(level);
    if (n <= CAMPAIGN_LEVELS) {
      this.progress.highestCleared = Math.max(this.progress.highestCleared, n);
      if (this.progress.highestCleared >= CAMPAIGN_LEVELS) {
        this.progress.currentLevel = Math.max(this.progress.currentLevel, CAMPAIGN_LEVELS + 1);
      } else {
        this.progress.currentLevel = Math.max(this.progress.currentLevel, this.progress.highestCleared + 1);
      }
    } else {
      this.progress.highestCleared = Math.max(this.progress.highestCleared, CAMPAIGN_LEVELS);
      this.progress.endlessBest = Math.max(this.progress.endlessBest, n);
      this.progress.currentLevel = Math.max(this.progress.currentLevel, n + 1);
    }
    saveProgress(this.progress);
  }

  private persistRetry(level: number): void {
    this.progress.currentLevel = clampLevel(level);
    saveProgress(this.progress);
  }
}

function freshProgress(): GuessWhoProgress {
  return { schema: SCHEMA, highestCleared: 0, currentLevel: 1, endlessBest: CAMPAIGN_LEVELS };
}

function loadProgress(): GuessWhoProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as
      | Partial<GuessWhoProgress>
      | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      highestCleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, Math.floor(Number(raw.highestCleared) || 0))),
      currentLevel: clampLevel(Number(raw.currentLevel) || 1),
      endlessBest: Math.max(CAMPAIGN_LEVELS, Math.floor(Number(raw.endlessBest) || CAMPAIGN_LEVELS)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: GuessWhoProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
