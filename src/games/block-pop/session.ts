/*
 * Block Pop campaign state: board, score, moves, hints, cheats and progress.
 * Rules live in logic.ts; this file is the play session around them.
 */
import {
  type BlockPopState,
  type ColorId,
  type PowerKind,
  type RngState,
  type TapOutcome,
  applyTap,
  collapseBoard,
  createState,
  findHintGroup,
  hasValidMove,
  levelStatus,
  nextRandom,
  shuffleBoard,
  starRating,
} from "./logic";
import { CAMPAIGN_LEVELS, type BlockPopLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.block-pop";
const SCHEMA = 1;

export interface BlockPopProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
  stars: Record<string, number>;
  seenHelp: boolean;
}

export interface WinResult {
  level: number;
  won: boolean;
  score: number;
  moves: number;
  stars: number;
  best: boolean;
  cheated: boolean;
}

export interface BlockPopEvents {
  onHud?: () => void;
  onWin?: (result: WinResult) => void;
  onToast?: (message: string) => void;
}

/** "12/100" inside the campaign, "101+" after it. */
export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

export class BlockPopSession {
  levelIndex = 1;
  level: BlockPopLevel;
  state: BlockPopState;
  rng: RngState;
  over = false;
  won = false;
  cheated = false;

  private progress: BlockPopProgress;
  private practice = false;
  private readonly events: BlockPopEvents;

  constructor(events: BlockPopEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.level = levelConfig(this.levelIndex);
    const created = createState(this.level);
    this.state = created.state;
    this.rng = created.rng;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get levelStars(): number {
    return this.progress.stars[String(this.levelIndex)] ?? 0;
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
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    const created = createState(this.level);
    this.state = created.state;
    this.rng = created.rng;
    this.over = false;
    this.won = false;
    this.cheated = false;
    this.practice = false;
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.load(index);
    this.practice = true;
  }

  tap(index: number): TapOutcome {
    if (this.over) return { kind: "none", cells: [], gained: 0, spawned: [], shuffled: false };
    const outcome = applyTap(this.state, this.rng, index, this.level.colors);
    if (outcome.kind === "none") return outcome;
    this.events.onHud?.();
    this.checkEnd();
    return outcome;
  }

  hint(): number[] {
    if (this.over) return [];
    return findHintGroup(this.state.board);
  }

  shuffle(): boolean {
    if (this.over) return false;
    shuffleBoard(this.state.board, this.level.colors, this.rng);
    this.events.onHud?.();
    return true;
  }

  /* --------------------------------- cheats -------------------------------- */

  addMoves(count: number): void {
    this.cheated = true;
    if (this.over && !this.won) this.over = false;
    this.state.moves += count;
    this.events.onHud?.();
  }

  addScore(count: number): void {
    this.cheated = true;
    if (this.over && !this.won) this.over = false;
    this.state.score += count;
    if (!this.practice) {
      this.progress.bestScore = Math.max(this.progress.bestScore, this.state.score);
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.checkEnd();
  }

  spawnPowerUp(): PowerKind | null {
    if (this.over) return null;
    const open: number[] = [];
    for (let index = 0; index < this.state.board.length; index += 1) {
      const cell = this.state.board[index];
      if (cell && !cell.power) open.push(index);
    }
    if (open.length === 0) return null;
    const target = open[Math.floor(nextRandom(this.rng) * open.length)];
    if (target === undefined) return null;
    const cell = this.state.board[target];
    if (!cell) return null;
    const powers: PowerKind[] = ["rocket", "bomb", "rainbow"];
    const power = powers[Math.floor(nextRandom(this.rng) * powers.length)] ?? "rocket";
    cell.power = power;
    this.cheated = true;
    this.events.onHud?.();
    return power;
  }

  clearOneColor(): ColorId | null {
    if (this.over) return null;
    const counts = new Map<ColorId, number>();
    for (const cell of this.state.board) {
      if (!cell || cell.power) continue;
      counts.set(cell.color, (counts.get(cell.color) ?? 0) + 1);
    }
    const colors = [...counts.keys()];
    if (colors.length === 0) return null;
    const target = colors[Math.floor(nextRandom(this.rng) * colors.length)];
    if (!target) return null;
    let gained = 0;
    for (let index = 0; index < this.state.board.length; index += 1) {
      const cell = this.state.board[index];
      if (!cell || cell.power || cell.color !== target) continue;
      this.state.collected[target] += 1;
      gained += 10;
      this.state.board[index] = null;
    }
    this.state.score += gained;
    this.cheated = true;
    collapseBoard(this.state.board, this.level.colors, this.rng);
    if (!hasValidMove(this.state.board)) shuffleBoard(this.state.board, this.level.colors, this.rng);
    this.events.onHud?.();
    this.checkEnd();
    return target;
  }

  /* -------------------------------- internal ------------------------------- */

  private checkEnd(): void {
    const status = levelStatus(this.level.goals, this.state);
    if (status === "playing") return;
    this.finish(status === "won");
  }

  private finish(won: boolean): void {
    if (this.over) return;
    this.over = true;
    this.won = won;
    const stars = won ? starRating(this.level.goals, this.state) : 0;
    const previousBest = this.progress.bestScore;
    const practice = this.practice;
    let best = false;
    if (!practice) {
      this.progress.bestScore = Math.max(previousBest, this.state.score);
      if (won && !this.cheated) {
        const key = String(this.levelIndex);
        if (stars > (this.progress.stars[key] ?? 0)) {
          this.progress.stars[key] = stars;
          best = true;
        }
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      }
      if (this.progress.bestScore > previousBest && !this.cheated) best = true;
      saveProgress(this.progress);
    }
    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      won,
      score: this.state.score,
      moves: this.state.moves,
      stars,
      best,
      cheated: this.cheated || practice,
    });
  }
}

function freshProgress(): BlockPopProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, stars: {}, seenHelp: false };
}

function loadProgress(): BlockPopProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<BlockPopProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const stars: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.stars ?? {})) {
      const count = Math.max(0, Math.min(3, Math.floor(Number(value) || 0)));
      if (count > 0) stars[key] = count;
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
      stars,
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: BlockPopProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}
