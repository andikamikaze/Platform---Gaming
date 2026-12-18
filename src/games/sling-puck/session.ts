/*
 * Sling Puck campaign session: round state, AI turns, cheats, score and
 * progress. Rules/physics live in logic.ts; this file is the play state
 * around them. Progress uses the gamespace.v2 namespace (legacy keys are
 * intentionally ignored).
 */
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  BOARD_HEIGHT,
  FIXED_DT,
  OPEN_LOCK,
  PUCK_RADIUS,
  SPEED_CAP,
  WALL_MID,
  WALL_TOP,
  aiChooseShot,
  allStopped,
  buildRound,
  clamp,
  gapTargets,
  halfCounts,
  lineClear,
  sideOf,
  stepWorld,
  type Bumper,
  type Puck,
  type RandomFn,
  type Side,
  type SlingPuckLevelData,
} from "./logic";
import { CAMPAIGN_LEVELS, generateEndless, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.sling-puck";
const SCHEMA = 1;

export const LOCAL_SIDE: Side = 0;

export type Phase = "playing" | "over";

export interface SlingPuckScore {
  wins: number;
  losses: number;
}

export interface RoundResult {
  level: number;
  name: string;
  won: boolean;
  time: number;
  shots: number;
  assisted: boolean;
  best: boolean;
  campaignComplete: boolean;
}

export interface SlingPuckEvents {
  onHud?: () => void;
  onRoundEnd?: (result: RoundResult) => void;
}

export interface AimHint {
  index: number;
  angle: number;
}

interface Progress {
  schema: number;
  unlocked: number;
  bestTime: number | null;
  wins: number;
  losses: number;
}

export class SlingPuckSession {
  levelIndex = 1;
  level: SlingPuckLevelData = levelConfig(1);
  gap: [number, number] = [0, 0];
  bumpers: Bumper[] = [];
  pucks: Puck[] = [];
  elapsed = 0;
  shots: [number, number] = [0, 0];
  lock: [number, number] = [0, 0];
  first: Side = 0;
  phase: Phase = "playing";
  winner: Side | null = null;
  winTime = 0;
  aiAt = 0;
  cheats = { slow: false, freeze: false, aim: false };
  score: SlingPuckScore = { wins: 0, losses: 0 };

  private progress: Progress;
  private accumulator = 0;
  private assisted = false;
  private practice = false;
  private tallied = false;
  private readonly events: SlingPuckEvents;
  private readonly random: RandomFn;

  constructor(events: SlingPuckEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    this.score = { wins: this.progress.wins, losses: this.progress.losses };
    // start() must not emit HUD/round events: the scene is not assigned yet.
    this.start(this.progress.unlocked);
  }

  get bestTime(): number | null {
    return this.progress.bestTime;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get counts(): [number, number] {
    return halfCounts(this.pucks);
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  start(index: number, seedOverride?: number): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level =
      this.levelIndex > CAMPAIGN_LEVELS
        ? generateEndless(this.levelIndex, seedOverride)
        : levelConfig(this.levelIndex);
    const round = buildRound(this.level);
    this.gap = round.gap;
    this.bumpers = round.bumpers;
    this.pucks = round.pucks;
    this.elapsed = 0;
    this.shots = [0, 0];
    this.accumulator = 0;
    this.phase = "playing";
    this.winner = null;
    this.winTime = 0;
    this.assisted = false;
    this.practice = false;
    this.tallied = false;

    this.first = this.random() < 0.5 ? 0 : 1;
    this.lock = [this.first === 0 ? 0 : OPEN_LOCK, this.first === 1 ? 0 : OPEN_LOCK];
    const ai = this.level.ai;
    this.aiAt =
      this.first === 1
        ? 0.4 + this.random() * 0.4
        : OPEN_LOCK + ai.delayMin + this.random() * Math.max(0.2, ai.delayMax - ai.delayMin);
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.score = { wins: 0, losses: 0 };
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Legacy "new": reload the campaign level or reroll an endless layout. */
  newLevel(): void {
    if (this.endless) {
      this.start(this.levelIndex, ((this.random() * 0x7fffffff) | 0) >>> 0);
    } else {
      this.start(this.levelIndex);
    }
    this.events.onHud?.();
  }

  /** Loads any level for practice; progress is never saved. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
    this.events.onHud?.();
  }

  /** Advances the clock, fixed-step physics and the AI. */
  advance(dtReal: number, dragging = false): void {
    if (this.phase !== "playing") return;
    const scale = this.cheats.slow ? 0.45 : 1;
    this.elapsed += dtReal * scale;
    this.accumulator += dtReal * scale;
    let steps = 0;
    while (this.accumulator >= FIXED_DT && steps < 6) {
      stepWorld(this.pucks, this.gap, this.bumpers);
      this.accumulator -= FIXED_DT;
      steps += 1;
    }
    if (steps >= 6) this.accumulator = 0;
    this.aiTick();
    if (!dragging && allStopped(this.pucks)) this.checkWin();
  }

  grabbable(side: Side): number[] {
    const out: number[] = [];
    if (this.phase !== "playing") return out;
    this.pucks.forEach((puck, index) => {
      if (
        sideOf(puck.y) === side &&
        puck.vx * puck.vx + puck.vy * puck.vy < 625 &&
        this.elapsed >= this.lock[side]
      ) {
        out.push(index);
      }
    });
    return out;
  }

  /** Applies a launch to a puck on the local side. Returns false when invalid. */
  sling(index: number, vx: number, vy: number): boolean {
    if (this.phase !== "playing") return false;
    const puck = this.pucks[index];
    if (!puck || sideOf(puck.y) !== LOCAL_SIDE) return false;
    if (puck.vx * puck.vx + puck.vy * puck.vy > 625) return false;
    if (this.elapsed < this.lock[LOCAL_SIDE]) return false;
    if (!Number.isFinite(vx) || !Number.isFinite(vy)) return false;
    const speed = Math.hypot(vx, vy);
    if (speed < 40) return false;
    const cap = speed > SPEED_CAP ? SPEED_CAP / speed : 1;
    puck.vx = vx * cap;
    puck.vy = vy * cap;
    this.shots[LOCAL_SIDE] += 1;
    return true;
  }

  angleToGap(index: number): number {
    const puck = this.pucks[index];
    if (!puck) return -Math.PI / 2;
    return Math.atan2(WALL_MID - puck.y, (this.gap[0] + this.gap[1]) / 2 - puck.x);
  }

  /** One-shot aim assist: first own puck with a clear lane, else the gap centre. */
  hint(): AimHint | null {
    const list = this.grabbable(LOCAL_SIDE);
    if (list.length === 0) return null;
    this.assisted = true;
    const targets = gapTargets(this.gap);
    for (const index of list) {
      const puck = this.pucks[index];
      if (!puck) continue;
      for (const target of targets) {
        if (lineClear(puck.x, puck.y, target.x, target.y, this.bumpers, PUCK_RADIUS + 2)) {
          return { index, angle: Math.atan2(target.y - puck.y, target.x - puck.x) };
        }
      }
    }
    const index = list[0];
    const puck = index === undefined ? undefined : this.pucks[index];
    if (index === undefined || !puck) return null;
    return { index, angle: this.angleToGap(index) };
  }

  toggleSlow(): boolean {
    this.cheats.slow = !this.cheats.slow;
    if (this.cheats.slow) this.assisted = true;
    this.events.onHud?.();
    return this.cheats.slow;
  }

  toggleFreeze(): boolean {
    this.cheats.freeze = !this.cheats.freeze;
    if (this.cheats.freeze) this.assisted = true;
    this.events.onHud?.();
    return this.cheats.freeze;
  }

  toggleAim(): boolean {
    this.cheats.aim = !this.cheats.aim;
    if (this.cheats.aim) this.assisted = true;
    this.events.onHud?.();
    return this.cheats.aim;
  }

  /** Cheat: sling the first own puck that has a clear lane at 600 speed. */
  cheatSling(): boolean {
    if (this.phase !== "playing") return false;
    this.assisted = true;
    const targets = gapTargets(this.gap);
    const list = this.grabbable(LOCAL_SIDE);
    if (list.length === 0) return false;
    let pick = list[0];
    let target = targets[1];
    outer: for (const index of list) {
      const puck = this.pucks[index];
      if (!puck) continue;
      for (const candidate of targets) {
        if (lineClear(puck.x, puck.y, candidate.x, candidate.y, this.bumpers, PUCK_RADIUS + 2)) {
          pick = index;
          target = candidate;
          break outer;
        }
      }
    }
    if (pick === undefined || !target) return false;
    const puck = this.pucks[pick];
    if (!puck) return false;
    const distance = Math.hypot(target.x - puck.x, target.y - puck.y) || 1;
    return this.sling(pick, ((target.x - puck.x) / distance) * 600, ((target.y - puck.y) / distance) * 600);
  }

  /** Cheat: teleport every puck in your half to the other side. */
  cheatClear(): boolean {
    if (this.phase !== "playing") return false;
    this.assisted = true;
    const mine = this.pucks.filter((puck) => sideOf(puck.y) === LOCAL_SIDE);
    for (const puck of mine) {
      puck.y = BOARD_HEIGHT - puck.y;
      puck.vx = 0;
      puck.vy = 0;
    }
    for (let pass = 0; pass < 10; pass += 1) {
      for (const puck of mine) {
        puck.x = clamp(puck.x, ARENA_LEFT + puck.r, ARENA_RIGHT - puck.r);
        puck.y = clamp(puck.y, ARENA_TOP + puck.r, WALL_TOP - puck.r);
        for (const bumper of this.bumpers) {
          const dx = puck.x - bumper.x;
          const dy = puck.y - bumper.y;
          const distance = Math.hypot(dx, dy);
          const min = puck.r + bumper.r + 1;
          if (distance < min && distance > 0) {
            puck.x = bumper.x + (dx / distance) * min;
            puck.y = bumper.y + (dy / distance) * min;
          }
        }
        for (const other of this.pucks) {
          if (other === puck) continue;
          const dx = puck.x - other.x;
          const dy = puck.y - other.y;
          const distance = Math.hypot(dx, dy);
          const min = puck.r + other.r + 1;
          if (distance < min && distance > 0) {
            puck.x = other.x + (dx / distance) * min;
            puck.y = other.y + (dy / distance) * min;
          }
        }
      }
    }
    this.checkWin();
    return true;
  }

  private aiTick(): void {
    if (this.phase !== "playing") return;
    if (this.cheats.freeze) {
      this.aiAt = this.elapsed + 0.5;
      return;
    }
    if (this.elapsed < this.aiAt) return;
    if (this.elapsed < this.lock[1]) {
      this.aiAt = this.lock[1] + 0.3;
      return;
    }
    const shot = aiChooseShot(this.pucks, this.gap, this.bumpers, this.level.ai, this.random);
    if (!shot) {
      this.aiAt = this.elapsed + 0.4;
      return;
    }
    const puck = this.pucks[shot.index];
    if (!puck) return;
    puck.vx = shot.vx;
    puck.vy = shot.vy;
    this.shots[1] += 1;
    const ai = this.level.ai;
    this.aiAt =
      this.elapsed +
      Math.max(0.5, ai.delayMin) +
      this.random() * Math.max(0.2, ai.delayMax - ai.delayMin);
  }

  private checkWin(): void {
    if (this.phase !== "playing") return;
    const counts = halfCounts(this.pucks);
    const winner: Side | null = counts[0] === 0 ? 0 : counts[1] === 0 ? 1 : null;
    if (winner === null) return;
    this.phase = "over";
    this.winner = winner;
    this.winTime = this.elapsed;
    this.finishRound();
  }

  private finishRound(): void {
    if (this.tallied) return;
    this.tallied = true;
    const won = this.winner === LOCAL_SIDE;
    let newBest = false;
    if (!this.practice) {
      if (won) {
        this.score.wins += 1;
        this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
        if (!this.assisted && (this.progress.bestTime === null || this.winTime < this.progress.bestTime)) {
          this.progress.bestTime = this.winTime;
          newBest = true;
        }
      } else {
        this.score.losses += 1;
      }
      this.progress.wins = this.score.wins;
      this.progress.losses = this.score.losses;
      saveProgress(this.progress);
    }

    this.events.onHud?.();
    this.events.onRoundEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      time: this.winTime,
      shots: this.shots[LOCAL_SIDE],
      assisted: this.assisted || this.practice,
      best: newBest,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
    });
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, bestTime: null, wins: 0, losses: 0 };
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const best = Number(raw.bestTime);
    return {
      schema: SCHEMA,
      unlocked: Math.max(1, Math.floor(Number(raw.unlocked) || 1)),
      bestTime: Number.isFinite(best) && best > 0 ? best : null,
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
