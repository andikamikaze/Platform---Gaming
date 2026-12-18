/*
 * Maze Escape campaign state: maze, player, ghosts, lives, countdown, gems,
 * score, cheats and saved progress. Pure TypeScript (no Phaser, no DOM), so it
 * is testable headlessly. Rules and maze parsing live in logic.ts.
 */
import { CAMPAIGN_LEVELS, type MazeLevel, levelConfig } from "./levels";
import {
  type Direction,
  DIRS,
  type GhostState,
  type ParsedMaze,
  type Point,
  SIGHT_RADIUS_SQ,
  STEP_MS,
  createSeededRandom,
  levelSeed,
  parseMaze,
  shortestPath,
  stepGhost,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.maze-escape";
const SCHEMA = 1;
export const START_LIVES = 3;
export const INVULN_MS = 2200;

export type MazeStatus = "playing" | "won" | "lost";
export type LoseReason = "caught" | "time";
export type ToastTone = "info" | "danger" | "gold" | "gem" | "cheat";
export type CheatKey = "path" | "map" | "wallhack" | "freezeghosts" | "freezetime" | "shield";

export const CHEAT_KEYS: readonly CheatKey[] = [
  "path",
  "map",
  "wallhack",
  "freezeghosts",
  "freezetime",
  "shield",
];

export const CHEAT_LABELS: Record<CheatKey, string> = {
  path: "X-Ray path",
  map: "Reveal map",
  wallhack: "Wall hack",
  freezeghosts: "Freeze ghosts",
  freezetime: "Freeze time",
  shield: "Ghost shield",
};

export type MazeCheats = Record<CheatKey, boolean>;

export interface Gem extends Point {
  taken: boolean;
}

export interface WinResult {
  level: number;
  gems: number;
  gemsTotal: number;
  clearBonus: number;
  timeBonus: number;
  lifeBonus: number;
  score: number;
  best: boolean;
  cheated: boolean;
  campaignComplete: boolean;
}

export interface LoseResult {
  level: number;
  score: number;
  best: number;
  newBest: boolean;
  reason: LoseReason;
  cheated: boolean;
}

export interface MazeEvents {
  onWin?: (result: WinResult) => void;
  onLose?: (result: LoseResult) => void;
  onHud?: () => void;
  onToast?: (message: string, tone?: ToastTone) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  best: number;
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}/∞` : `${index}/${CAMPAIGN_LEVELS}`;
}

export class MazeSession {
  levelIndex = 1;
  level: MazeLevel;
  maze: ParsedMaze;
  player: Point = { x: 1, y: 1 };
  ghosts: GhostState[] = [];
  gems: Gem[] = [];
  explored: boolean[][] = [];
  keyTaken = false;
  gemsTaken = 0;
  gemsTotal = 0;
  lives = START_LIVES;
  score = 0;
  timeLeft = 0;
  status: MazeStatus = "playing";
  paused = false;
  invulnMs = 0;
  cheatUses = 0;
  cheats: MazeCheats = {
    path: false,
    map: false,
    wallhack: false,
    freezeghosts: false,
    freezetime: false,
    shield: false,
  };
  autoPath: Point[] = [];
  swipeDir: Direction | null = null;

  private progress: Progress;
  private readonly events: MazeEvents;
  private random: () => number;
  private moveCooldown = 0;
  private scoreAtLevelStart = 0;

  constructor(events: MazeEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(1);
    this.maze = parseMaze(this.level);
    this.random = createSeededRandom(levelSeed(1));
    this.load(this.progress.unlocked);
  }

  get best(): number {
    return this.progress.best;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get timeSec(): number {
    return Math.ceil(this.timeLeft);
  }

  get cheated(): boolean {
    return this.cheatUses > 0;
  }

  get over(): boolean {
    return this.status !== "playing";
  }

  get rows(): number {
    return this.maze.rows;
  }

  get cols(): number {
    return this.maze.cols;
  }

  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.maze = parseMaze(this.level);
    this.scoreAtLevelStart = this.score;
    this.player = { x: this.maze.start.x, y: this.maze.start.y };
    this.explored = Array.from({ length: this.maze.rows }, () =>
      new Array<boolean>(this.maze.cols).fill(false),
    );
    this.gems = this.maze.gems.map((gem) => ({ x: gem.x, y: gem.y, taken: false }));
    this.gemsTotal = this.gems.length;
    this.gemsTaken = 0;
    this.keyTaken = false;
    this.timeLeft = this.maze.time;
    this.status = "playing";
    this.paused = false;
    this.invulnMs = 0;
    this.moveCooldown = 0;
    this.autoPath = [];
    this.swipeDir = null;
    this.random = createSeededRandom(levelSeed(this.levelIndex));
    this.ghosts = this.maze.ghosts.map((spawn) => ({
      x: spawn.x,
      y: spawn.y,
      dir: null,
      acc: this.random() * this.maze.ghostMs,
      stepMs: this.maze.ghostMs,
    }));
    this.reveal();
  }

  /** Retries the level: lives reset, score back to the level start. */
  restart(): void {
    this.score = this.scoreAtLevelStart;
    this.load(this.levelIndex);
    this.lives = START_LIVES;
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  /** Loads any level for practice; progress, best and unlocks are never saved. */
  cheatJump(index: number): void {
    this.load(index);
    this.cheatUses += 1;
    this.events.onHud?.();
  }

  newRun(): void {
    this.score = 0;
    this.lives = START_LIVES;
    this.cheatUses = 0;
    for (const key of CHEAT_KEYS) this.cheats[key] = false;
    this.load(1);
  }

  /** Pause menu: wipes saved progress and starts a brand-new run at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.newRun();
    this.events.onHud?.();
  }

  pause(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.autoPath = [];
      this.swipeDir = null;
    }
  }

  cancelAuto(): void {
    this.autoPath = [];
    this.swipeDir = null;
  }

  /** One player step. Returns false when blocked or still on cooldown. */
  move(direction: Direction): boolean {
    if (this.status !== "playing" || this.paused || this.moveCooldown > 0) return false;
    const [dx, dy] = DIRS[direction];
    const nx = this.player.x + dx;
    const ny = this.player.y + dy;
    if (!this.canEnter(nx, ny)) return false;

    this.player = { x: nx, y: ny };
    this.moveCooldown = STEP_MS;
    this.reveal();
    this.checkCollision();
    if (this.status === "playing") this.arrive();
    this.events.onHud?.();
    return true;
  }

  /** Queues a BFS walk to a tapped cell (legacy click-to-walk). */
  walkTo(target: Point): boolean {
    if (this.status !== "playing" || this.paused) return false;
    if (target.x === this.player.x && target.y === this.player.y) {
      this.cancelAuto();
      return false;
    }
    if (this.maze.grid[target.y]?.[target.x] !== 0) return false;
    if (!this.cheats.map && !this.explored[target.y]?.[target.x]) {
      this.events.onToast?.("That area is still unexplored", "info");
      return false;
    }
    const path = shortestPath(this.maze.grid, this.player, target);
    if (!path) {
      this.events.onToast?.("No route there", "info");
      return false;
    }
    this.swipeDir = null;
    this.autoPath = path.slice(1);
    return true;
  }

  /** Swipe-to-run: keeps stepping until a wall stops it. */
  run(direction: Direction): void {
    this.autoPath = [];
    this.swipeDir = direction;
  }

  tick(deltaMs: number): void {
    if (this.status !== "playing" || this.paused || deltaMs <= 0) return;
    const dt = Math.min(64, deltaMs);

    this.moveCooldown = Math.max(0, this.moveCooldown - dt);
    this.invulnMs = Math.max(0, this.invulnMs - dt);

    if (!this.cheats.freezetime) {
      this.timeLeft -= dt / 1000;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.lose("time");
        return;
      }
    }

    if (!this.cheats.freezeghosts) {
      for (const ghost of this.ghosts) {
        ghost.acc += dt;
        let guard = 0;
        while (ghost.acc >= ghost.stepMs && guard < 4) {
          ghost.acc -= ghost.stepMs;
          stepGhost(ghost, this.maze.grid, this.random);
          guard += 1;
        }
      }
    }

    if (this.swipeDir) {
      if (this.canEnter(this.player.x + DIRS[this.swipeDir][0], this.player.y + DIRS[this.swipeDir][1])) {
        this.move(this.swipeDir);
      } else {
        this.swipeDir = null;
      }
    } else if (this.autoPath.length > 0 && this.moveCooldown === 0) {
      const next = this.autoPath[0];
      if (!next) {
        this.autoPath = [];
      } else {
        const dx = next.x - this.player.x;
        const dy = next.y - this.player.y;
        const direction: Direction | null =
          dx === 1 && dy === 0
            ? "right"
            : dx === -1 && dy === 0
              ? "left"
              : dx === 0 && dy === 1
                ? "down"
                : dx === 0 && dy === -1
                  ? "up"
                  : null;
        if (direction && this.move(direction)) this.autoPath.shift();
        else this.autoPath = [];
      }
    }

    this.checkCollision();
  }

  hintPath(): Point[] {
    const target = this.keyTaken ? this.maze.exit : this.maze.key;
    return shortestPath(this.maze.grid, this.player, target) ?? [];
  }

  fogOpacity(x: number, y: number): number {
    if (this.cheats.map) return 0;
    const dx = x - this.player.x;
    const dy = y - this.player.y;
    if (dx * dx + dy * dy <= SIGHT_RADIUS_SQ) return 0;
    return this.explored[y]?.[x] ? 0.55 : 1;
  }

  toggleCheat(key: CheatKey): boolean {
    const on = !this.cheats[key];
    this.cheats[key] = on;
    if (on) this.cheatUses += 1;
    this.events.onHud?.();
    this.events.onToast?.(`${CHEAT_LABELS[key]} ${on ? "enabled" : "disabled"}`, "cheat");
    return on;
  }

  disableCheats(): void {
    for (const key of CHEAT_KEYS) this.cheats[key] = false;
    this.events.onHud?.();
  }

  collectAllGems(): number {
    if (this.status !== "playing") return 0;
    this.cheatUses += 1;
    let collected = 0;
    for (const gem of this.gems) {
      if (gem.taken) continue;
      gem.taken = true;
      this.gemsTaken += 1;
      this.score += 50;
      collected += 1;
    }
    this.events.onToast?.(
      collected > 0 ? `Collected ${collected} gems` : "All gems are already collected",
      "gold",
    );
    this.events.onHud?.();
    return collected;
  }

  warpToExit(): void {
    if (this.status !== "playing") return;
    this.cheatUses += 1;
    this.keyTaken = true;
    this.cancelAuto();
    this.player = { x: this.maze.exit.x, y: this.maze.exit.y };
    this.reveal();
    this.arrive();
    this.events.onHud?.();
  }

  private canEnter(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.maze.cols || y >= this.maze.rows) return false;
    if (this.cheats.wallhack) return true;
    if (this.maze.grid[y]?.[x] === 0) return true;
    // Legacy rule: you may always step out when already standing inside a wall.
    return this.maze.grid[this.player.y]?.[this.player.x] !== 0;
  }

  private reveal(): void {
    for (let y = 0; y < this.maze.rows; y += 1) {
      for (let x = 0; x < this.maze.cols; x += 1) {
        const dx = x - this.player.x;
        const dy = y - this.player.y;
        if (dx * dx + dy * dy > SIGHT_RADIUS_SQ) continue;
        const row = this.explored[y];
        if (row) row[x] = true;
      }
    }
  }

  private arrive(): void {
    const { x, y } = this.player;

    for (const gem of this.gems) {
      if (gem.taken || gem.x !== x || gem.y !== y) continue;
      gem.taken = true;
      this.gemsTaken += 1;
      this.score += 50;
      this.events.onToast?.("+50 gem", "gem");
      break;
    }

    if (!this.keyTaken && this.maze.key.x === x && this.maze.key.y === y) {
      this.keyTaken = true;
      this.events.onToast?.("Key collected - the exit is unlocked", "gold");
    }

    if (this.maze.exit.x === x && this.maze.exit.y === y) {
      if (this.keyTaken) this.complete();
      else this.events.onToast?.("The exit is locked - find the golden key", "danger");
    }
  }

  private checkCollision(): void {
    if (this.status !== "playing" || this.cheats.shield || this.invulnMs > 0) return;
    for (const ghost of this.ghosts) {
      if (ghost.x !== this.player.x || ghost.y !== this.player.y) continue;
      this.hit();
      return;
    }
  }

  private hit(): void {
    this.lives -= 1;
    this.invulnMs = INVULN_MS;
    if (this.lives <= 0) {
      this.lose("caught");
      return;
    }
    this.events.onToast?.(
      `Caught by a ghost - ${this.lives} ${this.lives === 1 ? "life" : "lives"} left`,
      "danger",
    );
    this.events.onHud?.();
  }

  private complete(): void {
    if (this.status !== "playing") return;
    this.status = "won";
    this.cancelAuto();

    const clearBonus = 150;
    const timeBonus = Math.round(this.timeLeft) * 2;
    const lifeBonus = this.lives * 25;
    this.score += clearBonus + timeBonus + lifeBonus;

    const cheated = this.cheated;
    let best = false;
    if (!cheated) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      if (this.score > this.progress.best) {
        this.progress.best = this.score;
        best = true;
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onWin?.({
      level: this.levelIndex,
      gems: this.gemsTaken,
      gemsTotal: this.gemsTotal,
      clearBonus,
      timeBonus,
      lifeBonus,
      score: this.score,
      best,
      cheated,
      campaignComplete: this.levelIndex === CAMPAIGN_LEVELS,
    });
  }

  private lose(reason: LoseReason): void {
    if (this.status !== "playing") return;
    this.status = "lost";
    this.cancelAuto();

    const cheated = this.cheated;
    let newBest = false;
    if (!cheated && this.score > this.progress.best) {
      this.progress.best = this.score;
      newBest = true;
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onLose?.({
      level: this.levelIndex,
      score: this.score,
      best: this.progress.best,
      newBest,
      reason,
      cheated,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, best: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}") as Partial<Progress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      best: Math.max(0, Math.floor(Number(raw.best) || 0)),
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
