/*
 * Charades session: level flow, countdown, score, cheats, party round and
 * versioned progress. Headless on purpose - the Phaser scene only renders the
 * state it receives. Ported from the mount() reducer in Gaming/charades.js.
 */
import {
  CAMPAIGN_LEVELS,
  DEFAULT_PARTY_TIME,
  MAX_LEVEL,
  MAX_TYPED,
  WRONG_PENALTY_MS,
  buildSession,
  levelLabel,
  normalizeAnswer,
  shufflePartyWords,
  type CharadesConfig,
  type CharadesRound,
  type CharadesWord,
} from "./logic";
import { levelConfig } from "./levels";

/** New progress namespace; legacy `charadesCampaignV1`-style keys are ignored. */
export const PROGRESS_KEY = "gamespace.v2.charades";
export const PROGRESS_SCHEMA = 1;

export interface CharadesProgress {
  schema: number;
  highestCleared: number;
  endlessBest: number;
  bestScore: number;
  partyBest: number;
}

/** Minimal storage surface so tests can run without a browser. */
export interface ProgressStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function freshProgress(): CharadesProgress {
  return {
    schema: PROGRESS_SCHEMA,
    highestCleared: 0,
    endlessBest: CAMPAIGN_LEVELS,
    bestScore: 0,
    partyBest: 0,
  };
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = Math.floor(Number(value));
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}

