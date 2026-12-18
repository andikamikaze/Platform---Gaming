/*
 * Campaign session for imposter: owns the match phase machine, the
 * discussion clock and saved progress. No Phaser, no DOM.
 */
import {
  CAMPAIGN_LEVELS,
  type CampaignLevel,
  type ClueKind,
  type ImposterGame,
  type ImposterPlayer,
  addClue,
  autoPlayBots,
  classifyClue,
  clueProblem,
  collectBotVotes,
  createGame,
  fillBotClues,
  humanPlayer,
  humanWon,
  resolveEjection,
  runoffVotes,
  submitHumanGuess,
  suspicionScores,
  tallyVotes,
} from "./logic";
import { levelConfig, levelLabel } from "./levels";
import type {
  ImposterOnlineBridge,
  OnlineImposterAction,
  OnlineImposterSecret,
  OnlineImposterState,
} from "./online";

const STORAGE_KEY = "gamespace.v2.imposter";
const SCHEMA = 1;

export type Phase = "reveal" | "clue" | "discussion" | "vote" | "runoff" | "guess" | "result";
export type CheatId = "word" | "imposters" | "crew" | "imp";

export interface MatchResult {
  level: number;
  won: boolean;
  cheated: boolean;
  outcome: "crew" | "imposters";
  reason: string;
}

export interface ImposterSessionEvents {
  onHud?: () => void;
  onChange?: () => void;
  onResult?: (result: MatchResult) => void;
}

interface Progress {
  schema: number;
  highestCleared: number;
  endlessBest: number;
}

export class ImposterSession {
  game: ImposterGame;
  phase: Phase = "reveal";
  levelNum: number;
  attempt = 0;
  selectedVote: number | null = null;
  runoffCandidates: number[] | null = null;
  runoffSelection: number | null = null;
  revealWord = false;
  revealImposters = false;
  clueMessage = "";
  discussionLeftMs = 0;

  private progress: Progress;
  private recorded = false;
  private practice = false;
  private readonly events: ImposterSessionEvents;
  online: ImposterOnlineBridge | null = null;
  private onlineView: OnlineImposterState | null = null;
  private onlinePrivate: OnlineImposterSecret | null = null;

  constructor(events: ImposterSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelNum = resumeLevel(this.progress);
    this.game = createGame(levelConfig(this.levelNum), this.levelNum);
  }

  /* ------------------------------- progress ------------------------------- */

  get highestCleared(): number {
    return this.progress.highestCleared;
  }

  get bestLabel(): string {
    return bestLabel(this.progress);
  }

  get levelLabel(): string {
    return levelLabel(this.levelNum);
  }

  get level(): CampaignLevel {
    return this.game.level;
  }

  get human(): ImposterPlayer {
    return humanPlayer(this.game);
  }

  /* --------------------------------- online -------------------------------- */

  get onlineMode(): boolean {
    return this.online !== null;
  }

  get onlineSeat(): number {
    return this.online?.seat ?? 0;
  }

  get onlineState(): OnlineImposterState | null {
    return this.onlineView;
  }

  get onlineSecret(): OnlineImposterSecret | null {
    return this.onlinePrivate;
  }

  setOnline(bridge: ImposterOnlineBridge): void {
    this.online = bridge;
    this.events.onHud?.();
  }

  /** Host opens the online match; guests just wait for the published state. */
  startOnline(): void {
    if (!this.online?.isHost) return;
    this.online.start();
  }

  sendOnline(action: OnlineImposterAction): void {
    this.online?.send(action);
  }

  /** Public table state plus this seat's private payload, as published. */
  applyPublishedOnline(
    state: OnlineImposterState | null,
    secret: OnlineImposterSecret | null,
  ): void {
    this.onlineView = state;
    this.onlinePrivate = secret;
    this.events.onHud?.();
  }

  /* -------------------------------- lifecycle ----------------------------- */

  startClues(): void {
    if (this.phase !== "reveal") return;
    this.phase = "clue";
    this.game.clueRound = 1;
    this.game.clues = [];
    fillBotClues(this.game);
    this.clueMessage = "";
    this.emitChange();
  }

  humanCanClue(): boolean {
    const human = this.human;
    if (!human.alive) return false;
    return !this.game.clues.some((clue) => clue.playerId === 0 && clue.round === this.game.clueRound);
  }

