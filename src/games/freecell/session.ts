/*
 * FreeCell session - owns the current deal, move bookkeeping and the
 * campaign progress stored under the new `gamespace.v2.freecell` namespace.
 * No DOM, no Phaser, no callbacks: the scene renders from `snapshot()`.
 */
import {
  applyMove,
  autoHome,
  cardsAt,
  destOk,
  findHint,
  fitFound,
  foundTotal,
  freshPlayer,
  instantWin,
  isStuck,
  isWon,
  moveLimit,
  pullNext,
  type FreeCellPlayer,
  type HintMove,
  type MoveSource,
  type MoveTarget,
} from "./logic";
import { CAMPAIGN_LEVELS, dealForLevel } from "./levels";

export type FreeCellPhase = "play" | "over";
/** 0 = player cleared the board, 1 = no legal move left. */
export type FreeCellWinner = 0 | 1 | null;

export interface FreeCellSnapshot {
  level: number;
  deal: number;
  endless: boolean;
  phase: FreeCellPhase;
  winner: FreeCellWinner;
  reason: string;
  moves: number;
  home: number;
  best: number | null;
  cheated: boolean;
}

export interface MoveFeedback {
  ok: boolean;
  message?: string;
}

export interface FreeCellProgress {
  schema: number;
  unlocked: number;
  current: number;
  /** Fewest moves per Microsoft deal number. */
  best: Record<string, number>;
}

export const PROGRESS_KEY = "gamespace.v2.freecell";
export const PROGRESS_SCHEMA = 1;

export function freshProgress(): FreeCellProgress {
  return { schema: PROGRESS_SCHEMA, unlocked: 1, current: 1, best: {} };
}

function clampLevel(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.floor(value));
}

function readProgress(): FreeCellProgress {
  try {
    const raw = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? "null") as Partial<FreeCellProgress> | null;
    if (!raw || raw.schema !== PROGRESS_SCHEMA) return freshProgress();
    const unlocked = clampLevel(Number(raw.unlocked) || 1);
    const current = Math.max(1, Math.min(unlocked, clampLevel(Number(raw.current) || unlocked)));
    const best: Record<string, number> = {};
    if (raw.best && typeof raw.best === "object") {
      for (const [key, value] of Object.entries(raw.best)) {
        const moves = Math.floor(Number(value));
        if (Number.isFinite(moves) && moves > 0) best[key] = moves;
      }
    }
    return { schema: PROGRESS_SCHEMA, unlocked, current, best };
  } catch {
    return freshProgress();
  }
}

export class FreeCellSession {
  private progress: FreeCellProgress;
  private levelNumber: number;
  private dealNumber: number;
  private playerState: FreeCellPlayer;
  private phase: FreeCellPhase = "play";
  private winner: FreeCellWinner = null;
  private reason = "";
  private practice = false;

  constructor(level?: number) {
    this.progress = readProgress();
    this.levelNumber = clampLevel(level ?? this.progress.current);
    this.dealNumber = dealForLevel(this.levelNumber);
    this.playerState = freshPlayer(this.dealNumber);
  }

  get player(): FreeCellPlayer {
    return this.playerState;
  }

  get level(): number {
    return this.levelNumber;
  }

  get deal(): number {
    return this.dealNumber;
  }

  get currentPhase(): FreeCellPhase {
    return this.phase;
  }

  get currentWinner(): FreeCellWinner {
    return this.winner;
  }

  get endless(): boolean {
    return this.levelNumber > CAMPAIGN_LEVELS;
  }

  get progressState(): FreeCellProgress {
    return this.progress;
  }

  bestForCurrentDeal(): number | null {
    return this.progress.best[String(this.dealNumber)] ?? null;
  }

  snapshot(): FreeCellSnapshot {
    return {
      level: this.levelNumber,
      deal: this.dealNumber,
      endless: this.endless,
      phase: this.phase,
      winner: this.winner,
      reason: this.reason,
      moves: this.playerState.moves,
      home: foundTotal(this.playerState),
      best: this.bestForCurrentDeal(),
      cheated: this.playerState.cheated,
    };
  }

