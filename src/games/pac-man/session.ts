/*
 * Pac Man play session: maze contents, Pac Man and ghost actors, frightened
 * mode, lives, score, cheats and campaign progress. Rules live in logic.ts;
 * the Phaser scene only renders this state and forwards input. No Phaser, no
 * DOM, so the loop is testable headlessly.
 *
 * Progress uses the gamespace.v2 namespace; the legacy pacManBest /
 * pacManCampaign_v1 keys are intentionally ignored.
 */
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  type Actor,
  type Dir,
  type GhostMode,
  type GhostState,
  type PacLevel,
  type Point,
  type Who,
  DIRS,
  GHOST_DEFS,
  MODES,
  OPPOSITE,
  advance,
  countDots,
  eyesDir,
  floatPos,
  hintPath as findHintPath,
  mazeRows,
  mulberry32,
  passTile,
  pickGhostDir,
  reverseNow,
} from "./logic";

const STORAGE_KEY = "gamespace.v2.pac-man";
const SCHEMA = 1;
const UNLOCKED_CAP = CAMPAIGN_LEVELS + 9999;

const PAC_MS = 160;
const PAC_FAST_MS = 112;
const GHOST_EYES_MS = 80;
const GHOST_HOUSE_MS = 150;
const DEFAULT_GHOST_MS = 190;
const READY_TIME = 2.2;
const RESPAWN_TIME = 1.5;
const DEATH_TIME = 1.35;

export type PacPhase = "ready" | "playing" | "dead" | "clear" | "over";

export type CheatKey = "god" | "speed" | "freeze" | "fright";
export const CHEAT_KEYS: readonly CheatKey[] = ["god", "speed", "freeze", "fright"];
export const CHEAT_LABELS: Record<CheatKey, string> = {
  god: "God mode",
  speed: "Speed boost",
  freeze: "Freeze ghosts",
  fright: "Always frightened",
};
export const CHEAT_DESCRIPTIONS: Record<CheatKey, string> = {
  god: "Ghosts cannot hurt you.",
  speed: "Pac-Man moves faster.",
  freeze: "Ghosts stop moving.",
  fright: "Ghosts stay blue and edible.",
};

export interface PacPlayer extends Actor {
  score: number;
  lives: number;
  alive: boolean;
  next: Dir;
}

export interface PacGhost extends Actor {
  i: number;
  active: boolean;
  state: GhostState;
  exitT: number;
  fright: boolean;
}

export interface PacResult {
  level: number;
  won: boolean;
  score: number;
  best: number;
  newBest: boolean;
  campaignComplete: boolean;
  endless: boolean;
  cheated: boolean;
}

export interface PacEvents {
  onHud?: () => void;
  onResult?: (result: PacResult) => void;
  onToast?: (message: string) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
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

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class PacSession {
  levelIndex = 1;
  level: PacLevel;
  tiles: string[] = [];
  spawns: [Point, Point] = [
    [5, 11],
    [13, 11],
  ];
  dotsLeft = 0;
  phase: PacPhase = "ready";
  readyT = READY_TIME;
  deadT = 0;
  frightT = 0;
  chain = 0;
  modeIdx = 0;
  modeT = 0;
  cheats: Record<CheatKey, boolean> = { god: false, speed: false, freeze: false, fright: false };
  cheated = false;
  pac: PacPlayer;
  ghosts: PacGhost[];

  private readonly events: PacEvents;
  private progress: Progress;
  private rng: () => number = mulberry32(1);
  private frozen = false;
  private dirty = false;

  constructor(events: PacEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.level = levelConfig(1);
    this.pac = {
      x: 0,
      y: 0,
      fx: 0,
      fy: 0,
      prog: 1,
      dir: "left",
      next: "left",
      score: 0,
      lives: 3,
      alive: true,
    };
    this.ghosts = GHOST_DEFS.map((_, i) => ({
      i,
      active: false,
      x: 0,
      y: 0,
      fx: 0,
      fy: 0,
      prog: 1,
      dir: "left",
      state: "house",
      exitT: 1e9,
      fright: false,
    }));
    // setup() never emits: the scene's session field is not assigned yet.
    this.setup(this.progress.unlocked, false);
  }

  /* ------------------------------- read state ------------------------------ */

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get finished(): boolean {
    return this.phase === "clear" || this.phase === "over";
  }

  get cheatState(): Readonly<Record<CheatKey, boolean>> {
    return this.cheats;
  }

  /* -------------------------------- lifecycle ------------------------------ */

  restart(): void {
    this.setup(this.levelIndex, false);
    this.emitHud();
  }

  next(): void {
    this.setup(this.levelIndex + 1, true);
    this.emitHud();
  }

  load(index: number): void {
    this.setup(index, false);
    this.emitHud();
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    for (const key of CHEAT_KEYS) this.cheats[key] = false;
    this.setup(1, false);
    this.emitHud();
  }

  /** Freezes the loop while a pause overlay or dialog owns the screen. */
  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  private setup(index: number, keepRun: boolean): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.tiles = mazeRows(this.level.maze);
    this.spawns = this.level.spawns;
    this.dotsLeft = countDots(this.tiles);
    this.phase = "ready";
    this.readyT = READY_TIME;
    this.deadT = 0;
    this.rng = mulberry32((this.levelIndex * 2654435761) >>> 0);
    if (!keepRun) {
      this.pac.score = 0;
      this.pac.lives = this.level.mods.lives;
      this.cheated = this.anyCheat();
    }
    this.placeActors();
    this.markDirty();
  }

