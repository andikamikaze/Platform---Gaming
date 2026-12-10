/*
 * Rock Paper Scissors campaign session: duel scores, round flow, cheats and
 * saved progress. Rules and the machine brain live in logic.ts; this file is
 * the playable state around them. No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy rpsCampaign_v1 key is
 * intentionally ignored.
 */
import {
  type Move,
  type PlayerCounts,
  COUNTER,
  LOSER,
  MOVES,
  aiMoveFromPattern,
  judge,
} from "./logic";
import { CAMPAIGN_LEVELS, type RpsLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.rock-paper-scissors";
const SCHEMA = 1;

export type RpsCheat = "rig" | "reveal" | "fast";

export interface RpsOutcome {
  player: Move;
  ai: Move;
  /** 1 player wins the round, -1 machine wins, 0 tie. */
  result: -1 | 0 | 1;
  you: number;
  foe: number;
  finished: boolean;
  won: boolean;
}

export interface RpsResult {
  level: number;
  name: string;
  won: boolean;
  you: number;
  foe: number;
  target: number;
  rounds: number;
  cheated: boolean;
  campaignComplete: boolean;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
  wins: number;
  losses: number;
}

export interface RpsEvents {
  onHud?: () => void;
  onResult?: (result: RpsResult) => void;
}

export type RpsPhase = "ready" | "counting" | "resolved" | "over";

export class RpsSession {
  levelIndex = 1;
  level: RpsLevel;
  you = 0;
  foe = 0;
  roundNo = 1;
  roundsPlayed = 0;
  phase: RpsPhase = "ready";
  pending: Move | null = null;
  plannedAi: Move | null = null;
  lastPlayer: Move | null = null;
  playerCounts: PlayerCounts = { rock: 0, paper: 0, scissors: 0 };
  cheats: Record<RpsCheat, boolean> = { rig: false, reveal: false, fast: false };
  cheated = false;
  lastOutcome: RpsOutcome | null = null;

  private progress: Progress;
  private readonly events: RpsEvents;

  constructor(events: RpsEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    // setup() never emits: the scene is not assigned yet.
    this.setup(this.progress.unlocked);
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLabel(): string {
    return this.progress.bestLevel > 0 ? String(this.progress.bestLevel) : "\u2014";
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

  get canThrow(): boolean {
    return this.phase === "ready";
  }

  /* -------------------------------- lifecycle ------------------------------ */

  restart(): void {
    this.setup(this.levelIndex);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  previous(): void {
    this.load(Math.max(1, this.levelIndex - 1));
  }

  load(index: number): void {
    this.setup(index);
    this.events.onHud?.();
  }

  private setup(index: number): void {
    const requested = Math.max(1, Math.floor(index));
    this.levelIndex = Math.min(requested, this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    this.you = 0;
    this.foe = 0;
    this.roundNo = 1;
    this.roundsPlayed = 0;
    this.playerCounts = { rock: 0, paper: 0, scissors: 0 };
    this.lastPlayer = null;
    this.pending = null;
    this.phase = "ready";
    this.cheated = false;
    this.lastOutcome = null;
    this.planAi();
  }

  /* -------------------------------- gameplay ------------------------------- */

  peekAi(): Move | null {
    if (this.phase !== "ready" && this.phase !== "counting") return null;
    return this.plannedAi;
  }

  /** Locks in the player's throw; the scene runs the countdown, then resolves. */
  throwMove(move: Move): boolean {
    if (this.phase !== "ready" || !MOVES.includes(move)) return false;
    this.pending = move;
    this.phase = "counting";
    return true;
  }

  /** Reveals both throws, scores the round and reports the outcome. */
  resolveRound(): RpsOutcome | null {
    if (this.phase !== "counting" || !this.pending) return null;
    const player = this.pending;
    const ai = this.machineMove();
    this.pending = null;
    this.playerCounts[player] += 1;
    this.lastPlayer = player;
    this.roundsPlayed += 1;

    const result = judge(player, ai);
    if (result === 1) this.you += 1;
    else if (result === -1) this.foe += 1;

    const finished = this.you >= this.level.target || this.foe >= this.level.target;
    const won = this.you >= this.level.target;
    const outcome: RpsOutcome = {
      player,
      ai,
      result,
      you: this.you,
      foe: this.foe,
      finished,
      won,
    };
    this.lastOutcome = outcome;

    if (finished) {
      this.phase = "over";
      this.finish(won);
    } else {
      this.phase = "resolved";
      this.events.onHud?.();
    }
    return outcome;
  }

  /** Starts the next round after the reveal delay. */
  startNextRound(): void {
    if (this.phase !== "resolved") return;
    this.roundNo += 1;
    this.phase = "ready";
    this.planAi();
    this.events.onHud?.();
  }

  /* --------------------------------- cheats -------------------------------- */

  toggleCheat(name: RpsCheat): boolean {
    this.cheats[name] = !this.cheats[name];
    if (this.cheats[name]) this.cheated = true;
    this.events.onHud?.();
    return this.cheats[name];
  }

  /** Cheat: finish the level as a win immediately (legacy behaviour). */
  winCheat(): void {
    if (this.phase === "over") return;
    this.cheated = true;
    this.you = this.level.target;
    this.foe = Math.min(this.foe, Math.max(0, this.level.target - 1));
    this.pending = null;
    this.plannedAi = null;
    this.phase = "over";
    this.finish(true);
  }

  /* -------------------------------- internals ------------------------------ */

  private context(): {
    levelNum: number;
    round: number;
    youWins: number;
    foeWins: number;
    lastPlayer: Move | null;
    playerCounts: PlayerCounts;
  } {
    return {
      levelNum: this.levelIndex,
      round: this.roundsPlayed,
      youWins: this.you,
      foeWins: this.foe,
      lastPlayer: this.lastPlayer,
      playerCounts: { ...this.playerCounts },
    };
  }

  private planAi(): void {
    this.plannedAi = aiMoveFromPattern(this.level.pattern, this.context());
  }

  /** Consumes the pre-planned throw so a revealed tell matches the reveal. */
  private machineMove(): Move {
    const planned =
      this.plannedAi ??
      aiMoveFromPattern(this.level.pattern, this.context());
    this.plannedAi = null;
    if (this.cheats.rig && this.pending) return LOSER[this.pending];
    return planned;
  }

  private finish(won: boolean): void {
    if (won) {
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(9999, this.levelIndex + 1),
      );
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.wins += 1;
    } else {
      this.progress.losses += 1;
    }
    this.progress.bestScore = Math.max(this.progress.bestScore, this.you);
    saveProgress(this.progress);

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      you: this.you,
      foe: this.foe,
      target: this.level.target,
      rounds: this.roundNo,
      cheated: this.cheated,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
    });
  }
}

/** The hint recommends the throw that beats the machine's planned move. */
export function hintFor(ai: Move | null): Move | null {
  return ai ? COUNTER[ai] : null;
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0, wins: 0, losses: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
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