  /** Returns false when the clue was rejected (see `clueMessage`). */
  giveClue(text: string, kind?: ClueKind): boolean {
    if (this.phase !== "clue") return false;
    const trimmed = text.trim();
    const problem = clueProblem(trimmed, this.game);
    if (problem) {
      this.clueMessage = problem;
      this.emitChange();
      return false;
    }
    const entryKind = kind ?? classifyClue(trimmed, this.game);
    addClue(this.game, { playerId: 0, kind: entryKind, text: trimmed });
    this.clueMessage = "";
    this.advanceClueRound();
    return true;
  }

  advanceClueRound(): void {
    if (this.phase !== "clue") return;
    if (this.game.clueRound < this.game.level.clueRounds) {
      this.game.clueRound += 1;
      fillBotClues(this.game);
      this.clueMessage = "";
      this.emitChange();
      return;
    }
    this.startDiscussion();
  }

  startDiscussion(): void {
    if (this.phase !== "clue") return;
    this.phase = "discussion";
    this.discussionLeftMs = this.game.level.mods.includes("noDiscussion")
      ? 0
      : this.game.level.discussionSec * 1000;
    this.emitChange();
  }

  /** Advances the discussion clock. Returns true when the visible second changed. */
  tick(deltaMs: number): boolean {
    if (this.phase !== "discussion" || this.discussionLeftMs <= 0) return false;
    const before = this.discussionLeftSec;
    this.discussionLeftMs = Math.max(0, this.discussionLeftMs - Math.max(0, deltaMs));
    if (this.discussionLeftMs <= 0) {
      this.openVote();
      return true;
    }
    return this.discussionLeftSec !== before;
  }

  get discussionLeftSec(): number {
    return Math.ceil(this.discussionLeftMs / 1000);
  }

  get discussionTotalMs(): number {
    return Math.max(1, this.game.level.discussionSec * 1000);
  }

  openVote(): void {
    if (this.phase !== "discussion") return;
    this.phase = "vote";
    this.selectedVote = null;
    this.emitChange();
  }

  votablePlayers(): ImposterPlayer[] {
    return this.game.players.filter((player) => player.alive && !player.human);
  }

  selectVote(id: number): void {
    if (this.phase === "vote") {
      if (!this.votablePlayers().some((player) => player.id === id)) return;
      this.selectedVote = id;
    } else if (this.phase === "runoff") {
      const candidates = this.runoffCandidates ?? [];
      if (!candidates.includes(id) || id === 0) return;
      this.runoffSelection = id;
    } else {
      return;
    }
    this.emitChange();
  }

  confirmVote(): void {
    if (this.phase !== "vote" || this.selectedVote === null) return;
    const target = this.game.players[this.selectedVote];
    if (!target || !target.alive || target.human) return;

    const scores = suspicionScores(this.game);
    const votes = collectBotVotes(this.game, scores);
    votes[0] = this.selectedVote;
    const alive = this.game.players.filter((player) => player.alive);
    const first = tallyVotes(votes, alive);
    if (first.tied.length === 1) {
      this.resolveAndContinue(first.tied[0] ?? 0);
      return;
    }
    this.runoffCandidates = first.tied;
    this.runoffSelection = null;
    this.phase = "runoff";
    this.emitChange();
  }

  confirmRunoff(): void {
    if (this.phase !== "runoff") return;
    const candidates = this.runoffCandidates ?? [];
    const votable = candidates.filter((id) => id !== 0);
    if (votable.length && this.runoffSelection === null) return;

    const scores = suspicionScores(this.game);
    const alive = this.game.players.filter((player) => player.alive);
    const second = tallyVotes(runoffVotes(this.game, candidates, this.runoffSelection, scores), alive);
    if (second.tied.length === 1) {
      this.resolveAndContinue(second.tied[0] ?? 0);
      return;
    }
    this.game.outcome = "imposters";
    this.game.winReason = "doubleTie";
    this.finishMatch();
  }

  submitGuess(text: string): boolean {
    if (this.phase !== "guess") return false;
    const trimmed = text.trim();
    if (!trimmed) return false;
    submitHumanGuess(this.game, trimmed);
    if (this.game.outcome) {
      this.finishMatch();
      return true;
    }
    if (!this.human.alive) {
      autoPlayBots(this.game);
      this.finishMatch();
      return true;
    }
    this.startNextClueRound();
    return true;
  }

  nextLevel(): void {
    this.levelNum = Math.max(1, this.levelNum + 1);
    this.attempt = 0;
    this.beginMatch();
    this.emitChange();
  }

  /** Loads any level for practice; the match never records progress. */
  cheatJump(index: number): void {
    this.levelNum = Math.max(1, Math.floor(index));
    this.attempt = 0;
    this.beginMatch();
    this.practice = true;
    this.emitChange();
  }

