/*
 * Mahjong campaign state: board, timer, score, hints, cheats and progress.
 * Rules and dealing live in logic.ts; this file is the play session around
 * them. Progress uses the gamespace.v2 namespace (legacy keys are ignored).
 */
import {
  allPairs,
  dealBoard,
  findPair,
  hintPair,
  isFree,
  pairValue,
  repackLayout,
  reshuffleTiles,
  type MahjongTile,
} from "./logic";
import { CAMPAIGN_LEVELS, type MahjongLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.mahjong";
const SCHEMA = 1;
const START_HINTS = 3;
const START_SHUFFLES = 2;

interface Progress {
  schema: number;
  unlocked: number;
  bestScore: number;
  bestLevel: number;
}

export interface WinResult {
  level: number;
  name: string;
  won: boolean;
  score: number;
  moves: number;
  timeSec: number;
  best: boolean;
  cheated: boolean;
}

export interface MahjongEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
}

export type PickOutcome =
  | { type: "ignored" }
  | { type: "blocked"; id: string }
  | { type: "select"; id: string }
  | { type: "deselect"; id: string }
  | { type: "miss"; ids: [string, string] }
  | {
      type: "match";
      ids: [string, string];
      value: number;
      rescued: boolean;
      repacked: boolean;
    };

export function formatTime(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `E${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}

export class MahjongSession {
  levelIndex = 1;
  level: MahjongLevel = levelConfig(1);
  tiles: MahjongTile[] = [];
  selectedId: string | null = null;
  score = 0;
  moves = 0;
  hintsLeft = START_HINTS;
  shufflesLeft = START_SHUFFLES;
  cheats: { infinite: boolean; reveal: boolean } = { infinite: false, reveal: false };
  cheated = false;
  over = false;
  won = false;

  private progress: Progress;
  private dealAttempt = 0;
  private rescueAttempt = 0;
  private startedAt = 0;
  private elapsedMs = 0;
  private pausedAt: number | null = null;
  private lastTimeSec = -1;
  private readonly events: MahjongEvents;
  private readonly now: () => number;

  constructor(events: MahjongEvents = {}, now: () => number = () => performance.now()) {
    this.events = events;
    this.now = now;
    this.progress = loadProgress();
    this.load(this.progress.unlocked);
  }

  get timeSec(): number {
    return Math.floor(this.elapsedMs / 1000);
  }

  get best(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get pairs(): number {
    return allPairs(this.tiles).length;
  }

  get selected(): MahjongTile | null {
    return this.tiles.find((tile) => tile.id === this.selectedId) ?? null;
  }

  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.dealAttempt = 0;
    this.startBoard();
    this.resetClock();
  }

  restart(): void {
    this.dealAttempt += 1;
    this.startBoard();
    this.resetClock();
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.load(index);
    this.cheated = true;
    this.events.onHud?.();
  }

  tick(): void {
    if (this.over || this.pausedAt !== null) return;
    this.elapsedMs = this.now() - this.startedAt;
    const seconds = this.timeSec;
    if (seconds !== this.lastTimeSec) {
      this.lastTimeSec = seconds;
      this.events.onHud?.();
    }
  }

  /** Idempotent freeze used by pause and by open dialogs. */
  pause(frozen: boolean): void {
    const time = this.now();
    if (frozen) {
      if (this.pausedAt !== null) return;
      this.pausedAt = time;
      this.elapsedMs = time - this.startedAt;
      return;
    }
    if (this.pausedAt === null) return;
    this.startedAt += time - this.pausedAt;
    this.pausedAt = null;
  }

  pick(id: string): PickOutcome {
    if (this.over) return { type: "ignored" };
    const index = this.tiles.findIndex((tile) => tile.id === id);
    if (index < 0) return { type: "ignored" };
    if (!isFree(this.tiles, index)) return { type: "blocked", id };

    if (this.selectedId === id) {
      this.selectedId = null;
      this.events.onHud?.();
      return { type: "deselect", id };
    }
    if (this.selectedId === null) {
      this.selectedId = id;
      this.events.onHud?.();
      return { type: "select", id };
    }

    const selectedId = this.selectedId;
    const selectedIndex = this.tiles.findIndex((tile) => tile.id === selectedId);
    const selectedTile = this.tiles[selectedIndex];
    const tile = this.tiles[index];
    if (selectedTile && tile && selectedTile.sym === tile.sym && isFree(this.tiles, selectedIndex)) {
      const value = pairValue(tile.sym);
      this.tiles = this.tiles.filter((entry) => entry.id !== selectedId && entry.id !== id);
      this.score += value;
      this.moves += 1;
      this.selectedId = null;
      const rescue = this.rescue();
      this.events.onHud?.();
      return {
        type: "match",
        ids: [selectedId, id],
        value,
        rescued: rescue === "shuffle" || rescue === "repack",
        repacked: rescue === "repack",
      };
    }

    this.selectedId = null;
    this.moves += 1;
    this.events.onHud?.();
    return { type: "miss", ids: [selectedId, id] };
  }

  hint(): string[] | null {
    if (this.over) return null;
    if (!this.cheats.infinite && this.hintsLeft <= 0) return null;
    const pair = hintPair(this.tiles, this.selectedId);
    if (!pair) return null;
    if (!this.cheats.infinite) this.hintsLeft -= 1;
    this.events.onHud?.();
    return pair.map((index) => this.tiles[index]?.id).filter((id): id is string => Boolean(id));
  }

  shuffle(): boolean {
    if (this.over || this.tiles.length < 2) return false;
    if (!this.cheats.infinite && this.shufflesLeft <= 0) return false;
    this.rescueAttempt += 1;
    const next = reshuffleTiles(this.tiles, this.seed());
    if (!next) return false;
    if (!this.cheats.infinite) this.shufflesLeft -= 1;
    this.tiles = next;
    this.selectedId = null;
    this.events.onHud?.();
    return true;
  }

  toggleInfinite(): boolean {
    this.cheats.infinite = !this.cheats.infinite;
    if (this.cheats.infinite) this.cheated = true;
    this.events.onHud?.();
    return this.cheats.infinite;
  }

  toggleReveal(): boolean {
    this.cheats.reveal = !this.cheats.reveal;
    if (this.cheats.reveal) this.cheated = true;
    this.events.onHud?.();
    return this.cheats.reveal;
  }

  /** Cheat: clear the whole board and score the remaining pairs. */
  sweep(): boolean {
    if (this.over || this.tiles.length === 0) return false;
    this.cheated = true;
    const points = this.tiles.reduce((sum, tile) => sum + pairValue(tile.sym), 0) / 2;
    this.score += points;
    this.moves += Math.ceil(this.tiles.length / 2);
    this.tiles = [];
    this.selectedId = null;
    this.finish(true);
    return true;
  }

  private seed(): number {
    return (
      (this.levelIndex * 2654435761 + this.dealAttempt * 104729 + this.rescueAttempt * 7919) >>> 0
    );
  }

  private startBoard(): void {
    this.rescueAttempt = 0;
    const deal =
      dealBoard(this.level.layout, this.seed()) ??
      dealBoard(repackLayout(this.level.layout.length), this.seed() + 1);
    this.tiles = deal ? deal.tiles : [];
    this.selectedId = null;
    this.score = 0;
    this.moves = 0;
    this.hintsLeft = START_HINTS;
    this.shufflesLeft = START_SHUFFLES;
    this.cheats = { infinite: false, reveal: false };
    this.cheated = false;
    this.over = false;
    this.won = false;
  }

  private resetClock(): void {
    this.startedAt = this.now();
    this.elapsedMs = 0;
    this.pausedAt = null;
    this.lastTimeSec = -1;
  }

  /** No pairs left: reshuffle symbols, then repack the geometry, then give up. */
  private rescue(): "none" | "shuffle" | "repack" | "over" {
    if (this.tiles.length === 0) {
      this.finish(true);
      return "none";
    }
    if (findPair(this.tiles)) return "none";

    this.rescueAttempt += 1;
    const shuffled = reshuffleTiles(this.tiles, this.seed());
    if (shuffled) {
      this.tiles = shuffled;
      this.selectedId = null;
      return "shuffle";
    }

    const repacked = repackLayout(this.tiles.length).map((position, index) => {
      const tile = this.tiles[index];
      return {
        ...position,
        sym: tile?.sym ?? 0,
        id: tile?.id ?? `t${index}`,
      };
    });
    const redealt = reshuffleTiles(repacked, this.seed());
    if (redealt) {
      this.tiles = redealt;
      this.selectedId = null;
      return "repack";
    }

    this.finish(false);
    return "over";
  }

  private finish(won: boolean): void {
    if (this.over) return;
    const end = this.pausedAt ?? this.now();
    this.elapsedMs = Math.max(this.elapsedMs, end - this.startedAt);
    this.over = true;
    this.won = won;

    const score = this.score;
    const previousBest = this.progress.bestScore;
    const isBest = !this.cheated && score > previousBest;

    if (!this.cheated) {
      if (won) {
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      }
      this.progress.bestScore = Math.max(previousBest, score);
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      score,
      moves: this.moves,
      timeSec: this.timeSec,
      best: isBest,
      cheated: this.cheated,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, bestLevel: 1 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      bestLevel: Math.max(1, Math.floor(Number(raw.bestLevel) || 1)),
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