  /** Replays the current level with the same deal. */
  restart(): void {
    this.startLevel(this.levelNumber);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    this.practice = false;
    this.save();
    this.startLevel(1);
  }

  /** Advances to the next level (endless after 100). */
  next(): void {
    this.startLevel(this.levelNumber + 1);
  }

  /** Loads any level for practice; results never change saved progress. */
  cheatJump(level: number): void {
    this.practice = true;
    this.startLevel(level);
  }

  private startLevel(level: number): void {
    this.levelNumber = clampLevel(level);
    this.dealNumber = dealForLevel(this.levelNumber);
    this.playerState = freshPlayer(this.dealNumber);
    this.phase = "play";
    this.winner = null;
    this.reason = "";
    if (this.practice) {
      this.playerState.cheated = true;
      return;
    }
    this.progress.current = this.levelNumber;
    this.save();
  }

  tryMove(from: MoveSource, to: MoveTarget, wild = false): MoveFeedback {
    if (this.phase !== "play") return { ok: false };
    const cards = cardsAt(this.playerState, from, wild);
    if (!cards) return { ok: false, message: "A run must descend in alternating colors." };
    if (!destOk(this.playerState, from, cards, to, wild)) {
      if (to.zone === "cell" && cards.length > 1) {
        return { ok: false, message: "A free cell holds a single card." };
      }
      if (to.zone === "found") {
        return { ok: false, message: "Foundations build up by suit from the Ace." };
      }
      if (to.zone === "col" && !wild && cards.length > moveLimit(this.playerState, to.col)) {
        return { ok: false, message: `You can move at most ${moveLimit(this.playerState, to.col)} card(s) right now.` };
      }
      return { ok: false, message: "That spot does not accept these cards." };
    }
    applyMove(this.playerState, { from, to, wild });
    this.settle();
    return { ok: true };
  }

  sendHome(from: MoveSource): MoveFeedback {
    if (this.phase !== "play") return { ok: false };
    const cards = cardsAt(this.playerState, from, false);
    if (!cards || cards.length !== 1) {
      return { ok: false, message: "Only a single top card can go home." };
    }
    const head = cards[0];
    if (!head) return { ok: false };
    const slot = fitFound(this.playerState, head);
    if (slot < 0) return { ok: false, message: "That card cannot go home yet." };
    applyMove(this.playerState, { from, to: { zone: "found", fi: slot } });
    this.settle();
    return { ok: true };
  }

  runAutoHome(): number {
    if (this.phase !== "play") return 0;
    const moved = autoHome(this.playerState);
    if (moved) this.settle();
    return moved;
  }

  runPullNext(): number {
    if (this.phase !== "play") return 0;
    const moved = pullNext(this.playerState);
    if (moved) this.settle();
    return moved;
  }

  runInstantWin(): void {
    if (this.phase !== "play") return;
    instantWin(this.playerState);
    this.settle();
  }

  hint(): HintMove | null {
    if (this.phase !== "play") return null;
    return findHint(this.playerState);
  }

  private settle(): void {
    if (isWon(this.playerState)) {
      this.phase = "over";
      this.winner = 0;
      this.reason = "All 52 cards are home.";
      this.recordWin();
      return;
    }
    this.playerState.stuck = isStuck(this.playerState);
    if (this.playerState.stuck) {
      this.phase = "over";
      this.winner = 1;
      this.reason = "No legal move remains.";
    }
  }

  private recordWin(): void {
    if (this.practice) return;
    const nextLevel = this.levelNumber + 1;
    if (nextLevel > this.progress.unlocked) this.progress.unlocked = nextLevel;
    this.progress.current = nextLevel;
    if (!this.playerState.cheated) {
      const key = String(this.dealNumber);
      const previous = this.progress.best[key];
      if (previous === undefined || this.playerState.moves < previous) {
        this.progress.best[key] = this.playerState.moves;
      }
    }
    this.save();
  }

  private save(): void {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(this.progress));
    } catch {
      /* storage unavailable (private mode, tests) - progress stays in memory */
    }
  }
}