  retryLevel(): void {
    this.attempt += 1;
    this.beginMatch();
    this.emitChange();
  }

  restart(): void {
    this.retryLevel();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.onlineMode) return;
    this.progress = defaultProgress();
    saveProgress(this.progress);
    this.levelNum = 1;
    this.attempt = 0;
    this.beginMatch();
    this.emitChange();
  }

  /* --------------------------------- cheats ------------------------------- */

  applyCheat(id: CheatId): void {
    if (id === "word") {
      this.game.cheated = true;
      this.revealWord = !this.revealWord;
      this.emitChange();
      return;
    }
    if (id === "imposters") {
      this.game.cheated = true;
      this.revealImposters = !this.revealImposters;
      this.emitChange();
      return;
    }
    this.game.cheated = true;
    this.game.outcome = id === "crew" ? "crew" : "imposters";
    this.game.winReason = "cheat";
    this.finishMatch();
  }

  /* --------------------------------- result ------------------------------- */

  currentResult(): MatchResult | null {
    if (this.phase !== "result") return null;
    return {
      level: this.levelNum,
      won: humanWon(this.game),
      cheated: this.game.cheated || this.practice,
      outcome: this.game.outcome ?? "imposters",
      reason: this.game.winReason,
    };
  }

  /* -------------------------------- internals ----------------------------- */

  private beginMatch(): void {
    this.recorded = false;
    this.practice = false;
    this.revealWord = false;
    this.revealImposters = false;
    this.selectedVote = null;
    this.runoffCandidates = null;
    this.runoffSelection = null;
    this.clueMessage = "";
    this.discussionLeftMs = 0;
    this.phase = "reveal";
    const level = levelConfig(this.levelNum);
    this.game = createGame(level, level.id + this.attempt * 104729);
  }

  private resolveAndContinue(id: number): void {
    const result = resolveEjection(this.game, id);
    if (!result) return;
    if (result.needsGuess) {
      this.phase = "guess";
      this.emitChange();
      return;
    }
    if (this.game.outcome) {
      this.finishMatch();
      return;
    }
    this.startNextClueRound();
  }

  private startNextClueRound(): void {
    this.phase = "clue";
    this.game.clueRound = 1;
    this.game.clues = [];
    fillBotClues(this.game);
    this.clueMessage = "";
    this.emitChange();
  }

  private finishMatch(): void {
    if (this.phase === "result") return;
    this.phase = "result";
    if (humanWon(this.game) && !this.game.cheated && !this.practice && !this.recorded) {
      this.recorded = true;
      this.recordClear(this.levelNum);
    }
    this.events.onHud?.();
    this.events.onChange?.();
    const result = this.currentResult();
    if (result) this.events.onResult?.(result);
  }

  private recordClear(level: number): void {
    if (level <= CAMPAIGN_LEVELS) {
      this.progress.highestCleared = Math.max(this.progress.highestCleared, level);
    } else {
      this.progress.highestCleared = CAMPAIGN_LEVELS;
      this.progress.endlessBest = Math.max(this.progress.endlessBest, level);
    }
    saveProgress(this.progress);
  }

  private emitChange(): void {
    this.events.onHud?.();
    this.events.onChange?.();
  }
}

function defaultProgress(): Progress {
  return { schema: SCHEMA, highestCleared: 0, endlessBest: CAMPAIGN_LEVELS };
}

function resumeLevel(progress: Progress): number {
  if (progress.highestCleared >= CAMPAIGN_LEVELS) {
    return Math.max(CAMPAIGN_LEVELS + 1, progress.endlessBest);
  }
  return Math.max(1, Math.min(CAMPAIGN_LEVELS, progress.highestCleared + 1));
}

function bestLabel(progress: Progress): string {
  if (progress.highestCleared >= CAMPAIGN_LEVELS) {
    return `100+${Math.max(0, progress.endlessBest - CAMPAIGN_LEVELS)}`;
  }
  return String(progress.highestCleared);
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (raw && raw.schema === SCHEMA) {
      return {
        schema: SCHEMA,
        highestCleared: Math.max(0, Math.min(CAMPAIGN_LEVELS, Math.floor(Number(raw.highestCleared) || 0))),
        endlessBest: Math.max(CAMPAIGN_LEVELS, Math.floor(Number(raw.endlessBest) || 0)),
      };
    }
  } catch {
    /* storage can be unavailable */
  }
  return defaultProgress();
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