function defaultStorage(): ProgressStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadProgress(storage: ProgressStorage | null = defaultStorage()): CharadesProgress {
  if (!storage) return freshProgress();
  try {
    const parsed: unknown = JSON.parse(storage.getItem(PROGRESS_KEY) ?? "null");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return freshProgress();
    const raw = parsed as Record<string, unknown>;
    if (raw.schema !== PROGRESS_SCHEMA) return freshProgress();
    return {
      schema: PROGRESS_SCHEMA,
      highestCleared: clampInt(raw.highestCleared, 0, CAMPAIGN_LEVELS, 0),
      endlessBest: clampInt(raw.endlessBest, CAMPAIGN_LEVELS, MAX_LEVEL, CAMPAIGN_LEVELS),
      bestScore: clampInt(raw.bestScore, 0, Number.MAX_SAFE_INTEGER, 0),
      partyBest: clampInt(raw.partyBest, 0, Number.MAX_SAFE_INTEGER, 0),
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(
  progress: CharadesProgress,
  storage: ProgressStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify({ ...progress, schema: PROGRESS_SCHEMA }));
  } catch {
    /* storage full or unavailable - progress is best effort, like the legacy game */
  }
}

/** Legacy resume rule: next uncleared campaign level, then the endless frontier. */
export function resumeLevel(progress: CharadesProgress): number {
  if (progress.highestCleared >= CAMPAIGN_LEVELS) {
    return clampInt(progress.endlessBest + 1, CAMPAIGN_LEVELS + 1, MAX_LEVEL, CAMPAIGN_LEVELS + 1);
  }
  return Math.max(1, progress.highestCleared + 1);
}

export type FeedbackTone = "info" | "good" | "bad";

export interface Feedback {
  tone: FeedbackTone;
  text: string;
}

export type CheatAction = "clue" | "time" | "skip" | "solve";
export type CharadesMode = "campaign" | "party";
export type CharadesPhase = "play" | "over";
export type CharadesOverKind = "cleared" | "failed" | "party" | null;

export interface PartyState {
  timeSec: number;
  words: readonly CharadesWord[];
  index: number;
  correctWords: readonly CharadesWord[];
  passedWords: readonly CharadesWord[];
  score: number;
}

export interface CharadesState {
  mode: CharadesMode;
  phase: CharadesPhase;
  locked: boolean;
  feedback: Feedback | null;
  limitMs: number;
  remainingMs: number;
  typed: string;
  levelNum: number;
  config: CharadesConfig | null;
  rounds: readonly CharadesRound[];
  index: number;
  round: CharadesRound | null;
  correct: number;
  passes: number;
  cluesShown: number;
  hintsLeft: number;
  wrongOptions: readonly string[];
  cheated: boolean;
  overKind: CharadesOverKind;
  party: PartyState | null;
}

export interface CharadesSessionOptions {
  storage?: ProgressStorage | null;
  /** Seed source for party deck shuffles; deterministic in tests. */
  seed?: () => number;
}

export class CharadesSession {
  /** Wired by the scene after construction; never called from the constructor. */
  onChange: ((state: CharadesState) => void) | null = null;

  private readonly storage: ProgressStorage | null;
  private readonly seed: () => number;
  private progressValue: CharadesProgress;
  private current: CharadesState | null = null;
  private pending: { ms: number; run: () => void } | null = null;
  private paused = false;
  private lastSecond = -1;
  private seedCounter = 0;

  constructor(options: CharadesSessionOptions = {}) {
    this.storage = options.storage === undefined ? defaultStorage() : options.storage;
    this.seed = options.seed ?? (() => Date.now());
    this.progressValue = loadProgress(this.storage);
  }

  get state(): CharadesState | null {
    return this.current;
  }

  get progress(): CharadesProgress {
    return this.progressValue;
  }

  get label(): string {
    const state = this.current;
    return state && state.mode === "campaign"
      ? levelLabel(state.levelNum)
      : levelLabel(resumeLevel(this.progressValue));
  }

  get remainingSeconds(): number {
    return this.current ? Math.max(0, Math.ceil(this.current.remainingMs / 1000)) : 0;
  }

  /** Starts (or resumes) the campaign at the highest unlocked level. */
  start(): void {
    this.progressValue = loadProgress(this.storage);
    this.loadLevel(resumeLevel(this.progressValue));
  }

  loadLevel(levelNumber: number): void {
    this.pending = null;
    this.paused = false;
    const levelNum = clampInt(levelNumber, 1, MAX_LEVEL, 1);
    const config = levelConfig(levelNum);
    const plan = buildSession(config, levelNum);
    const first = plan.rounds[0];
    if (!first) throw new Error("charades: level has no rounds");
    this.current = {
      mode: "campaign",
      phase: "play",
      locked: false,
      feedback: null,
      limitMs: config.timerSec * 1000,
      remainingMs: config.timerSec * 1000,
      typed: "",
      levelNum,
      config,
      rounds: plan.rounds,
      index: 0,
      round: first,
      correct: 0,
      passes: 0,
      cluesShown: 1,
      hintsLeft: Math.max(0, first.clues.length - 1),
      wrongOptions: [],
      cheated: false,
      overKind: null,
      party: null,
    };
    this.startRound(0);
  }

  restart(): void {
    const state = this.current;
    if (!state) {
      this.start();
      return;
    }
    if (state.mode === "party") this.startParty(state.party?.timeSec ?? DEFAULT_PARTY_TIME);
    else this.loadLevel(state.levelNum);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progressValue = freshProgress();
    saveProgress(this.progressValue, this.storage);
    this.loadLevel(1);
  }

  /** Loads any level for practice; the run never saves progress. */
  cheatJump(levelNumber: number): void {
    this.loadLevel(levelNumber);
    if (this.current) this.current.cheated = true;
  }

  retry(): void {
    this.restart();
  }

  next(): void {
    const state = this.current;
    if (!state) {
      this.start();
      return;
    }
    if (state.mode === "party") this.startParty(state.party?.timeSec ?? DEFAULT_PARTY_TIME);
    else this.loadLevel(state.levelNum + 1);
  }

  backToCampaign(): void {
    this.loadLevel(resumeLevel(this.progressValue));
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  /**
   * Advances the countdown and any scheduled transition. The scene calls this
   * every frame; `frozen` mirrors the legacy overlay freeze (dialogs/pause).
   */
  advance(deltaMs: number, frozen = false): void {
    const state = this.current;
    if (!state || frozen || this.paused || deltaMs <= 0) return;

    if (state.phase === "play" && !state.locked) {
      state.remainingMs = Math.max(0, state.remainingMs - deltaMs);
      const second = Math.ceil(state.remainingMs / 1000);
      if (second !== this.lastSecond) {
        this.lastSecond = second;
        this.emit();
      }
      if (state.remainingMs <= 0) {
        this.onTimeUp();
        return;
      }
    }

    if (this.pending) {
      this.pending.ms -= deltaMs;
      if (this.pending.ms <= 0) {
        const run = this.pending.run;
        this.pending = null;
        run();
      }
    }
  }

  typeChar(value: string): boolean {
    const state = this.current;
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.locked) return false;
    const clean = value.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!clean || state.typed.length >= MAX_TYPED) return false;
    state.typed = (state.typed + clean).slice(0, MAX_TYPED);
    this.emit();
    return true;
  }

  backspace(): boolean {
    const state = this.current;
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.locked) return false;
    if (state.typed.length === 0) return false;
    state.typed = state.typed.slice(0, -1);
    this.emit();
    return true;
  }

  submitGuess(value: string): boolean {
    const state = this.current;
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.locked) return false;
    const guess = normalizeAnswer(value);
    if (!guess) return false;
    if (guess === normalizeAnswer(state.round?.word.w ?? "")) this.campaignCorrect();
    else this.campaignWrong("Not quite");
    return true;
  }

  chooseOption(word: string): boolean {
    const state = this.current;
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.locked) return false;
    if (state.wrongOptions.includes(word)) return false;
    if (word === state.round?.word.w) this.campaignCorrect();
    else this.campaignWrong("Not quite", word);
    return true;
  }

  useHint(): boolean {
    const state = this.current;
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.locked) return false;
    const round = state.round;
    if (!round || state.hintsLeft <= 0 || state.cluesShown >= round.clues.length) return false;
    state.hintsLeft -= 1;
    state.cluesShown += 1;
    state.feedback = { tone: "info", text: "Extra clue revealed" };
    this.emit();
    return true;
  }

  pass(auto = false): void {
    const state = this.current;
    if (!state || state.mode !== "campaign" || state.phase !== "play" || state.locked) return;
    state.passes += 1;
    if (state.passes > (state.config?.passLimit ?? 0)) {
      this.finishCampaign(false);
      return;
    }
    state.locked = true;
    state.feedback = { tone: "info", text: auto ? "Time's up - passed" : "Passed" };
    this.emit();
    this.after(250, () => this.nextRound());
  }

  applyCheat(action: CheatAction): boolean {
    const state = this.current;
    if (!state || state.phase !== "play" || state.locked) return false;
    if (state.mode !== "campaign") {
      state.feedback = { tone: "info", text: "Cheats are for campaign levels" };
      this.emit();
      return false;
    }
    state.cheated = true;

    if (action === "clue") {
      const round = state.round;
      if (!round || state.cluesShown >= round.clues.length) {
        state.feedback = { tone: "info", text: "No more clues for this word" };
        this.emit();
        return false;
      }
      state.cluesShown += 1;
      state.feedback = { tone: "info", text: "Cheat: extra clue" };
      this.emit();
      return true;
    }
    if (action === "time") {
      state.remainingMs = Math.max(0, state.remainingMs + 15000);
      state.feedback = { tone: "info", text: "Cheat: +15 seconds" };
      this.emit();
      return true;
    }
    if (action === "skip") {
      state.locked = true;
      state.feedback = { tone: "info", text: "Cheat: word skipped" };
      this.emit();
      this.after(250, () => this.nextRound());
      return true;
    }

    state.locked = true;
    state.correct += 1;
    state.feedback = { tone: "good", text: `Cheat: solved ${state.round?.word.w ?? ""}` };
    this.emit();
    const reached = state.correct >= (state.config?.targetCorrect ?? 1);
    this.after(400, () => (reached ? this.finishCampaign(true) : this.nextRound()));
    return true;
  }

  startParty(seconds: number): void {
    this.pending = null;
    this.paused = false;
    const timeSec = clampInt(seconds || DEFAULT_PARTY_TIME, 15, 180, DEFAULT_PARTY_TIME);
    const words = shufflePartyWords(this.nextSeed());
    this.current = {
      mode: "party",
      phase: "play",
      locked: false,
      feedback: { tone: "info", text: "Act it out - no talking!" },
      limitMs: timeSec * 1000,
      remainingMs: timeSec * 1000,
      typed: "",
      levelNum: 0,
      config: null,
      rounds: [],
      index: 0,
      round: null,
      correct: 0,
      passes: 0,
      cluesShown: 0,
      hintsLeft: 0,
      wrongOptions: [],
      cheated: false,
      overKind: null,
      party: {
        timeSec,
        words,
        index: 0,
        correctWords: [],
        passedWords: [],
        score: 0,
      },
    };
    this.lastSecond = Math.ceil(this.current.remainingMs / 1000);
    this.emit();
  }

  partyNext(correct: boolean): void {
    const state = this.current;
    const party = state?.party;
    if (!state || state.mode !== "party" || state.phase !== "play" || !party || this.paused) return;
    const word = party.words[party.index % Math.max(1, party.words.length)];
    if (!word) return;
    if (correct) {
      party.correctWords = [...party.correctWords, word];
      party.score += 1;
    } else {
      party.passedWords = [...party.passedWords, word];
    }
    party.index += 1;
    if (party.index % Math.max(1, party.words.length) === 0) {
      party.words = shufflePartyWords(this.nextSeed());
    }
    state.feedback = { tone: correct ? "good" : "info", text: correct ? "Correct!" : "Passed" };
    this.emit();
  }

  save(): void {
    saveProgress(this.progressValue, this.storage);
  }

  /** Current word of either mode, for the scene/help. */
  currentWord(): CharadesWord | null {
    const state = this.current;
    if (!state) return null;
    if (state.mode === "party" && state.party) {
      return state.party.words[state.party.index % Math.max(1, state.party.words.length)] ?? null;
    }
    return state.round?.word ?? null;
  }

  private nextSeed(): number {
    this.seedCounter += 1;
    return (Math.floor(Math.abs(this.seed())) + this.seedCounter * 0x9e3779b9) >>> 0;
  }

  private after(ms: number, run: () => void): void {
    this.pending = { ms, run };
  }

  private onTimeUp(): void {
    const state = this.current;
    if (!state || state.phase !== "play") return;
    if (state.mode === "party") this.finishParty();
    else this.pass(true);
  }

  private startRound(index: number): void {
    const state = this.current;
    if (!state) return;
    const round = state.rounds[index];
    if (!round) {
      this.finishCampaign(false);
      return;
    }
    state.index = index;
    state.round = round;
    state.cluesShown = 1;
    state.hintsLeft = Math.max(0, round.clues.length - 1);
    state.wrongOptions = [];
    state.locked = false;
    state.typed = "";
    state.limitMs = (state.config?.timerSec ?? 60) * 1000;
    state.remainingMs = state.limitMs;
    state.feedback = index === 0 ? { tone: "info", text: "Read the clue and guess the word" } : null;
    this.lastSecond = Math.ceil(state.remainingMs / 1000);
    this.emit();
  }

  private campaignCorrect(): void {
    const state = this.current;
    if (!state || state.locked) return;
    state.locked = true;
    state.correct += 1;
    state.feedback = { tone: "good", text: `Correct - ${state.round?.word.w ?? ""}` };
    this.emit();
    const reached = state.correct >= (state.config?.targetCorrect ?? 1);
    this.after(700, () => (reached ? this.finishCampaign(true) : this.nextRound()));
  }

  private campaignWrong(message: string, optionWord?: string): void {
    const state = this.current;
    if (!state || state.locked) return;
    if (optionWord && !state.wrongOptions.includes(optionWord)) {
      state.wrongOptions = [...state.wrongOptions, optionWord];
    }
    state.remainingMs = Math.max(0, state.remainingMs - WRONG_PENALTY_MS);
    state.feedback = { tone: "bad", text: `${message} (-5s)` };
    this.emit();
  }

  private nextRound(): void {
    const state = this.current;
    if (!state) return;
    if (state.index + 1 >= state.rounds.length) {
      this.finishCampaign(false);
      return;
    }
    this.startRound(state.index + 1);
  }

  private finishCampaign(won: boolean): void {
    const state = this.current;
    if (!state) return;
    this.pending = null;
    state.phase = "over";
    state.overKind = won ? "cleared" : "failed";
    state.locked = false;
    if (won && !state.cheated) {
      this.recordCampaignWin(state.levelNum);
      this.progressValue.bestScore = Math.max(this.progressValue.bestScore, state.correct);
      saveProgress(this.progressValue, this.storage);
    }
    this.emit();
  }

  private finishParty(): void {
    const state = this.current;
    if (!state || !state.party) return;
    this.pending = null;
    state.phase = "over";
    state.overKind = "party";
    this.progressValue.partyBest = Math.max(this.progressValue.partyBest, state.party.score);
    saveProgress(this.progressValue, this.storage);
    this.emit();
  }

  private recordCampaignWin(levelNum: number): void {
    if (levelNum <= CAMPAIGN_LEVELS) {
      this.progressValue.highestCleared = Math.max(this.progressValue.highestCleared, levelNum);
    } else {
      this.progressValue.highestCleared = CAMPAIGN_LEVELS;
      this.progressValue.endlessBest = Math.max(this.progressValue.endlessBest, levelNum);
    }
  }

  private emit(): void {
    if (this.current) this.onChange?.(this.current);
  }
}
