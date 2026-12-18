/*
 * Piano Tiles campaign session: the falling chart, hit judging, strikes,
 * duel bot, cheats, pause-safe clock and saved progress. Ported from the
 * singleplayer/VS-bot flow in Gaming/piano-tiles.js. No Phaser, no DOM.
 */
import {
  MAX_LEVEL,
  STRIKES,
  TILE_H,
  WIN_ACCURACY,
  ZONE_BOT,
  ZONE_CENTER,
  ZONE_TOP,
  type Judgment,
  type PianoTilesLevel,
  botMissForLevel,
  clamp,
  distAt,
  judge,
  mulberry32,
} from "./logic";
import { levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.piano-tiles";
const SCHEMA = 1;

export type PianoTilesMode = "solo" | "bot";
export type CheatKey = "auto" | "slow" | "wide" | "shield" | "nerf" | "hint";
export type RoundEndReason = "complete" | "strikes" | "cheat";
export type Side = 0 | 1;
export type TapOutcome = Judgment | "wrong" | null;

export interface PianoTilesProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  bestScore: number;
}

export interface PianoTilesPlayer {
  name: string;
  score: number;
  combo: number;
  maxCombo: number;
  hits: number;
  perfect: number;
  good: number;
  misses: number;
  strikes: number;
}

export interface FallingTile {
  i: number;
  lane: number;
  owner: Side;
  /** Top edge in board space. */
  y: number;
  done: "hit" | "gone" | null;
  botOffset: number;
  /** Seeded roll reused when the nerf cheat is toggled mid-round. */
  botRoll: number;
  botSkip: boolean;
  botTried: boolean;
  autoTried: boolean;
}

export interface PianoTilesResult {
  level: number;
  mode: PianoTilesMode;
  endless: boolean;
  /** -1 draw/loss, else the winning side. */
  winner: number;
  reason: RoundEndReason;
  cleared: boolean;
  cheated: boolean;
  newBest: boolean;
  targetScore: number;
  song: number;
  players: [PianoTilesPlayer, PianoTilesPlayer];
}

export interface PianoTilesEvents {
  onHud?: () => void;
  onResult?: (result: PianoTilesResult) => void;
}

function mkPlayer(name: string): PianoTilesPlayer {
  return {
    name,
    score: 0,
    combo: 0,
    maxCombo: 0,
    hits: 0,
    perfect: 0,
    good: 0,
    misses: 0,
    strikes: 0,
  };
}

export function freshProgress(): PianoTilesProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, bestScore: 0 };
}

export function loadProgress(): PianoTilesProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as
      | Partial<PianoTilesProgress>
      | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clamp(Math.trunc(Number(raw.unlocked)) || 1, 1, MAX_LEVEL),
      bestLevel: clamp(Math.trunc(Number(raw.bestLevel)) || 0, 0, MAX_LEVEL),
      bestScore: Math.max(0, Math.trunc(Number(raw.bestScore)) || 0),
    };
  } catch {
    return freshProgress();
  }
}