  private placeActors(): void {
    const spawn = this.spawns[0];
    const pac = this.pac;
    pac.x = spawn[0];
    pac.y = spawn[1];
    pac.fx = spawn[0];
    pac.fy = spawn[1];
    pac.prog = 1;
    pac.dir = "left";
    pac.next = "left";
    pac.alive = true;

    const active = this.level.mods.ghosts;
    const exitScale = this.level.ghost.exit || 1;
    this.ghosts.forEach((ghost, i) => {
      const def = GHOST_DEFS[i];
      if (!def) return;
      ghost.active = i < active;
      ghost.x = def.home[0];
      ghost.y = def.home[1];
      ghost.fx = ghost.x;
      ghost.fy = ghost.y;
      ghost.prog = 1;
      ghost.dir = "left";
      ghost.state = ghost.active && def.exit === 0 ? "out" : "house";
      ghost.exitT = ghost.active ? Math.max(0, def.exit * exitScale) : 1e9;
      ghost.fright = false;
    });
    this.frightT = 0;
    this.chain = 0;
    this.modeIdx = 0;
    this.modeT = 0;
  }

  /* -------------------------------- gameplay ------------------------------- */

  queueDir(dir: Dir): void {
    if (this.phase !== "playing" && this.phase !== "ready") return;
    if (!this.pac.alive) return;
    this.pac.next = dir;
    if (
      dir === OPPOSITE[this.pac.dir] &&
      this.phase === "playing" &&
      this.pac.prog > 0 &&
      this.pac.prog < 1
    ) {
      reverseNow(this.pac);
    }
  }

  hintPath(): Point[] {
    if ((this.phase !== "playing" && this.phase !== "ready") || !this.pac.alive) return [];
    return findHintPath(this.tiles, [this.pac.x, this.pac.y]);
  }

  /** One simulation step. `dt` is seconds, like the legacy sim(dt). */
  update(dt: number): void {
    if (this.frozen || dt <= 0) return;

    if (this.phase === "ready") {
      this.readyT -= dt;
      if (this.readyT <= 0) {
        this.phase = "playing";
        this.toast("Go!");
        this.markDirty();
      }
      this.flush();
      return;
    }
    if (this.phase === "dead") {
      this.deadT -= dt;
      if (this.deadT <= 0) this.afterDeath();
      this.flush();
      return;
    }
    if (this.phase !== "playing") return;

    // Frightened mode and the scatter/chase clock.
    if (this.cheats.fright) {
      this.frightT = Math.max(this.frightT, 5);
      for (const ghost of this.ghosts) {
        if (ghost.active && ghost.state === "out") ghost.fright = true;
      }
    } else if (this.frightT > 0) {
      this.frightT -= dt;
      if (this.frightT <= 0) {
        this.frightT = 0;
        this.chain = 0;
        for (const ghost of this.ghosts) ghost.fright = false;
      }
    }
    if (this.frightT <= 0) {
      this.modeT += dt;
      const mode = MODES[this.modeIdx];
      if (mode && this.modeT >= mode[1]) {
        this.modeT = 0;
        this.modeIdx = (this.modeIdx + 1) % MODES.length;
        for (const ghost of this.ghosts) if (ghost.state === "out") reverseNow(ghost);
      }
    }

    if (!this.cheats.freeze) {
      for (const ghost of this.ghosts) {
        if (ghost.active && ghost.state === "house" && ghost.exitT > 0) ghost.exitT -= dt;
      }
    }

    if (this.pac.alive) {
      this.moveActor(this.pac, this.pacMs(), "pac", dt, () => this.decidePac(), () => this.arrivePac());
    }
    if (this.phase !== "playing") {
      this.flush();
      return;
    }

    if (!this.cheats.freeze) {
      for (const ghost of this.ghosts) {
        if (!ghost.active) continue;
        const who: Who = ghost.state === "out" ? "out" : ghost.state;
        this.moveActor(ghost, this.ghostMs(ghost), who, dt, () => this.decideGhost(ghost), () =>
          this.arriveGhost(ghost),
        );
        if (this.phase !== "playing") break;
      }
    }
    if (this.phase === "playing") this.collide();
    this.flush();
  }

