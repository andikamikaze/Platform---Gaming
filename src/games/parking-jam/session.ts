/*
 * Campaign state for parking-jam: cars, moves, undo history, cheats and saved
 * progress. Pure TypeScript (no Phaser), so it is testable headlessly.
 */
import { CAMPAIGN_LEVELS, type ParkingJamLevel, levelConfig } from "./levels";
import { BOARD_SIZE, applyMove, isSolved, legalMoves, solveInfo, type Car, type SlideMove } from "./logic";

const STORAGE_KEY = "gamespace.v2.parking-jam";
const SCHEMA = 1;
const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

interface Progress {
  schema: number;
  unlocked: number;
  bestByLevel: Record<string, number>;
}

interface Snapshot {
  cars: Car[];
  moves: number;
  par: number;
}

export type ParkingPhase = "playing" | "won" | "stuck";

export interface ParkingWinResult {
  level: number;
  moves: number;
  par: number;
  best: boolean;
  cheated: boolean;
  endless: boolean;
}

export interface ParkingJamEvents {
  onWin?: (result: ParkingWinResult) => void;
  onStuck?: () => void;
  onHud?: () => void;
}

export class ParkingJamSession {
  levelIndex = 1;
  level: ParkingJamLevel = levelConfig(1);
  cars: Car[] = [];
  par = 0;
  moves = 0;
  history: Snapshot[] = [];
  cheated = false;
  phase: ParkingPhase = "playing";

  private initialCars: Car[] = [];
  private initialPar = 0;
  private progress: Progress = freshProgress();
  private practice = false;
  private readonly events: ParkingJamEvents;

  constructor(events: ParkingJamEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.start(this.progress.unlocked);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get cleared(): number {
    return Math.max(0, Math.min(CAMPAIGN_LEVELS, this.progress.unlocked - 1));
  }

  /** Best (fewest) moves for the current level, or null. */
  get best(): number | null {
    const value = this.progress.bestByLevel[String(this.levelIndex)];
    return value !== undefined && Number.isFinite(value) && value > 0 ? value : null;
  }

  get canUndo(): boolean {
    return this.history.length > 0 && (this.phase === "playing" || this.phase === "stuck");
  }

  get canPrev(): boolean {
    return this.levelIndex > 1;
  }

  get canNext(): boolean {
    return this.levelIndex < this.progress.unlocked;
  }

  levelLabel(): string {
    return this.endless ? `Endless ${this.levelIndex}` : `Level ${this.levelIndex}/${CAMPAIGN_LEVELS}`;
  }

  start(index: number): void {
    this.levelIndex = Math.max(1, Math.min(MAX_LEVEL, Math.floor(index)));
    this.level = levelConfig(this.levelIndex);
    this.initialCars = this.level.cars.map((car) => ({ ...car }));
    this.initialPar = this.level.par;
    this.reset();
  }

  restart(): void {
    this.reset();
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

  prev(): void {
    this.start(Math.max(1, this.levelIndex - 1));
  }

  /** Loads any level for practice; wins never unlock or save a best. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
    this.cheated = true;
  }

  /** Slides a car to a legal destination; multi-cell slides count as one move. */
  slide(move: SlideMove, options: { assisted?: boolean } = {}): boolean {
    if (this.phase !== "playing") return false;
    const legal = legalMoves(this.cars).some(
      (candidate) => candidate.id === move.id && candidate.x === move.x && candidate.y === move.y,
    );
    if (!legal) return false;

    this.pushHistory();
    this.cars = applyMove(this.cars, move.id, move.x, move.y);
    this.moves += 1;
    if (options.assisted) this.cheated = true;

    if (isSolved(this.cars)) {
      this.finish();
    } else if (legalMoves(this.cars).length === 0) {
      this.phase = "stuck";
      this.events.onHud?.();
      this.events.onStuck?.();
    } else {
      this.events.onHud?.();
    }
    return true;
  }

  /** Moves the gold car as far right as it can go (Enter / Exit pad). */
  escapeAttempt(): SlideMove | null {
    if (this.phase !== "playing") return null;
    const main = this.cars.find((car) => car.main);
    if (!main) return null;
    const targets = legalMoves(this.cars)
      .filter((move) => move.id === main.id && move.x > main.x)
      .map((move) => move.x);
    if (targets.length === 0) return null;
    const move: SlideMove = { id: main.id, x: Math.max(...targets), y: main.y };
    return this.slide(move) ? move : null;
  }

  undo(): boolean {
    const snapshot = this.history.pop();
    if (!snapshot) return false;
    this.cars = snapshot.cars;
    this.moves = snapshot.moves;
    this.par = snapshot.par;
    this.phase = "playing";
    this.events.onHud?.();
    return true;
  }

  /** Best next slide from the bounded solver (legacy hint). */
  hint(): SlideMove | null {
    if (this.phase !== "playing") return null;
    return solveInfo(this.cars, { maxNodes: 12_000, maxDepth: 24 }).move;
  }

  /** Cheat: play the solver's next slide. */
  autoMove(): SlideMove | null {
    if (this.phase !== "playing") return null;
    const move = solveInfo(this.cars, { maxNodes: 12_000, maxDepth: 24 }).move;
    if (!move) return null;
    return this.slide(move, { assisted: true }) ? move : null;
  }

  /** Cheat: remove a blocking car and re-price the level. */
  tow(id: number): boolean {
    if (this.phase !== "playing") return false;
    const car = this.cars.find((candidate) => candidate.id === id);
    if (!car || car.main) return false;
    this.pushHistory();
    this.cars = this.cars.filter((candidate) => candidate.id !== id);
    this.cheated = true;
    const info = solveInfo(this.cars, { maxNodes: 9000, maxDepth: 22 });
    this.par = info.par > 0 ? info.par : 0;
    this.events.onHud?.();
    return true;
  }

  /** Cheat: drive the gold car straight out and win. */
  escape(): boolean {
    if (this.phase !== "playing") return false;
    const main = this.cars.find((car) => car.main);
    if (!main) return false;
    this.pushHistory();
    this.cars = applyMove(this.cars, main.id, BOARD_SIZE - main.len, main.y);
    this.moves += 1;
    this.cheated = true;
    this.finish();
    return true;
  }

  private reset(): void {
    this.cars = this.initialCars.map((car) => ({ ...car }));
    this.par = this.initialPar;
    this.moves = 0;
    this.history = [];
    this.cheated = false;
    this.phase = "playing";
    this.practice = false;
  }

  private pushHistory(): void {
    this.history.push({
      cars: this.cars.map((car) => ({ ...car })),
      moves: this.moves,
      par: this.par,
    });
    if (this.history.length > 120) this.history.shift();
  }

  private finish(): void {
    this.phase = "won";
    const previous = this.best;
    const best = !this.cheated && (previous === null || this.moves < previous);

    // The next level always unlocks, even on an assisted run; only the best
    // score is skipped.
    if (!this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, Math.min(MAX_LEVEL, this.levelIndex + 1));
      if (best) this.progress.bestByLevel[String(this.levelIndex)] = this.moves;
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      moves: this.moves,
      par: this.par,
      best,
      cheated: this.cheated,
      endless: this.endless,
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
      const moves = Number(value);
      if (Number.isFinite(moves) && moves > 0) bestByLevel[key] = Math.floor(moves);
    }
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(raw.unlocked) || 1))),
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
