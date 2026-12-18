/*
 * Shape Sorter play session: the versus match around one campaign puzzle,
 * cheat switches and saved progress. Rules live in logic.ts.
 */
import {
  BOT_ACCURACY,
  BOT_ACCURACY_DIZZY,
  MAX_HEARTS,
  TARGET,
  botChoice,
  createMatch,
  resolvePick,
  type MatchState,
  type PickOutcome,
  type Seat,
} from "./logic";
import { levelConfig, type ShapeSorterLevel } from "./levels";

const STORAGE_KEY = "gamespace.v2.shape-sorter";
const SCHEMA = 1;
const MAX_LEVEL = 9999;

export interface ShapeSorterProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestStreak: number;
}

export interface Cheats {
  reveal: boolean;
  auto: boolean;
  shield: boolean;
  dizzy: boolean;
}

export type CheatKey = keyof Cheats;

export interface MatchResult {
  winner: Seat;
  reason: "target" | "hearts";
  scores: [number, number];
  hearts: [number, number];
  tries: [number, number];
  hits: [number, number];
  level: number;
  streak: number;
  best: number;
  cheated: boolean;
}

export interface AnswerOutcome {
  pick: PickOutcome;
  /** Level that was on screen when the answer happened. */
  level: number;
  /** Level loaded afterwards (unchanged when the match ended). */
  nextLevel: number;
  matchResult: MatchResult | null;
}

/**
 * One run through the campaign. The match (scores/hearts/turn) is separate
 * from the campaign index: every answered puzzle advances the index, and a
 * match ending only stops the race until the next rematch.
 */
export class ShapeSorterSession {
  levelIndex: number;
  level: ShapeSorterLevel;
  match: MatchState;
  cheats: Cheats = { reveal: false, auto: false, shield: false, dizzy: false };
  cheatUsed = false;
  streak = 0;

  private progress: ShapeSorterProgress;
  private readonly random: () => number;
  private practice = false;

  constructor(random: () => number = Math.random) {
    this.random = random;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    this.match = createMatch(0);
  }

  get best(): number {
    return this.progress.bestStreak;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get target(): number {
    return TARGET;
  }

  get over(): boolean {
    return this.match.phase === "over";
  }

  isHumanTurn(): boolean {
    return this.match.phase === "playing" && this.match.turn === 0;
  }

  isBotTurn(): boolean {
    return this.match.phase === "playing" && this.match.turn === 1;
  }

  /** Local player picks a bin. */
  answer(bin: number): AnswerOutcome | null {
    if (!this.isHumanTurn()) return null;
    return this.resolve(0, bin);
  }

  /** Bot picks a bin using the legacy accuracy (lowered by "Clumsy bot"). */
  botAnswer(): AnswerOutcome | null {
    if (!this.isBotTurn()) return null;
    const accuracy = this.cheats.dizzy ? BOT_ACCURACY_DIZZY : BOT_ACCURACY;
    return this.resolve(1, botChoice(this.level.answer, accuracy, this.random));
  }

  private resolve(seat: Seat, bin: number): AnswerOutcome {
    const answeredLevel = this.levelIndex;
    const shielded = seat === 0 && this.cheats.shield;
    const pick = resolvePick(this.match, seat, bin, this.level.answer, shielded);
    if (!pick.accepted) {
      return { pick, level: answeredLevel, nextLevel: this.levelIndex, matchResult: null };
    }
    this.recordProgress(answeredLevel);

    let matchResult: MatchResult | null = null;
    if (pick.matchOver) {
      matchResult = this.finishMatch(pick);
    } else {
      this.levelIndex = Math.min(MAX_LEVEL, this.levelIndex + 1);
      this.level = levelConfig(this.levelIndex);
    }

    return { pick, level: answeredLevel, nextLevel: this.levelIndex, matchResult };
  }

  private recordProgress(level: number): void {
    if (this.practice) return;
    this.progress.bestLevel = Math.max(this.progress.bestLevel, level);
    this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, level + 1));
    saveProgress(this.progress);
  }

  private finishMatch(pick: PickOutcome): MatchResult {
    const winner = pick.winner ?? 0;
    if (!this.cheatUsed && !this.practice) {
      if (winner === 0) {
        this.streak += 1;
        if (this.streak > this.progress.bestStreak) this.progress.bestStreak = this.streak;
      } else {
        this.streak = 0;
      }
    }
    if (!this.practice) saveProgress(this.progress);

    return {
      winner,
      reason: pick.reason === "hearts" ? "hearts" : "target",
      scores: [...this.match.scores] as [number, number],
      hearts: [...this.match.hearts] as [number, number],
      tries: [...this.match.tries] as [number, number],
      hits: [...this.match.hits] as [number, number],
      level: this.levelIndex,
      streak: this.streak,
      best: this.progress.bestStreak,
      cheated: this.cheatUsed,
    };
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) this.cheatUsed = true;
    return this.cheats[key];
  }

  clearCheats(): void {
    this.cheats = { reveal: false, auto: false, shield: false, dizzy: false };
  }

  addHeart(): boolean {
    if (this.match.phase !== "playing") return false;
    this.cheatUsed = true;
    this.match.hearts[0] = Math.min(MAX_HEARTS, this.match.hearts[0] + 1);
    return true;
  }

  /** Jump to the next puzzle without scoring or losing a heart. */
  skipPuzzle(): boolean {
    if (this.match.phase !== "playing") return false;
    this.cheatUsed = true;
    this.recordProgress(this.levelIndex);
    this.levelIndex = Math.min(MAX_LEVEL, this.levelIndex + 1);
    this.level = levelConfig(this.levelIndex);
    return true;
  }

  /** Fresh scores/hearts at the current campaign level. */
  restartMatch(): void {
    this.practice = false;
    this.match = createMatch(0);
    this.cheatUsed = false;
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.streak = 0;
    this.clearCheats();
    this.levelIndex = 1;
    this.level = levelConfig(1);
    this.restartMatch();
  }

  /** Fresh match starting at the next campaign level. */
  nextLevel(): void {
    this.restartMatch();
    this.recordProgress(this.levelIndex);
    this.levelIndex = Math.min(MAX_LEVEL, this.levelIndex + 1);
    this.level = levelConfig(this.levelIndex);
  }

  /** Loads any level for practice; progress and streaks are never saved. */
  cheatJump(index: number): void {
    this.match = createMatch(0);
    this.cheatUsed = true;
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.practice = true;
  }
}

function freshProgress(): ShapeSorterProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestStreak: 0 };
}

function loadProgress(): ShapeSorterProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<ShapeSorterProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestStreak: Math.max(0, Math.floor(Number(raw.bestStreak) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: ShapeSorterProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