  private moveActor(
    actor: Actor,
    msPerTile: number,
    who: Who,
    dt: number,
    decide: () => Dir | null,
    arrive: () => void,
  ): void {
    advance(actor, msPerTile, dt, {
      tiles: this.tiles,
      who,
      decide,
      arrive,
      isPlaying: () => this.phase === "playing",
    });
  }

  private pacMs(): number {
    return this.cheats.speed ? PAC_FAST_MS : PAC_MS;
  }

  private ghostMs(ghost: PacGhost): number {
    if (ghost.state === "eyes") return GHOST_EYES_MS;
    if (ghost.state === "house") return GHOST_HOUSE_MS;
    const base = this.level.ghost.ms || DEFAULT_GHOST_MS;
    return ghost.fright ? base * 1.5 : base;
  }

  private decidePac(): Dir | null {
    const pac = this.pac;
    const tryDir = (dir: Dir): Dir | null => {
      const delta = DIRS[dir];
      return passTile(this.tiles, pac.x + delta[0], pac.y + delta[1], "pac") ? dir : null;
    };
    return tryDir(pac.next) ?? tryDir(pac.dir);
  }

  private arrivePac(): void {
    const pac = this.pac;
    const cell = this.tiles[pac.y]?.[pac.x];
    if (cell !== "." && cell !== "o") return;
    this.setTile(pac.x, pac.y, " ");
    this.dotsLeft -= 1;
    pac.score += cell === "o" ? 50 : 10;
    if (cell === "o") this.startFright();
    this.markDirty();
    if (this.dotsLeft <= 0) this.doClear();
  }

  private setTile(x: number, y: number, value: string): void {
    const row = this.tiles[y];
    if (!row) return;
    this.tiles[y] = row.slice(0, x) + value + row.slice(x + 1);
  }

  private startFright(): void {
    this.frightT = this.level.ghost.fright || 7;
    this.chain = 0;
    for (const ghost of this.ghosts) {
      if (ghost.active && ghost.state === "out") {
        ghost.fright = true;
        reverseNow(ghost);
      }
    }
    this.toast("Power up! Hunt the ghosts!");
    this.markDirty();
  }

  private anchor(): { x: number; y: number; dir: Dir } {
    return { x: this.pac.x, y: this.pac.y, dir: this.pac.dir };
  }

  private decideGhost(ghost: PacGhost): Dir | null {
    if (!ghost.active) return null;
    if (ghost.state === "eyes") return eyesDir(this.tiles, ghost.x, ghost.y, ghost.dir);
    if (ghost.state === "house") {
      if (ghost.exitT > 0) return null;
      if (ghost.x < 9) return "right";
      if (ghost.x > 9) return "left";
      return "up";
    }
    const mode: GhostMode = MODES[this.modeIdx]?.[0] ?? "chase";
    return pickGhostDir(this.tiles, ghost, ghost.i, mode, this.modeT, this.anchor(), this.rng);
  }

  private arriveGhost(ghost: PacGhost): void {
    if (!ghost.active) return;
    if (ghost.state === "eyes" && this.tiles[ghost.y]?.[ghost.x] === "G") {
      ghost.state = "house";
      ghost.exitT = 1.2;
      ghost.fright = false;
      ghost.dir = "up";
      this.markDirty();
    } else if (ghost.state === "house" && ghost.y <= 5) {
      ghost.state = "out";
      ghost.fright = this.cheats.fright;
      ghost.dir = this.rng() < 0.5 ? "left" : "right";
      this.markDirty();
    }
  }

