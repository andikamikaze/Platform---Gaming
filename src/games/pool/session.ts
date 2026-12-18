/*
 * Pool campaign session: level flow, shot resolution, AI turns, cheats and
 * progress. Rules/physics live in logic.ts; this file is the play state
 * around them. Progress uses the gamespace.v2 namespace (legacy keys are
 * intentionally ignored).
 */
import {
  BR,
  FOUL_MAX,
  H,
  H_STEP,
  POCKETS,
  PR,
  SPEED_MIN,
  SPEED_RANGE,
  W,
  WALL,
  clamp,
  findBestShot,
  groupLabel,
  groupOfSeat,
  inGroup,
  levelBalls,
  physicsStep,
  r2,
  type Ball,
  type BestShot,
  type PoolLevelData,
  type RandomFn,
  type Side,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.pool";
const SCHEMA = 1;

export type PoolMode = "solo" | "bot";
export type PoolPhase = "aim" | "shooting" | "over";
export type Tone = "" | "good" | "bad";

export interface PoolCheats {
  guide: boolean;
  slow: boolean;
  noFoul: boolean;
}

export type CheatKey = keyof PoolCheats;

export interface Shot {
  id: number;
  dx: number;
  dy: number;
  power: number;
  by: Side;
}

export interface PoolState {
  mode: PoolMode;
  level: number;
  turn: Side;
  phase: PoolPhase;
  seq: number;
  shot: Shot | null;
  balls: Ball[];
  fouls: [number, number];
  shots: [number, number];
  /** 0/1 for a player win, -1 for a solo rack loss. */
  winner: number | null;
  reason: string;
  msg: string;
  tone: Tone;
  shotLimit: number;
  foulLimit: number;
  levelName: string;
  generator: boolean;
}

export interface PoolRoundResult {
  level: number;
  name: string;
  won: boolean;
  campaignComplete: boolean;
  best: boolean;
  shots: number;
  fouls: number;
  reason: string;
  assisted: boolean;
}

export interface PoolEvents {
  onHud?: () => void;
  onEnd?: (result: PoolRoundResult) => void;
}

interface Sim {
  id: number;
  balls: Ball[];
  potted: number[];
  acc: number;
  steps: number;
  done: boolean;
}

interface PoolProgress {
  schema: number;
  unlocked: number;
  bestLevel: number;
  seenHelp: boolean;
}

export class PoolSession {
  state: PoolState;
  levelIndex: number;
  cheats: PoolCheats = { guide: false, slow: false, noFoul: false };
  sim: Sim | null = null;

  private progress: PoolProgress;
  private assisted = false;
  private cheated = false;
  private practice = false;
  private bestThisRound = false;
  private readonly events: PoolEvents;
  private readonly random: RandomFn;

  constructor(events: PoolEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.unlocked);
    // start() must not emit HUD/end events: the scene is not assigned yet.
    this.state = this.createRack("solo", this.levelIndex);
  }

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get endless(): boolean {
    return this.levelIndex > CAMPAIGN_LEVELS;
  }

  get canAim(): boolean {
    const s = this.state;
    if (s.winner !== null || s.phase !== "aim" || this.sim) return false;
    return s.mode === "solo" || s.turn === 0;
  }

  get needsAi(): boolean {
    const s = this.state;
    return s.mode === "bot" && s.phase === "aim" && s.turn === 1 && s.winner === null;
  }

  get simulating(): boolean {
    return this.state.phase === "shooting";
  }

  get currentBalls(): Ball[] {
    return this.sim ? this.sim.balls : this.state.balls;
  }

  start(mode: PoolMode, index = this.levelIndex): void {
    this.state = this.createRack(mode, index);
  }

  restart(): void {
    this.start(this.state.mode, this.levelIndex);
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts a brand-new run at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    this.saveProgress();
    this.cheats = { guide: false, slow: false, noFoul: false };
    this.start(this.state.mode, 1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.state.mode, this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Loads any level for practice; the run never saves progress or bests. */
  cheatLoad(index: number): void {
    this.start(this.state.mode, index);
    this.practice = true;
    this.cheated = true;
  }

  shoot(dx: number, dy: number, power: number, by: Side = 0): boolean {
    const s = this.state;
    if (s.phase !== "aim" || s.winner !== null || this.sim) return false;
    if (s.mode === "solo" ? by !== 0 : by !== s.turn) return false;
    const length = Math.hypot(dx, dy);
    if (!(length > 0.0001)) return false;
    if (!s.balls.some((ball) => ball.n === 0)) return false;
    const clamped = clamp(Number(power) || 0, 0.05, 1);
    s.seq += 1;
    const shot: Shot = { id: s.seq, dx: dx / length, dy: dy / length, power: clamped, by };
    s.shot = shot;
    s.shots[by] += 1;
    s.phase = "shooting";
    s.msg = "";
    s.tone = "";
    this.startSim(shot);
    this.events.onHud?.();
    return true;
  }

  /** Fixed-timestep physics; called from the scene's update loop. */
  advance(dtSeconds: number): void {
    const sim = this.sim;
    if (this.state.phase !== "shooting" || !sim || sim.done) return;
    const scale = this.cheats.slow ? 0.35 : 1;
    sim.acc += Math.min(0.05, Math.max(0, dtSeconds)) * scale;
    while (sim.acc >= H_STEP && !sim.done) {
      sim.acc -= H_STEP;
      sim.steps += 1;
      sim.balls = physicsStep(sim.balls, H_STEP, sim.potted);
      const moving = sim.balls.some((ball) => ball.vx !== 0 || ball.vy !== 0);
      if (!moving || sim.steps > 3600) sim.done = true;
    }
    if (sim.done) this.settle();
  }

  /** Bot turn: aim with the legacy solver plus level-scaled noise. */
  botShoot(): boolean {
    const s = this.state;
    if (!this.needsAi) return false;
    const group = groupOfSeat(1);
    const best = findBestShot(s.balls, group);
    const noise = Math.max(0.006, 0.05 - s.level * 0.006);
    let angle: number;
    let power: number;
    if (best) {
      angle = best.angle + (this.random() - 0.5) * 2 * noise;
      if (this.random() < 0.15) angle += (this.random() - 0.5) * 0.1;
      power = clamp(best.power * (0.92 + this.random() * 0.16), 0.05, 1);
    } else {
      const cue = s.balls.find((ball) => ball.n === 0);
      let targets = s.balls.filter((ball) => inGroup(ball.n, group));
      if (!targets.length) targets = s.balls.filter((ball) => ball.n === 8);
      if (!cue || !targets.length) return false;
      let target = targets[0];
      let nearest = Infinity;
      for (const ball of targets) {
        const distance = (ball.x - cue.x) ** 2 + (ball.y - cue.y) ** 2;
        if (distance < nearest) {
          nearest = distance;
          target = ball;
        }
      }
      if (!target) return false;
      angle = Math.atan2(target.y - cue.y, target.x - cue.x) + (this.random() - 0.5) * 0.06;
      power = 0.45 + this.random() * 0.2;
    }
    return this.shoot(Math.cos(angle), Math.sin(angle), power, 1);
  }

  /** Aim suggestion. Counts as assisted: it never saves a best level. */
  hint(): BestShot | null {
    if (!this.canAim) return null;
    const shot = findBestShot(this.state.balls, groupOfSeat(0));
    if (shot) this.assisted = true;
    return shot;
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    this.cheated = true;
    this.events.onHud?.();
    return this.cheats[key];
  }

  /** Cheat: pot one ball of your group (or the 8 when the group is clear). */
  cheatPot(): boolean {
    const s = this.state;
    if (s.phase !== "aim" || s.winner !== null || this.sim) return false;
    this.cheated = true;
    const group = groupOfSeat(0);
    const targets = s.balls.filter((ball) => inGroup(ball.n, group));
    let number: number;
    if (targets.length) {
      const best = findBestShot(s.balls, group);
      number = best ? best.targetN : (targets[0]?.n ?? 8);
    } else {
      number = 8;
    }
    s.balls = s.balls.filter((ball) => ball.n !== number);
    if (number === 8) {
      s.winner = 0;
      s.phase = "over";
      s.reason = "Won via cheat.";
      s.msg = "Level cleared!";
      s.tone = "good";
      if (!this.practice) {
        this.unlockNext();
        this.saveProgress();
      }
      this.events.onHud?.();
      this.events.onEnd?.(this.result());
      return true;
    }
    const left = s.balls.filter((ball) => inGroup(ball.n, group)).length;
    s.msg = `Cheat: ball ${number} potted.${left === 0 ? " Time for the 8-ball!" : ""}`;
    s.tone = "good";
    this.events.onHud?.();
    return true;
  }

  /** Cheat: clear your group and the 8-ball, winning instantly. */
  cheatWin(): boolean {
    const s = this.state;
    if (s.winner !== null || s.phase === "over") return false;
    this.cheated = true;
    s.balls = s.balls.filter((ball) => !inGroup(ball.n, groupOfSeat(0)) && ball.n !== 8);
    s.winner = 0;
    s.phase = "over";
    s.reason = "Won via cheat (instant win).";
    s.msg = s.mode === "solo" ? "Level cleared!" : "You win!";
    s.tone = "good";
    this.sim = null;
    if (!this.practice) {
      this.unlockNext();
      this.saveProgress();
    }
    this.events.onHud?.();
    this.events.onEnd?.(this.result());
    return true;
  }

  /** Cheat: clear the local player's foul count. */
  resetFouls(): void {
    this.cheated = true;
    this.state.fouls[0] = 0;
    this.state.msg = "Fouls reset (cheat).";
    this.state.tone = "";
    this.events.onHud?.();
  }

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress.seenHelp = true;
    this.saveProgress();
  }

  /* ------------------------------- internals ------------------------------- */

  private createRack(mode: PoolMode, level: number): PoolState {
    this.levelIndex = Math.max(1, Math.floor(level));
    const levelData: PoolLevelData = levelConfig(this.levelIndex, mode);
    const turn: Side = mode === "solo" ? 0 : this.random() < 0.5 ? 0 : 1;
    this.sim = null;
    this.assisted = false;
    this.cheated = false;
    this.practice = false;
    this.bestThisRound = false;
    const toss =
      mode === "solo"
        ? `${levelData.name} - clear your group, then the 8-ball. Shots: ${levelData.limits.shots}.`
        : `Toss: Player ${turn + 1} (${groupLabel(groupOfSeat(turn))}) starts. Shots: ${levelData.limits.shots}.`;
    return {
      mode,
      level: this.levelIndex,
      turn,
      phase: "aim",
      seq: 0,
      shot: null,
      balls: levelBalls(levelData),
      fouls: [0, 0],
      shots: [0, 0],
      winner: null,
      reason: "",
      msg: toss,
      tone: "",
      shotLimit: levelData.limits.shots,
      foulLimit: levelData.limits.fouls,
      levelName: levelData.name,
      generator: Boolean(levelData.generator),
    };
  }

  private startSim(shot: Shot): void {
    const list: Ball[] = this.state.balls.map((ball) => ({
      n: ball.n,
      x: ball.x,
      y: ball.y,
      vx: 0,
      vy: 0,
    }));
    const cue = list.find((ball) => ball.n === 0);
    if (!cue) {
      this.sim = null;
      return;
    }
    const speed = SPEED_MIN + shot.power * SPEED_RANGE;
    cue.vx = shot.dx * speed;
    cue.vy = shot.dy * speed;
    this.sim = { id: shot.id, balls: list, potted: [], acc: 0, steps: 0, done: false };
  }

  private respawnCue(list: Ball[]): void {
    let x = 120;
    let y = H / 2;
    let guard = 0;
    const free = (px: number, py: number): boolean =>
      list.every((ball) => (ball.x - px) ** 2 + (ball.y - py) ** 2 > (2 * BR + 4) ** 2) &&
      POCKETS.every((pocket) => (pocket.x - px) ** 2 + (pocket.y - py) ** 2 > (PR + BR + 6) ** 2);
    while (!free(x, y) && guard < 300) {
      guard += 1;
      x = WALL + BR + 6 + this.random() * (W / 2 - WALL);
      y = WALL + BR + 6 + this.random() * (H - 2 * WALL - 12);
    }
    list.push({ n: 0, x: r2(x), y: r2(y), vx: 0, vy: 0 });
  }

  private settle(): void {
    const sim = this.sim;
    const potted = sim ? sim.potted.slice() : [];
    const rest = sim ? sim.balls : this.state.balls;
    this.sim = null;
    const s = this.state;
    const by = s.shot ? s.shot.by : s.turn;
    const solo = s.mode === "solo";
    const group = groupOfSeat(by);
    s.balls = rest.map((ball) => ({ n: ball.n, x: r2(ball.x), y: r2(ball.y), vx: 0, vy: 0 }));
    s.shot = null;

    const cuePotted = potted.includes(0);
    const eight = potted.includes(8);
    const own = potted.filter((n) => inGroup(n, group)).length;
    const opp = potted.filter((n) => n !== 0 && n !== 8 && !inGroup(n, group)).length;
    const leftOwn = s.balls.filter((ball) => inGroup(ball.n, group)).length;

    let foul = false;
    let msg = "";
    let winner: number | null = null;
    let reason = "";
    if (cuePotted) {
      foul = true;
      msg = "Scratch! Cue ball potted.";
      this.respawnCue(s.balls);
    }
    if (solo && opp > 0) {
      foul = true;
      msg = `${msg ? `${msg} ` : ""}Stripes are blockers - foul.`;
    }
    if (this.cheats.noFoul) foul = false;
    if (foul) s.fouls[by] += 1;

    if (eight) {
      const leftBefore = leftOwn + own;
      if (leftBefore > 0) {
        winner = solo ? -1 : 1 - by;
        reason = "8-ball potted too early.";
      } else if (cuePotted) {
        winner = solo ? -1 : 1 - by;
        reason = "Scratch on the 8-ball.";
      } else {
        winner = by;
        reason = solo
          ? `Level ${s.level} cleared in ${s.shots[0]} shots.`
          : `Player ${by + 1} cleared their group and the 8-ball.`;
      }
    }

    const foulLimit = s.foulLimit || FOUL_MAX;
    if (winner === null && s.fouls[by] >= foulLimit) {
      winner = solo ? -1 : 1 - by;
      reason = `${foulLimit} fouls - rack lost.`;
    }

    const shotLimit = s.shotLimit || 99;
    if (winner === null) {
      if (solo && (s.shots[0] || 0) >= shotLimit) {
        winner = -1;
        reason = `Shot limit reached (${shotLimit}).`;
      } else if (!solo && (s.shots[0] || 0) >= shotLimit && (s.shots[1] || 0) >= shotLimit) {
        const left0 = s.balls.filter((ball) => inGroup(ball.n, groupOfSeat(0))).length;
        const left1 = s.balls.filter((ball) => inGroup(ball.n, groupOfSeat(1))).length;
        if (left0 !== left1) {
          winner = left0 < left1 ? 0 : 1;
          reason = "Shot limit - fewest balls left wins.";
        } else {
          winner = by;
          reason = "Shot limit - last turn wins.";
        }
      }
    }

    if (winner !== null) {
      s.winner = winner;
      s.phase = "over";
      s.reason = reason;
      s.msg = winner === -1 ? "Rack failed." : solo ? "Level cleared!" : `Player ${winner + 1} wins!`;
      s.tone = winner === 0 ? "good" : "bad";
      if (winner === 0) {
        const saveBest = solo && !this.assisted && !this.cheated;
        if (saveBest && s.level > this.progress.bestLevel) {
          this.progress.bestLevel = s.level;
          this.bestThisRound = true;
        }
        if (solo && !this.practice) this.unlockNext();
        if (!this.practice) this.saveProgress();
      }
    } else {
      s.phase = "aim";
      const keep = own > 0 && !foul;
      s.turn = solo ? 0 : keep ? by : ((1 - by) as Side);
      if (!msg) {
        if (own > 0) {
          msg = `Nice - ${own} ball${own === 1 ? "" : "s"} potted.${leftOwn === 0 ? " Group clear, go for the 8-ball!" : ""}`;
        } else if (opp > 0 && !solo) {
          msg = "Opponent's ball potted - turn passes.";
        } else {
          msg = "No ball potted.";
        }
      } else if (leftOwn === 0 && !eight) {
        msg += " Time for the 8-ball!";
      }
      s.msg = msg;
      s.tone = foul ? "bad" : own > 0 ? "good" : "";
    }

    this.events.onHud?.();
    if (winner !== null) this.events.onEnd?.(this.result());
  }

  private unlockNext(): void {
    this.progress.unlocked = Math.max(
      this.progress.unlocked,
      Math.min(CAMPAIGN_LEVELS + 999, this.levelIndex + 1),
    );
  }

  private result(): PoolRoundResult {
    const s = this.state;
    const won = s.winner === 0;
    return {
      level: s.level,
      name: s.levelName,
      won,
      campaignComplete: won && s.mode === "solo" && s.level === CAMPAIGN_LEVELS,
      best: this.bestThisRound,
      shots: s.shots[0],
      fouls: s.fouls[0],
      reason: s.reason,
      assisted: this.assisted || this.cheated,
    };
  }

  private saveProgress(): void {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(this.progress));
    } catch {
      /* storage blocked: progress stays in memory for this session */
    }
  }
}

export function clampLevel(value: number): number {
  const numeric = Number.isFinite(value) ? Math.floor(value) : 1;
  return Math.max(1, Math.min(CAMPAIGN_LEVELS + 999, numeric || 1));
}

export function freshProgress(): PoolProgress {
  return { schema: SCHEMA, unlocked: 1, bestLevel: 0, seenHelp: false };
}

export function loadProgress(): PoolProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<PoolProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestLevel: Math.max(0, Math.floor(Number(raw.bestLevel) || 0)),
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}