export function saveProgress(progress: PianoTilesProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** Campaign state for one Piano Tiles run (solo or versus the bot). */
export class PianoTilesSession {
  levelIndex: number;
  level: PianoTilesLevel = levelConfig(1);
  mode: PianoTilesMode = "bot";
  chart: number[] = [];
  tiles: FallingTile[] = [];
  players: [PianoTilesPlayer, PianoTilesPlayer] = [mkPlayer("You"), mkPlayer("Bot")];
  first: Side = 0;
  resolved = 0;
  simT = 0;
  over = false;
  result: PianoTilesResult | null = null;
  cheats: Record<CheatKey, boolean> = {
    auto: false,
    slow: false,
    wide: false,
    shield: false,
    nerf: false,
    hint: false,
  };
  cheated = false;

  private progress: PianoTilesProgress;
  private readonly events: PianoTilesEvents;
  private frozen = false;

  /*
   * The constructor only reads state. HUD/result callbacks fire from actions,
   * so the scene's `this.session` is always assigned first (migration brief
   * pitfall: never emit from a constructor).
   */
  constructor(events: PianoTilesEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.load(this.levelIndex);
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

  get paused(): boolean {
    return this.frozen;
  }

  anyCheat(): boolean {
    return Object.values(this.cheats).some(Boolean);
  }

  ownerOf(index: number): Side {
    if (this.mode === "solo") return 0;
    return ((this.first + index) % 2) as Side;
  }

  ownedCount(side: Side): number {
    if (this.mode === "solo") return side === 0 ? this.chart.length : 0;
    let count = 0;
    for (let i = 0; i < this.chart.length; i += 1) {
      if (this.ownerOf(i) === side) count += 1;
    }
    return count;
  }

  accuracy(side: Side): number {
    const owned = this.ownedCount(side);
    return owned > 0 ? this.players[side].hits / owned : 0;
  }

  canNavigate(index: number): boolean {
    return index >= 1 && index <= this.progress.unlocked;
  }

  goTo(index: number): boolean {
    if (!this.canNavigate(index)) return false;
    this.load(index);
    return true;
  }

  next(): boolean {
    return this.goTo(this.levelIndex + 1);
  }

  previous(): boolean {
    return this.goTo(this.levelIndex - 1);
  }

  restart(): void {
    this.load(this.levelIndex);
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.load(1);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatJump(index: number): void {
    this.load(index);
    this.cheated = true;
  }

  setMode(mode: PianoTilesMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  toggleMode(): PianoTilesMode {
    this.setMode(this.mode === "bot" ? "solo" : "bot");
    return this.mode;
  }

  setFrozen(frozen: boolean): void {
    this.frozen = frozen;
  }

  /** Loads a level and resets the round. Emits nothing so callers sync once. */
  load(index: number): void {
    this.levelIndex = clamp(Math.trunc(index) || 1, 1, MAX_LEVEL);
    this.level = levelConfig(this.levelIndex);
    this.chart = this.level.sequence.slice();

    const random = mulberry32((this.levelIndex * 2654435761) >>> 0);
    this.first = this.mode === "solo" ? 0 : random() < 0.5 ? 0 : 1;
    const botMiss = botMissForLevel(this.levelIndex);
    this.tiles = this.chart.map((lane, i) => {
      const botRoll = random();
      return {
        i,
        lane,
        owner: this.ownerOf(i),
        y: -this.level.gap * (i + 1),
        done: null,
        botOffset: random() * 46 - 20,
        botRoll,
        botSkip: botRoll < (this.cheats.nerf ? 0.5 : botMiss),
        botTried: false,
        autoTried: false,
      };
    });
    this.players = [mkPlayer("You"), mkPlayer(this.mode === "bot" ? "Bot" : "-")];
    this.resolved = 0;
    this.simT = 0;
    this.over = false;
    this.result = null;
    this.cheated = this.anyCheat();
  }

  /**
   * Advances the falling chart by `dt` seconds. Positions stay a pure
   * function of simT, exactly like the legacy RAF loop.
   */
  tick(dt: number): void {
    if (this.over || this.frozen || !(dt > 0)) return;
    this.simT += dt * (this.cheats.slow ? 0.6 : 1);
    const motion = this.level;
    for (const tile of this.tiles) {
      tile.y = -this.level.gap * (tile.i + 1) + distAt(this.simT, motion);
    }

    if (this.cheats.auto) {
      for (const tile of this.tiles) {
        if (tile.done || tile.owner !== 0 || tile.autoTried) continue;
        if (tile.y + TILE_H / 2 >= ZONE_CENTER - 4) {
          tile.autoTried = true;
          this.tap(tile.lane, 0);
          if (this.over) return;
        }
      }
    }

    if (this.mode === "bot") {
      for (const tile of this.tiles) {
        if (tile.done || tile.owner !== 1 || tile.botTried) continue;
        if (tile.y + TILE_H / 2 >= ZONE_CENTER + tile.botOffset) {
          tile.botTried = true;
          if (!tile.botSkip) this.tap(tile.lane, 1);
          if (this.over) return;
        }
      }
    }

    const missLine = ZONE_CENTER + this.level.window.good + 8;
    for (const tile of this.tiles) {
      if (tile.done) continue;
      if (tile.y + TILE_H / 2 <= missLine) continue;
      this.resolve(tile, "miss");
      if (this.over) return;
    }
  }

  /**
   * Taps a lane for a side. Picks the nearest unresolved tile in the hit
   * zone (legacy fix: the lowest tile wins, not the first one).
   */
  tap(lane: number, actor: Side = 0): TapOutcome {
    if (this.over || this.frozen) return null;
    if (!Number.isInteger(lane) || lane < 0 || lane >= 4) return null;
    let target: FallingTile | null = null;
    for (const tile of this.tiles) {
      if (tile.done || tile.lane !== lane || tile.owner !== actor) continue;
      const center = tile.y + TILE_H / 2;
      if (center >= ZONE_TOP - 20 && center <= ZONE_BOT + 6) {
        if (!target || tile.y > target.y) target = tile;
      }
    }
    if (!target) {
      this.wrongTap(actor);
      return "wrong";
    }
    const wide = this.cheats.wide && actor === 0 ? 1.8 : 1;
    const outcome = judge(target.y + TILE_H / 2 - ZONE_CENTER, wide, this.level.window);
    if (outcome === "miss") {
      this.wrongTap(actor);
      return "wrong";
    }
    this.resolve(target, outcome);
    return outcome;
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    if (this.cheats[key]) this.cheated = true;
    if (key === "nerf") {
      const botMiss = botMissForLevel(this.levelIndex);
      for (const tile of this.tiles) {
        if (tile.owner === 1 && !tile.botTried) {
          tile.botSkip = tile.botRoll < (this.cheats.nerf ? 0.5 : botMiss);
        }
      }
    }
    this.events.onHud?.();
    return this.cheats[key];
  }

  /** Cheat: finish the song as a win. */
  forceWin(): void {
    if (this.over) return;
    this.cheated = true;
    this.finish("cheat", -1);
  }

  /** First unresolved tile of the player, used by the hint cheat. */
  hintTile(): FallingTile | null {
    for (const tile of this.tiles) {
      if (!tile.done && tile.owner === 0) return tile;
    }
    return null;
  }

  private wrongTap(actor: Side): void {
    if (this.over) return;
    const player = this.players[actor];
    player.combo = 0;
    if (!(this.cheats.shield && actor === 0)) player.strikes += 1;
    if (player.strikes >= STRIKES) {
      this.finish("strikes", actor);
      return;
    }
    this.events.onHud?.();
  }

  /** Applies one judged tile (ported legacy "res" action). */
  private resolve(tile: FallingTile, outcome: Judgment): void {
    if (tile.done || this.over) return;
    tile.done = outcome === "miss" ? "gone" : "hit";
    this.resolved += 1;
    const player = this.players[tile.owner];
    if (outcome === "miss") {
      player.misses += 1;
      player.combo = 0;
      if (!(this.cheats.shield && tile.owner === 0)) player.strikes += 1;
    } else {
      player.hits += 1;
      player.combo += 1;
      player.maxCombo = Math.max(player.maxCombo, player.combo);
      if (outcome === "perfect") {
        player.perfect += 1;
        player.score += 100 + Math.min(40, player.combo * 4);
      } else {
        player.good += 1;
        player.score += 60 + Math.min(20, player.combo * 2);
      }
    }
    if (player.strikes >= STRIKES) {
      this.finish("strikes", tile.owner);
      return;
    }
    if (this.resolved >= this.chart.length) {
      this.finish("complete", -1);
      return;
    }
    this.events.onHud?.();
  }

  private winnerFor(reason: RoundEndReason, striker: Side | -1): number {
    if (reason === "cheat") return 0;
    if (this.mode === "solo") {
      const player = this.players[0];
      const accuracy = this.chart.length > 0 ? player.hits / this.chart.length : 0;
      const reached = player.score >= this.level.targetScore;
      return reason === "complete" && (reached || accuracy >= WIN_ACCURACY) ? 0 : -1;
    }
    if (reason === "strikes" && striker >= 0) return 1 - striker;
    const a = this.players[0].score;
    const b = this.players[1].score;
    return a === b ? -1 : a > b ? 0 : 1;
  }

  private finish(reason: RoundEndReason, striker: Side | -1): void {
    if (this.over) return;
    this.over = true;
    const winner = this.winnerFor(reason, striker);
    const cleared = winner === 0;
    let newBest = false;

    if (!this.cheated) {
      const score = this.players[0].score;
      if (score > this.progress.bestScore) {
        this.progress.bestScore = score;
        newBest = true;
      }
      if (cleared) {
        this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex);
        this.progress.unlocked = Math.max(
          this.progress.unlocked,
          Math.min(MAX_LEVEL, this.levelIndex + 1),
        );
      }
      saveProgress(this.progress);
    }

    const result: PianoTilesResult = {
      level: this.levelIndex,
      mode: this.mode,
      endless: this.level.endless,
      winner,
      reason,
      cleared,
      cheated: this.cheated,
      newBest,
      targetScore: this.level.targetScore,
      song: this.chart.length,
      players: [{ ...this.players[0] }, { ...this.players[1] }],
    };
    this.result = result;
    this.events.onHud?.();
    this.events.onResult?.(result);
  }
}
