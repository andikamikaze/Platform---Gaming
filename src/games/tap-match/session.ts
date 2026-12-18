import {
  GROUP_MIN,
  SIZE,
  type Cell,
  type Tiles,
  allGroups,
  boardFromFlat,
  chooseBotTap,
  collapse,
  findGroup,
  hasMove,
  reshuffleBoard,
} from "./logic";
import { CAMPAIGN_LEVELS, type TapMatchLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.tap-match";
const SCHEMA = 1;

export type Seat = 0 | 1;

export interface ClearEvent {
  t: "clear";
  seat: Seat;
  n: number;
  pts: number;
  cx: number;
  cy: number;
  shuffled: boolean;
}

export interface CheatEvent {
  t: "cheat";
  text: string;
}

export type MatchEvent = ClearEvent | CheatEvent;

export interface MatchResult {
  level: number;
  /** 0 player, 1 bot, -1 draw. */
  winner: number;
  won: boolean;
  scores: [number, number];
  target: number;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface TapMatchProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

export interface TapMatchEvents {
  onHud?: () => void;
  onResult?: (result: MatchResult) => void;
}

/** Campaign state for one Tap Match level: board, duel scores, moves, cheats. */
export class TapMatchSession {
  levelIndex = 1;
  level: TapMatchLevel;
  board: Tiles = [];
  scores: [number, number] = [0, 0];
  movesLeft: [number, number] = [0, 0];
  turn: Seat = 0;
  phase: "playing" | "over" = "playing";
  winner: number | null = null;
  cheated = false;
  seq = 0;
  lastEvent: MatchEvent | null = null;

  private rng = 0;
  private nextId = SIZE * SIZE + 1;
  private progress: TapMatchProgress;
  private readonly events: TapMatchEvents;

  constructor(events: TapMatchEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get target(): number {
    return this.level.target;
  }

  get colors(): number {
    return this.level.colors;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlockedLevel(): number {
    return this.progress.unlocked;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    const state = boardFromFlat(this.level.grid, this.level.seed, this.level.nextId);
    this.board = state.tiles;
    this.rng = state.rng;
    this.nextId = state.nextId;
    this.scores = [0, 0];
    this.movesLeft = [this.level.moves, this.level.moves];
    // The player always opens so the bot cannot finish before the first tap.
    this.turn = 0;
    this.phase = "playing";
    this.winner = null;
    this.cheated = false;
    this.seq = 0;
    this.lastEvent = null;
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.cheated = true;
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

  playerTap(r: number, c: number): boolean {
    return this.tapAs(0, r, c);
  }

  botTap(): boolean {
    if (this.phase !== "playing" || this.turn !== 1) return false;
    const choice = chooseBotTap(this.board, this.rng);
    if (!choice) return false;
    this.rng = choice.rng;
    return this.tapAs(1, choice.cell[0], choice.cell[1]);
  }

  hintGroup(): Cell[] {
    if (this.phase !== "playing") return [];
    return allGroups(this.board)[0] ?? [];
  }

  addPoints(amount = 150): void {
    if (this.phase !== "playing") return;
    this.scores[0] += amount;
    this.markCheat(`+${amount} points`);
    if (this.scores[0] >= this.level.target) this.finish(0);
    else this.events.onHud?.();
  }

  addMoves(amount = 3): void {
    if (this.phase !== "playing") return;
    this.movesLeft[0] += amount;
    this.markCheat(`+${amount} moves`);
    this.events.onHud?.();
  }

  shuffleCheat(): void {
    if (this.phase !== "playing") return;
    this.reshuffle();
    this.markCheat("board shuffled");
    this.events.onHud?.();
  }

  paintCheat(): void {
    if (this.phase !== "playing") return;
    for (const row of this.board) for (const tile of row) tile.k %= 2;
    if (!hasMove(this.board)) this.reshuffle();
    this.markCheat("colors trimmed to 2");
    this.events.onHud?.();
  }

  skipBotCheat(): boolean {
    if (this.phase !== "playing" || this.turn !== 1 || this.movesLeft[0] <= 0) return false;
    this.turn = 0;
    this.markCheat("bot turn skipped");
    this.events.onHud?.();
    return true;
  }

  winCheat(): void {
    if (this.phase !== "playing") return;
    this.markCheat("instant win");
    this.finish(0);
  }

  private tapAs(seat: Seat, r: number, c: number): boolean {
    if (this.phase !== "playing" || this.turn !== seat) return false;
    if (this.movesLeft[seat] <= 0) return false;
    const group = findGroup(this.board, r, c);
    if (group.length < GROUP_MIN) return false;

    let sumR = 0;
    let sumC = 0;
    for (const [gr, gc] of group) {
      sumR += gr;
      sumC += gc;
    }

    const result = collapse({ tiles: this.board, rng: this.rng, nextId: this.nextId }, group, this.level.colors);
    this.board = result.state.tiles;
    this.rng = result.state.rng;
    this.nextId = result.state.nextId;
    this.scores[seat] += result.points;
    this.movesLeft[seat] -= 1;
    this.seq += 1;

    let shuffled = false;
    if (!hasMove(this.board)) {
      this.reshuffle();
      shuffled = true;
    }

    this.lastEvent = {
      t: "clear",
      seat,
      n: group.length,
      pts: result.points,
      cx: sumC / group.length,
      cy: sumR / group.length,
      shuffled,
    };

    if (this.scores[seat] >= this.level.target) {
      this.finish(seat);
    } else if (this.movesLeft[0] + this.movesLeft[1] <= 0) {
      this.finish(this.scores[0] === this.scores[1] ? -1 : this.scores[0] > this.scores[1] ? 0 : 1);
    } else {
      const other: Seat = seat === 0 ? 1 : 0;
      this.turn = this.movesLeft[other] > 0 ? other : seat;
      this.events.onHud?.();
    }
    return true;
  }

  private reshuffle(): void {
    const state = reshuffleBoard({ tiles: this.board, rng: this.rng, nextId: this.nextId }, this.level.colors);
    this.board = state.tiles;
    this.rng = state.rng;
    this.nextId = state.nextId;
  }

  private markCheat(label: string): void {
    this.cheated = true;
    this.seq += 1;
    this.lastEvent = { t: "cheat", text: `Cheat: ${label}` };
  }

  private finish(winner: number): void {
    this.phase = "over";
    this.winner = winner;
    const campaignComplete = winner === 0 && !this.cheated && this.levelIndex >= CAMPAIGN_LEVELS;
    if (winner === 0 && !this.cheated) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      this.progress.bestScore = Math.max(this.progress.bestScore, this.scores[0]);
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      winner,
      won: winner === 0,
      scores: [this.scores[0], this.scores[1]],
      target: this.level.target,
      cheated: this.cheated,
      campaignComplete,
    });
  }
}

function freshProgress(): TapMatchProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 1, bestScore: 0 };
}

function loadProgress(): TapMatchProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<TapMatchProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestLevel: Math.max(1, Math.floor(Number(raw.bestLevel) || 1)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: TapMatchProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
