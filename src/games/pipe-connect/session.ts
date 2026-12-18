/*
 * Campaign state for pipe-connect: shared turn budget, bot seat, cheats, best
 * moves and saved progress. Pure TypeScript (no Phaser), so it is testable.
 */
import { MOVE_LIMIT, SIZE, type CellMove, botPick, cellAt, isSolved, maskAt, rotate, setCell } from "./logic";
import { type PipeLevel, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.pipe-connect";
const SCHEMA = 1;

export type PipePhase = "ready" | "playing" | "won" | "lost";
export type PipeSeat = 0 | 1;
export type PipeCheatKind = "freeze" | "unlimited" | "turns" | "fix" | "win";
export type RotateResult = "ok" | "not-playing" | "not-turn" | "locked" | "waste" | "empty" | "out-of-bounds";

interface Progress {
  schema: number;
  unlocked: number;
  bestByLevel: Record<string, number>;
}

export interface WinResult {
  level: number;
  moves: number;
  turnsLeft: number;
  winner: PipeSeat;
  best: boolean;
  cheated: boolean;
}

export interface PipeConnectEvents {
  onWin?: (result: WinResult) => void;
  onHud?: () => void;
}

export class PipeConnectSession {
  levelIndex = 1;
  level: PipeLevel;
  turns = MOVE_LIMIT;
  moves = 0;
  phase: PipePhase = "ready";
  turn: PipeSeat = 0;
  winner: PipeSeat | null = null;
  unlimited = false;
  botFrozen = false;
  cheated = false;

  readonly youSeat: PipeSeat = 0;
  readonly botSeat: PipeSeat = 1;

  private progress: Progress;
  private readonly events: PipeConnectEvents;
  private readonly rnd: () => number;
  private practice = false;

  constructor(events: PipeConnectEvents = {}, rnd: () => number = Math.random) {
    this.events = events;
    this.rnd = rnd;
    this.progress = loadProgress();
    this.level = levelConfig(this.progress.unlocked);
    this.start(this.progress.unlocked);
  }

  get best(): number | null {
    return this.progress.bestByLevel[String(this.levelIndex)] ?? null;
  }

  /** Highest cleared level, handy for the BEST chip on endless levels. */
  get bestLevel(): number {
    return Math.max(0, this.progress.unlocked - 1);
  }

  get isYourTurn(): boolean {
    return this.phase === "playing" && this.turn === this.youSeat;
  }

  get isBotTurn(): boolean {
    return this.phase === "playing" && this.turn === this.botSeat;
  }

  get statusText(): string {
    if (this.phase === "ready") return "READY";
    if (this.phase === "playing") return this.isYourTurn ? "YOUR TURN" : "BOT TURN";
    if (this.phase === "won") return this.winner === this.youSeat ? "YOU WIN" : "BOT WINS";
    return "OUT OF MOVES";
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.turns = MOVE_LIMIT;
    this.moves = 0;
    this.phase = "ready";
    this.turn = this.rnd() < 0.5 ? this.youSeat : this.botSeat;
    this.winner = null;
    this.unlimited = false;
    this.botFrozen = false;
    this.cheated = false;
    this.practice = false;
  }

  restart(): void {
    this.start(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.start(1);
  }

  next(): void {
    this.start(this.levelIndex + 1);
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
    this.cheated = true;
  }

  begin(): void {
    if (this.phase !== "ready") return;
    this.phase = "playing";
    this.events.onHud?.();
  }

  rotate(r: number, c: number, options: { ccw?: boolean; actor?: PipeSeat } = {}): RotateResult {
    if (this.phase !== "playing") return "not-playing";
    const actor = options.actor ?? this.turn;
    if (actor !== this.turn) return "not-turn";
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= SIZE || c >= SIZE) {
      return "out-of-bounds";
    }
    const isEnd = (r === this.level.src[0] && c === this.level.src[1]) || (r === this.level.dst[0] && c === this.level.dst[1]);
    if (isEnd) return "locked";
    const raw = cellAt(this.level.grid, r, c);
    if (raw < 0) return "waste";
    if (raw === 0) return "empty";

    setCell(this.level.grid, r, c, rotate(raw, options.ccw ? 3 : 1));
    this.moves += 1;
    if (!this.unlimited) this.turns -= 1;

    if (isSolved(this.level)) {
      this.finish(actor);
    } else if (this.turns <= 0) {
      this.phase = "lost";
      this.events.onHud?.();
    } else {
      this.turn = actor === this.youSeat ? this.botSeat : this.youSeat;
      this.events.onHud?.();
    }
    return "ok";
  }

  /** Plays the bot's move when it is the bot's turn. */
  botMove(): CellMove | null {
    if (!this.isBotTurn) return null;
    const move = botPick(this.level, this.rnd);
    if (!move) return null;
    const result = this.rotate(move.r, move.c, { actor: this.botSeat });
    return result === "ok" ? move : null;
  }

  /** Frozen bot: hand the turn back to the player. */
  skipBot(): void {
    if (!this.isBotTurn || !this.botFrozen) return;
    this.turn = this.youSeat;
    this.events.onHud?.();
  }

  cheat(kind: PipeCheatKind): string {
    if (kind === "freeze") {
      this.botFrozen = !this.botFrozen;
      if (this.botFrozen) this.cheated = true;
      this.events.onHud?.();
      return this.botFrozen ? "Bot frozen" : "Bot active again";
    }

    if (kind === "unlimited") {
      this.unlimited = !this.unlimited;
      if (this.unlimited) this.cheated = true;
      this.events.onHud?.();
      return this.unlimited ? "Unlimited moves on" : "Move limit back on";
    }

    if (this.phase !== "playing") return "Start the game before using this cheat";

    if (kind === "turns") {
      this.turns = Math.min(99, this.turns + 15);
      this.cheated = true;
      this.events.onHud?.();
      return "+15 moves added";
    }

    if (kind === "fix") {
      const pool: Array<[number, number]> = [];
      for (let row = 0; row < SIZE; row += 1) {
        for (let col = 0; col < SIZE; col += 1) {
          const target = cellAt(this.level.sol, row, col);
          const mask = cellAt(this.level.grid, row, col);
          if (target > 0 && mask > 0 && mask !== target) pool.push([row, col]);
        }
      }
      if (pool.length === 0) return "Every pipe on the path is already correct";
      const [row, col] = pool[Math.floor(this.rnd() * pool.length)] ?? [0, 0];
      setCell(this.level.grid, row, col, cellAt(this.level.sol, row, col));
      this.cheated = true;
      if (isSolved(this.level)) this.finish(this.youSeat);
      else this.events.onHud?.();
      return "One pipe fixed";
    }

    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        if (cellAt(this.level.sol, row, col) > 0) {
          setCell(this.level.grid, row, col, cellAt(this.level.sol, row, col));
        }
      }
    }
    this.cheated = true;
    this.finish(this.youSeat);
    return "Board connected instantly";
  }

  /** First wrong path pipe, used by the hint overlay. */
  hintCell(): CellMove | null {
    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const target = cellAt(this.level.sol, row, col);
        const mask = maskAt(this.level.grid, row, col);
        if (target > 0 && mask > 0 && mask !== target) return { r: row, c: col };
      }
    }
    return null;
  }

  private finish(winner: PipeSeat): void {
    this.phase = "won";
    this.winner = winner;
    const previous = this.best;
    const youWon = winner === this.youSeat;
    const best = youWon && !this.cheated && (previous === null || this.moves < previous);

    if (!this.practice) {
      if (youWon) this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      if (best) this.progress.bestByLevel[String(this.levelIndex)] = this.moves;
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      moves: this.moves,
      turnsLeft: this.unlimited ? -1 : this.turns,
      winner,
      best,
      cheated: this.cheated,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestByLevel: {} };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    const bestByLevel: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestByLevel ?? {})) {
      const moves = Math.floor(Number(value));
      if (Number.isFinite(moves) && moves > 0) bestByLevel[key] = moves;
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestByLevel,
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
