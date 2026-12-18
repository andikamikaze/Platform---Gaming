/*
 * Snake play session: arena, snakes, food, score, cheats and campaign
 * progress. Rules live in logic.ts; the scene only renders this state and
 * forwards input. No Phaser, no DOM, so the whole loop is testable headlessly.
 */
import {
  type Arena,
  type Dir,
  DIR_VECTORS,
  OPPOSITE,
  START_LEN,
  type SnakeBoardState,
  type SnakeLevelDef,
  botPick,
  canStep,
  generateArena,
  mulberry32,
  pathToFood,
  spawnFood,
  spawnFor,
  spawnSides,
  tickDelay,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import type { SnakeOnline, SnakeOnlineState } from "./online";

const STORAGE_KEY = "gamespace.v2.snake";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;
const COUNT_STEP_MS = 750;

export type CheatKey = "ghost" | "slow" | "freeze" | "magnet" | "auto" | "double";
export const CHEAT_KEYS: readonly CheatKey[] = ["ghost", "slow", "freeze", "magnet", "auto", "double"];
export const CHEAT_LABELS: Record<CheatKey, string> = {
  ghost: "Ghost mode",
  slow: "Slow motion",
  freeze: "Freeze rival",
  magnet: "Food magnet",
  auto: "Auto-pilot",
  double: "Double score",
};
export const CHEAT_DESCRIPTIONS: Record<CheatKey, string> = {
  ghost: "Pass through walls and snakes; edges wrap around.",
  slow: "Run the whole game at roughly half speed.",
  freeze: "The rival snake stops moving (duel only).",
  magnet: "Eat food from one cell away.",
  auto: "A strong AI steers your snake for you.",
  double: "Every food is worth 20 points instead of 10.",
};

export type MatchMode = "solo" | "duel";
export type SnakePhase = "count" | "playing" | "over";
export type DeathCause = "wall" | "block" | "tail" | "rival";

export interface SnakeEnd {
  type: "race" | "crash" | "double" | "full";
  /** Seat that crashed or reached the target; absent for a full arena. */
  slot?: number;
  cause?: DeathCause;
}

export interface SnakeResult {
  level: number;
  won: boolean;
  winner: number;
  end: SnakeEnd | null;
  scores: [number, number];
  lengths: [number, number];
  target: number;
  cheated: boolean;
  best: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface SnakeEvents {
  onHud?: () => void;
  onResult?: (result: SnakeResult) => void;
  onToast?: (message: string) => void;
}

interface SnakeProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

function freshProgress(): SnakeProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

function loadProgress(): SnakeProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "{}",
    ) as Partial<SnakeProgress>;
    if (raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.min(UNLOCKED_CAP, Math.floor(Number(raw.unlocked) || 1))),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      bestScore: Math.max(0, Math.floor(Number(raw.bestScore) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: SnakeProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class SnakeSession {
  levelIndex = 1;
  level: SnakeLevelDef = levelConfig(1);
  arena: Arena;
  mode: MatchMode = "solo";
  phase: SnakePhase = "count";
  count = 3;
  tick = 0;
  food = -1;
  target = START_LEN;
  snakes: [number[], number[]] = [[], []];
  dirs: [Dir, Dir] = ["R", "L"];
  alive: [boolean, boolean] = [true, false];
  scores: [number, number] = [0, 0];
  winner: number | null = null;
  end: SnakeEnd | null = null;
  cheats: Record<CheatKey, boolean> = {
    ghost: false,
    slow: false,
    freeze: false,
    magnet: false,
    auto: false,
    double: false,
  };
  cheated = false;
  online: SnakeOnline | null = null;

  private progress: SnakeProgress;
  private onlineOverShown = false;
  private readonly events: SnakeEvents;
  private order: Array<0 | 1> = [0];
  private walls = new Set<number>();
  private queues: [Dir[], Dir[]] = [[], []];
  private foodRng: () => number = mulberry32(1);
  private botRng: () => number = mulberry32(2);
  private accumulator = 0;
  private countMs = 0;
  private frozen = false;

  constructor(events: SnakeEvents = {}) {
    this.events = events;
    this.arena = generateArena(this.level, spawnSides(this.level, false));
    this.progress = loadProgress();
    // No HUD/result events here: the scene's session field is not assigned yet.
    this.load(this.progress.unlocked);
  }

  get twoPlayers(): boolean {
    return this.mode === "duel";
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  /** Seat this client controls: the room seat online, seat 0 offline. */
  get localSeat(): number {
    return this.online?.seat ?? 0;
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get eaten(): number {
    const players = this.twoPlayers ? 2 : 1;
    return this.snakes[0].length + (players === 2 ? this.snakes[1].length : 0) - START_LEN * players;
  }

  get delay(): number {
    return tickDelay(this.level, this.eaten, this.cheats.slow);
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get countdown(): number {
    return Math.max(1, this.count);
  }

  get cheatState(): Readonly<Record<CheatKey, boolean>> {
    return this.cheats;
  }

  board(): SnakeBoardState {
    return {
      size: this.arena.size,
      walls: this.walls,
      wrap: this.arena.wrap || this.level.mods.includes("wrap"),
      snakes: this.snakes,
      alive: this.alive,
      dirs: this.dirs,
      food: this.food,
    };
  }

  setOnline(online: SnakeOnline): void {
    this.online = online;
    this.events.onHud?.();
  }

  /** Adopts the authoritative realtime snapshot for rendering and HUD. */
  applyOnlineState(state: SnakeOnlineState): void {
    this.arena = {
      size: state.size,
      seed: 0,
      walls: [...state.walls],
      wrap: state.wrap,
      name: "Online Duel",
      fallback: false,
    };
    this.walls = new Set(state.walls);
    this.snakes = [[...state.snakes[0]], [...state.snakes[1]]];
    this.dirs = [state.dirs[0], state.dirs[1]];
    this.alive = [state.alive[0], state.alive[1]];
    this.food = state.food;
    this.scores = [state.scores[0], state.scores[1]];
    this.target = state.target;
    this.tick = state.tick;
    this.phase = state.over ? "over" : state.countMs > 0 ? "count" : "playing";
    this.count = Math.max(1, Math.ceil(state.countMs / 1000));
    this.winner = state.winner;
    this.mode = "duel";
    this.queues = [[], []];
    if (state.over) {
      if (!this.onlineOverShown) {
        this.onlineOverShown = true;
        this.events.onToast?.(
          state.winner === this.localSeat ? "You win!" : state.winner === -1 ? "Draw" : "You lose",
        );
      }
    } else {
      this.onlineOverShown = false;
    }
    this.events.onHud?.();
  }

  /** Loads a level and starts a fresh match. Emits nothing; callers sync once. */
  load(index: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    const sides = spawnSides(this.level, this.twoPlayers);
    this.arena = generateArena(this.level, sides);
    this.walls = new Set(this.arena.walls);
    this.order = this.twoPlayers ? [0, 1] : [0];
    this.snakes = [[], []];
    this.dirs = ["R", "L"];
    this.alive = [true, this.twoPlayers];
    for (let seat = 0; seat < (this.twoPlayers ? 2 : 1); seat += 1) {
      const spawn = spawnFor(this.arena.size, sides[seat] ?? 0);
      const vector = DIR_VECTORS[spawn.dir];
      const body: number[] = [];
      for (let i = 0; i < START_LEN; i += 1) {
        body.push((spawn.y - vector[1] * i) * this.arena.size + (spawn.x - vector[0] * i));
      }
      this.snakes[seat] = body;
      this.dirs[seat] = spawn.dir;
    }
    this.scores = [0, 0];
    this.target = START_LEN + this.level.target.food;
    this.foodRng = mulberry32((this.arena.seed ^ 0x51ed270b) >>> 0);
    this.botRng = mulberry32((this.arena.seed ^ 0x9e3779b9) >>> 0);
    this.food = this.spawnFood();
    this.phase = "count";
    this.count = 3;
    this.countMs = 0;
    this.tick = 0;
    this.accumulator = 0;
    this.winner = null;
    this.end = null;
    this.queues = [[], []];
    this.cheated = this.anyCheat();
    this.frozen = false;
    this.onlineOverShown = false;
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.mode = "solo";
    this.load(1);
  }

  next(): void {
    this.load(this.levelIndex + 1);
  }

  previous(): void {
    this.load(Math.max(1, this.levelIndex - 1));
  }

  /** Main-menu shortcut: jump straight into the endless generator at 101. */
  startEndless(): void {
    this.load(CAMPAIGN_LEVELS + 1);
  }

  canNavigate(index: number): boolean {
    if (index < 1) return false;
    if (index <= CAMPAIGN_LEVELS) return true;
    return index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    return true;
  }

  /** Loads any level for practice; the run never saves progress, bests or unlocks. */
  cheatJump(index: number): void {
    this.load(index);
    this.cheated = true;
  }

  setMode(mode: MatchMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.load(this.levelIndex);
  }

  toggleMode(): MatchMode {
    this.setMode(this.mode === "duel" ? "solo" : "duel");
    return this.mode;
  }

  /** Freezes the loop while a pause overlay or dialog owns the screen. */
  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  /** Advances countdown and tick clocks. Called once per frame by the scene. */
  update(deltaMs: number): void {
    if (this.online) {
      this.online.update();
      return;
    }
    if (this.frozen || this.phase === "over" || deltaMs <= 0) return;

    if (this.phase === "count") {
      this.countMs += deltaMs;
      while (this.countMs >= COUNT_STEP_MS && this.phase === "count") {
        this.countMs -= COUNT_STEP_MS;
        this.count -= 1;
        if (this.count <= 0) {
          this.phase = "playing";
          this.accumulator = 0;
          this.events.onHud?.();
          this.events.onToast?.("Go!");
        } else {
          this.events.onHud?.();
        }
      }
      // Still counting, or just finished: the next frame starts gameplay.
      return;
    }

    this.accumulator += deltaMs;
    let guard = 0;
    while (this.phase === "playing" && this.accumulator >= this.delay && guard < 8) {
      this.accumulator -= this.delay;
      this.step();
      guard += 1;
    }
  }

  queueDir(seat: number, dir: Dir): void {
    if (this.online) {
      if (seat === this.localSeat) this.online.sendLocalInput(dir);
      return;
    }
    if (this.phase !== "playing" && this.phase !== "count") return;
    if (seat !== 0 && seat !== 1) return;
    if (!this.alive[seat] || this.snakes[seat].length === 0 || this.isAuto(seat)) return;
    const queue = this.queues[seat];
    const last = queue.length > 0 ? (queue[queue.length - 1] ?? this.dirs[seat]) : this.dirs[seat];
    if (dir === last || dir === OPPOSITE[last]) return;
    if (queue.length < 2) queue.push(dir);
  }

  hintPath(): number[] {
    if (this.phase !== "playing") return [];
    return pathToFood(this.board(), 0);
  }

  toggleCheat(key: CheatKey): boolean {
    const on = !this.cheats[key];
    this.cheats[key] = on;
    if (on) this.cheated = true;
    this.events.onHud?.();
    return on;
  }

  disableCheats(): void {
    for (const key of CHEAT_KEYS) this.cheats[key] = false;
    this.events.onHud?.();
  }

  private anyCheat(): boolean {
    return CHEAT_KEYS.some((key) => this.cheats[key]);
  }

  private isFrozenSeat(seat: number): boolean {
    return this.cheats.freeze && this.twoPlayers && seat === 1;
  }

  private isAuto(seat: number): boolean {
    return (this.twoPlayers && seat === 1) || (this.cheats.auto && seat === 0);
  }

  private isGhost(seat: number): boolean {
    return this.cheats.ghost && seat === 0;
  }

  private rivalWillMove(seat: number): boolean {
    if (!this.twoPlayers) return false;
    return seat === 0 && this.alive[1];
  }

  private pointsFor(seat: number): number {
    const base = this.level.mods.includes("double") ? 20 : 10;
    return this.cheats.double && seat === 0 ? base * 2 : base;
  }

  private spawnFood(): number {
    return spawnFood(this.arena.size, this.walls, this.snakes, this.foodRng);
  }

  /** One authoritative rules tick, ported from the legacy step(). */
  private step(): void {
    this.tick += 1;
    const causes: Array<DeathCause | null> = [null, null];

    for (let position = 0; position < this.order.length; position += 1) {
      const seat = this.order[position] ?? 0;
      if (!this.alive[seat] || this.snakes[seat].length === 0) continue;
      if (this.isFrozenSeat(seat)) continue;

      if (this.isAuto(seat)) {
        const pick = botPick(this.board(), seat, this.botRng, this.cheats.auto && seat === 0);
        if (pick && pick !== OPPOSITE[this.dirs[seat]]) this.dirs[seat] = pick;
      } else if (this.queues[seat].length > 0) {
        const pick = this.queues[seat].shift();
        if (pick && pick !== OPPOSITE[this.dirs[seat]]) this.dirs[seat] = pick;
      }

      const check = canStep(this.board(), seat, this.dirs[seat], this.rivalWillMove(seat), this.isGhost(seat));
      if (check.die) {
        this.alive[seat] = false;
        causes[seat] = check.die;
        continue;
      }
      const head = check.ni ?? this.snakes[seat][0] ?? 0;
      this.snakes[seat].unshift(head);
      if (check.eat) {
        this.scores[seat] += this.pointsFor(seat);
        this.food = this.spawnFood();
      } else {
        this.snakes[seat].pop();
      }

      // Food magnet cheat: eat from one cell away.
      if (this.cheats.magnet && seat === 0 && this.food >= 0 && this.alive[seat]) {
        const from = this.snakes[seat][0] ?? 0;
        const size = this.arena.size;
        const distance =
          Math.abs((from % size) - (this.food % size)) +
          Math.abs(((from / size) | 0) - ((this.food / size) | 0));
        if (distance === 1) {
          this.scores[seat] += this.pointsFor(seat);
          this.snakes[seat].push(this.snakes[seat][this.snakes[seat].length - 1] ?? from);
          this.food = this.spawnFood();
        }
      }

      if (this.snakes[seat].length >= this.target) {
        this.finish({ type: "race", slot: seat }, seat);
        return;
      }
    }

    const alive = this.alive;
    if (!this.twoPlayers) {
      if (!alive[0]) {
        this.finish({ type: "crash", slot: 0, cause: causes[0] ?? "wall" }, -1);
        return;
      }
    } else if (!alive[0] && !alive[1]) {
      const length0 = this.snakes[0].length;
      const length1 = this.snakes[1].length;
      const winner =
        length0 > length1
          ? 0
          : length1 > length0
            ? 1
            : this.scores[0] > this.scores[1]
              ? 0
              : this.scores[1] > this.scores[0]
                ? 1
                : -1;
      this.finish({ type: "double" }, winner);
      return;
    } else if (!alive[0]) {
      this.finish({ type: "crash", slot: 0, cause: causes[0] ?? "wall" }, 1);
      return;
    } else if (!alive[1]) {
      this.finish({ type: "crash", slot: 1, cause: causes[1] ?? "wall" }, 0);
      return;
    }

    if (this.food < 0) {
      const length0 = this.snakes[0].length;
      const length1 = this.snakes[1].length;
      const winner = !this.twoPlayers
        ? 0
        : length0 > length1
          ? 0
          : length1 > length0
            ? 1
            : -1;
      this.finish({ type: "full" }, winner);
      return;
    }

    this.events.onHud?.();
  }

  private finish(end: SnakeEnd, winner: number): void {
    this.phase = "over";
    this.end = end;
    this.winner = winner;
    const won = winner === 0;
    let best = false;

    if (!this.cheated) {
      // An endless shortcut run must not fast-forward the campaign unlocks:
      // only extend progress for campaign wins, or once endless was reached
      // through the campaign itself.
      const endlessShortcut =
        this.levelIndex > CAMPAIGN_LEVELS && this.progress.unlocked <= CAMPAIGN_LEVELS;
      if (won && !endlessShortcut) {
        this.progress.unlocked = Math.max(
          this.progress.unlocked,
          Math.min(UNLOCKED_CAP, this.levelIndex + 1),
        );
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      }
      if (this.scores[0] > this.progress.bestScore) {
        this.progress.bestScore = this.scores[0];
        best = true;
      }
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onResult?.({
      level: this.levelIndex,
      won,
      winner,
      end,
      scores: [this.scores[0], this.scores[1]],
      lengths: [this.snakes[0].length, this.snakes[1].length],
      target: this.target,
      cheated: this.cheated,
      best,
      campaignComplete: won && this.levelIndex >= CAMPAIGN_LEVELS,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
    });
  }
}
