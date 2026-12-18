/*
 * Number Hunt campaign state: attempts, cheats, best score and progress.
 * Rules live in logic.ts; this file is the play session around them
 * (no Phaser, no DOM).
 */
import {
  CAMPAIGN_LEVELS,
  type GuessEvent,
  type HuntState,
  applyQuickNarrow,
  guess as applyGuess,
  newGame,
  suggestGuess,
} from "./logic";
import { type NumberHuntLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.number-hunt";
const SCHEMA = 1;

export interface HuntResult {
  win: boolean;
  level: number;
  secret: number;
  tries: number;
  attempts: number;
  nextLevel: number;
  best: boolean;
}

export interface NumberHuntEvents {
  onHud?: () => void;
  onResult?: (result: HuntResult) => void;
}

/** "12/100" inside the campaign, "101+" after it. */
export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

interface Progress {
  schema: number;
  unlocked: number;
  /** Highest level ever cleared (legacy bestLevel). */
  bestLevel: number;
  /** Fewest tries per cleared level, keyed by level number. */
  bestTries: Record<string, number>;
}

/** Campaign state around one Number Hunt run. */
export class NumberHuntSession {
  levelIndex = 1;
  level: NumberHuntLevel;
  state: HuntState;
  phase: "play" | "over" = "play";
  win = false;
  reveal = false;
  quickNarrow = false;

  private progress: Progress;
  private practice = false;
  private readonly events: NumberHuntEvents;

  constructor(events: NumberHuntEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // The saved unlock is the current level: levelIndex drives the HUD, the
    // level payload and the best-tries lookup, so sync it before deriving them.
    this.levelIndex = Math.max(1, Math.floor(this.progress.unlocked));
    this.level = levelConfig(this.levelIndex);
    this.state = newGame(this.level);
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestTries(): number | null {
    return this.progress.bestTries[String(this.levelIndex)] ?? null;
  }

  /** Loads a level and begins fresh attempts. Never emits HUD events. */
  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.state = newGame(this.level);
    this.phase = "play";
    this.win = false;
    this.practice = false;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.reveal = false;
    this.quickNarrow = false;
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  /** Submits a guess and reports the outcome (bad guesses change nothing). */
  submit(n: number): GuessEvent {
    if (this.phase !== "play") return "bad";
    const result = applyGuess(this.state, n);
    if (result.ev === "bad") return "bad";
    this.state = this.quickNarrow ? applyQuickNarrow(result.state) : result.state;
    this.events.onHud?.();
    if (result.ev === "correct") this.finish(true);
    else if (result.ev === "out") this.finish(false);
    return result.ev;
  }

  /** Midpoint of the remaining range, used by the hint feature. */
  hint(): number | null {
    if (this.phase !== "play") return null;
    return suggestGuess(this.state.range);
  }

  /** Cheat: give the attempts counter a fresh start. */
  refillTries(): boolean {
    if (this.phase !== "play") return false;
    this.state = { ...this.state, tries: 0 };
    this.events.onHud?.();
    return true;
  }

  /** Cheat: show the secret in the HUD. Returns the new toggle state. */
  toggleReveal(): boolean {
    this.reveal = !this.reveal;
    this.events.onHud?.();
    return this.reveal;
  }

  /** Cheat: clamp the range around the secret after every guess. */
  toggleQuickNarrow(): boolean {
    this.quickNarrow = !this.quickNarrow;
    this.events.onHud?.();
    return this.quickNarrow;
  }

  private finish(win: boolean): void {
    this.phase = "over";
    this.win = win;
    const cleared = this.levelIndex;
    const previousBest = this.bestTries;
    const practice = this.practice;
    if (!practice) {
      if (win) {
        this.progress.bestLevel = Math.max(this.progress.bestLevel, cleared);
        this.progress.unlocked = Math.max(this.progress.unlocked, cleared + 1);
        if (previousBest === null || this.state.tries < previousBest) {
          this.progress.bestTries[String(cleared)] = this.state.tries;
        }
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      win,
      level: cleared,
      secret: this.state.secret,
      tries: this.state.tries,
      attempts: this.state.attempts,
      nextLevel: win ? cleared + 1 : cleared,
      best: !practice && win && (previousBest === null || this.state.tries < previousBest),
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestTries: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestTries: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestTries ?? {})) {
      const tries = Math.floor(Number(value));
      if (Number.isFinite(tries) && tries > 0) bestTries[key] = tries;
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestTries,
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