  private collide(): void {
    if (!this.pac.alive) return;
    const pacPos = floatPos(this.pac);
    for (const ghost of this.ghosts) {
      if (!ghost.active || ghost.state !== "out") continue;
      const ghostPos = floatPos(ghost);
      if (Math.abs(pacPos.x - ghostPos.x) >= 0.58 || Math.abs(pacPos.y - ghostPos.y) >= 0.58) continue;
      if (ghost.fright) {
        this.chain = Math.min(4, this.chain + 1);
        const points = 200 * Math.pow(2, this.chain - 1);
        this.pac.score += points;
        ghost.state = "eyes";
        ghost.fright = false;
        this.toast(`+${points} - ghost eaten!`);
        this.markDirty();
      } else if (!this.cheats.god) {
        this.killPac();
        return;
      }
    }
  }

  private killPac(): void {
    this.pac.lives -= 1;
    if (this.pac.lives <= 0) {
      this.pac.lives = 0;
      this.pac.alive = false;
    }
    this.phase = "dead";
    this.deadT = DEATH_TIME;
    this.markDirty();
  }

  private afterDeath(): void {
    if (!this.pac.alive) {
      this.finish();
      return;
    }
    this.placeActors();
    this.phase = "ready";
    this.readyT = RESPAWN_TIME;
    this.markDirty();
  }

  private doClear(): void {
    this.phase = "clear";
    this.pac.score += 500;
    const newBest = this.commitProgress(true);
    this.markDirty();
    this.toast(`Level ${this.levelIndex} clear! +500`);
    this.events.onResult?.({
      level: this.levelIndex,
      won: true,
      score: this.pac.score,
      best: this.progress.bestScore,
      newBest,
      campaignComplete: this.levelIndex >= CAMPAIGN_LEVELS,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
      cheated: this.cheated,
    });
  }

  private finish(): void {
    this.phase = "over";
    const newBest = this.commitProgress(false);
    this.markDirty();
    this.events.onResult?.({
      level: this.levelIndex,
      won: false,
      score: this.pac.score,
      best: this.progress.bestScore,
      newBest,
      campaignComplete: false,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
      cheated: this.cheated,
    });
  }

  /** Records best score/level and unlocks on clear. Cheat runs save nothing. */
  private commitProgress(cleared: boolean): boolean {
    let newBest = false;
    if (!this.cheated) {
      if (cleared) {
        this.progress.unlocked = Math.max(
          this.progress.unlocked,
          Math.min(UNLOCKED_CAP, this.levelIndex + 1),
        );
      }
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
      if (this.pac.score > this.progress.bestScore) {
        this.progress.bestScore = this.pac.score;
        newBest = true;
      }
    }
    saveProgress(this.progress);
    return newBest;
  }

  /* --------------------------------- cheats -------------------------------- */

  private anyCheat(): boolean {
    return CHEAT_KEYS.some((key) => this.cheats[key]);
  }

  toggleCheat(key: CheatKey): boolean {
    const on = !this.cheats[key];
    this.cheats[key] = on;
    if (on) this.cheated = true;
    if (key === "fright" && !on) {
      this.frightT = 0;
      for (const ghost of this.ghosts) ghost.fright = false;
    }
    this.markDirty();
    this.flush();
    return on;
  }

  disableCheats(): void {
    for (const key of CHEAT_KEYS) this.cheats[key] = false;
    this.frightT = 0;
    for (const ghost of this.ghosts) ghost.fright = false;
    this.markDirty();
    this.flush();
  }

  addScoreCheat(): void {
    this.cheated = true;
    this.pac.score += 1000;
    this.toast("+1000 (cheat)");
    this.markDirty();
    this.flush();
  }

  addLifeCheat(): void {
    this.cheated = true;
    this.pac.lives = Math.min(6, this.pac.lives + 1);
    this.pac.alive = true;
    this.toast("+1 life (cheat)");
    this.markDirty();
    this.flush();
  }

  skipLevelCheat(): void {
    if (this.phase !== "playing" && this.phase !== "ready") return;
    this.cheated = true;
    for (let y = 0; y < this.tiles.length; y += 1) {
      const row = this.tiles[y];
      if (row) this.tiles[y] = row.split(".").join(" ").split("o").join(" ");
    }
    this.dotsLeft = 0;
    this.doClear();
    this.flush();
  }

  /* -------------------------------- plumbing ------------------------------- */

  private markDirty(): void {
    this.dirty = true;
  }

  private flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    this.events.onHud?.();
  }

  private emitHud(): void {
    this.dirty = false;
    this.events.onHud?.();
  }

  private toast(message: string): void {
    this.events.onToast?.(message);
  }
}
