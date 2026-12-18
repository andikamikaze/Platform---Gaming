/*
 * Balloon Pop campaign session: current turn, score, lives, cheats and
 * progress. Rules live in logic.ts; this file is the play session around them.
 */
import {
  type Balloon,
  type PopOutcome,
  type TurnState,
  createTurn,
  findHint,
  highestActive,
  popBalloon,
  tickTurn,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.balloon-pop";
const SCHEMA = 1;

export interface BalloonPopProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
  seenHelp: boolean;
}

export interface LevelResult {
  level: number;
  won: boolean;
  score: number;
  targetScore: number;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface BalloonPopEvents {
  onHud?: () => void;
  onResult?: (result: LevelResult) => void;
}

/** "12/100" inside the campaign, "101+" after it. */
export function levelLabel(index: number): string {
  return index <= CAMPAIGN_LEVELS ? `${index}/${CAMPAIGN_LEVELS}` : `${index}+`;
}

export class BalloonPopSession {
  levelIndex = 1;
  turn: TurnState;
  auto = false;
  reveal = false;
  cheated = false;

  private progress: BalloonPopProgress;
  private readonly events: BalloonPopEvents;
  private lastAutoAt = Number.NEGATIVE_INFINITY;
  private resultSent = false;

  constructor(events: BalloonPopEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.turn = createTurn(levelConfig(this.levelIndex), this.levelIndex);
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get seenHelp(): boolean {
    return this.progress.seenHelp;
  }

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress.seenHelp = true;
    saveProgress(this.progress);
  }

  load(index: number): void {
    this.levelIndex = Math.max(1, Math.min(9999, Math.floor(index)));
    this.turn = createTurn(levelConfig(this.levelIndex), this.levelIndex);
    this.cheated = false;
    this.lastAutoAt = Number.NEGATIVE_INFINITY;
    this.resultSent = false;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.load(index);
    this.cheated = true;
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.auto = false;
    this.reveal = false;
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  tick(elapsed: number): void {
    tickTurn(this.turn, elapsed);
    if (this.turn.status !== "playing") this.finish();
  }

  pop(id: number, elapsed: number): PopOutcome {
    const outcome = popBalloon(this.turn, id, elapsed);
    if (!outcome.ok) return outcome;
    this.events.onHud?.();
    if (this.turn.status !== "playing") this.finish();
    return outcome;
  }

  /** Lane key / lane pad: pops the highest balloon in that lane. */
  popLane(lane: number, elapsed: number): PopOutcome | null {
    const target = highestActive(this.turn, elapsed, lane);
    if (!target) return null;
    return this.pop(target.id, elapsed);
  }

  hint(elapsed: number): Balloon | null {
    return findHint(this.turn, elapsed);
  }

  autoStep(elapsed: number): void {
    if (!this.auto || this.turn.status !== "playing") return;
    if (elapsed - this.lastAutoAt < 420) return;
    const target = findHint(this.turn, elapsed);
    if (!target) return;
    this.lastAutoAt = elapsed;
    this.pop(target.id, elapsed);
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleAuto(): void {
    this.auto = !this.auto;
  }

  toggleReveal(): void {
    this.reveal = !this.reveal;
  }

  toggleShield(): void {
    if (this.turn.status !== "playing") return;
    this.cheated = true;
    this.turn.shield = !this.turn.shield;
    this.events.onHud?.();
  }

  addScore(points = 5): void {
    if (this.turn.status !== "playing") return;
    this.cheated = true;
    this.turn.score += points;
    tickTurn(this.turn, this.turn.elapsed);
    this.events.onHud?.();
    if (this.turn.status !== "playing") this.finish();
  }

  addLife(): void {
    if (this.turn.status !== "playing") return;
    this.cheated = true;
    this.turn.lives = Math.min(5, this.turn.lives + 1);
    this.events.onHud?.();
  }

  addTime(ms = 10_000): void {
    if (this.turn.status !== "playing") return;
    this.cheated = true;
    this.turn.turnMs += ms;
    this.events.onHud?.();
  }

  /* -------------------------------- internal ------------------------------- */

  private finish(): void {
    if (this.resultSent) return;
    this.resultSent = true;
    const won = this.turn.status === "won";
    if (!this.cheated) {
      if (this.turn.score > this.progress.bestScore) this.progress.bestScore = this.turn.score;
      if (won) {
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(9999, this.levelIndex + 1));
      }
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won,
      score: this.turn.score,
      targetScore: this.turn.targetScore,
      cheated: this.cheated,
      campaignComplete: won && this.levelIndex >= CAMPAIGN_LEVELS,
    });
  }
}

function freshProgress(): BalloonPopProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, seenHelp: false };
}

function loadProgress(): BalloonPopProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<BalloonPopProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(9999, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: BalloonPopProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
