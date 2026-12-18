/*
 * Carrom campaign session: level flow, scoring, AI hand-off, cheats and
 * progress. Physics and rules live in logic.ts; this file is the play state
 * around them. Progress uses the gamespace.v2 namespace only.
 */
import {
  BASE_Y,
  DT,
  POCKETS,
  POCKET_R,
  type AiAim,
  type Body,
  type CarromLevel,
  type CarromState,
  type RandomFn,
  type Side,
  aiAim,
  allStopped,
  clamp01,
  clampX,
  clearedCount,
  cloneCoins,
  isObjectiveMet,
  makeStriker,
  objectiveFailed,
  objectiveText,
  shotVel,
  stepPhysics,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.carrom";
const SCHEMA = 1;

export interface CarromCheats {
  assist: boolean;
  magnet: boolean;
  noFoul: boolean;
  slow: boolean;
  weakAI: boolean;
}

export type CheatKey = keyof CarromCheats;

export interface CarromProgress {
  schema: number;
  unlocked: number;
  bestScore: number;
  seenHelp: boolean;
}

export interface CarromRoundResult {
  level: number;
  name: string;
  won: boolean;
  campaignComplete: boolean;
  score: number;
  best: number;
  shotsUsed: number;
  shotsLimit: number | null;
  reason: "objective" | "duel" | "out-of-shots";
}

export interface CarromEvents {
  onHud?: () => void;
  onEnd?: (result: CarromRoundResult) => void;
  onPop?: (text: string, x: number, y: number) => void;
}

interface ShotSnapshot {
  o: number;
  q: number;
  s: boolean;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

export class CarromSession {
  levelIndex: number;
  level: CarromLevel;
  state: CarromState;
  cheats: CarromCheats = {
    assist: false,
    magnet: false,
    noFoul: false,
    slow: false,
    weakAI: false,
  };

  private progress: CarromProgress;
  private before: ShotSnapshot = { o: 0, q: 0, s: false };
  private acc = 0;
  private simTime = 0;
  private practice = false;
  private readonly events: CarromEvents;
  private readonly random: RandomFn;

  constructor(events: CarromEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.random = random;
    this.progress = loadProgress();
    this.levelIndex = clampLevel(this.progress.unlocked);
    this.level = levelConfig(this.levelIndex);
    // start() must not emit HUD/end events: the scene is not assigned yet.
    this.state = this.freshState(this.level);
  }

  get bestScore(): number {
    return this.progress.bestScore;
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get levelName(): string {
    return this.level.name;
  }

  get canAim(): boolean {
    return this.state.phase === "aim" && this.state.turn === "w" && !this.state.winner;
  }

  get simulating(): boolean {
    return this.state.phase === "sim";
  }

  get ended(): boolean {
    return this.state.phase === "over";
  }

  start(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.acc = 0;
    this.simTime = 0;
    this.state = this.freshState(this.level);
    this.practice = false;
  }

  /** Loads any level for practice; the run never saves progress or a best. */
  cheatJump(index: number): void {
    this.start(index);
    this.practice = true;
  }

  restart(): void {
    this.start(this.levelIndex);
    this.events.onHud?.();
  }

  /** Wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    this.progress = freshProgress();
    this.saveProgress();
    this.start(1);
    this.events.onHud?.();
  }

  next(): void {
    this.start(this.levelIndex + 1);
    this.events.onHud?.();
  }

  /** Slides the striker along the baseline while aiming. */
  slideStriker(x: number): void {
    if (!this.canAim) return;
    this.state.striker.x = clampX(x);
  }

  shoot(x: number, angle: number, power: number): boolean {
    if (!this.canAim) return false;
    if (!Number.isFinite(x) || !Number.isFinite(angle) || !Number.isFinite(power)) return false;
    this.strike(clampX(x), angle, clamp01(power));
    return true;
  }

  needsAi(): boolean {
    return this.state.phase === "aim" && this.state.turn === "b" && !this.state.winner;
  }

  /** The AI aims and shoots its black coin in one step; the scene owns the delay. */
  aiShoot(): boolean {
    if (!this.needsAi()) return false;
    const ai = this.level.ai;
    const err = this.cheats.weakAI ? 0.55 : ai ? ai.err : 0.07;
    const powMin = this.cheats.weakAI ? 0.3 : ai ? ai.powMin : 0.62;
    const powVar = this.cheats.weakAI ? 0.7 : ai ? ai.powVar : 0.38;
    const aim: AiAim | null = aiAim(this.state, this.random, err, powMin, powVar);
    const sx = aim ? aim.sx : 220;
    this.state.striker.x = sx;
    this.state.striker.y = BASE_Y.b;
    this.strike(sx, aim ? aim.angle : Math.PI / 2, aim ? aim.power : 0.8);
    return true;
  }

  /** Fixed-timestep physics. Called from the scene's update loop. */
  advance(dtSeconds: number): void {
    if (this.state.phase !== "sim") return;
    const scale = this.cheats.slow ? 0.45 : 1;
    this.acc += Math.min(0.05, Math.max(0, dtSeconds)) * scale;
    let guard = 0;
    while (this.acc >= DT && guard < 6) {
      stepPhysics(this.state, (body) => this.pocketRadiusFor(body));
      this.acc -= DT;
      this.simTime += DT;
      guard += 1;
    }
    if (guard >= 6) this.acc = 0;
    if (allStopped(this.state) || this.simTime > 9) {
      for (const body of [this.state.striker, ...this.state.coins]) {
        body.vx = 0;
        body.vy = 0;
      }
      this.resolveShot();
    }
  }

  toggleCheat(key: CheatKey): boolean {
    this.cheats[key] = !this.cheats[key];
    this.events.onHud?.();
    return this.cheats[key];
  }

  skipAiTurn(): boolean {
    if (!this.needsAi()) return false;
    this.state.turn = "w";
    this.state.turnId += 1;
    this.respawn("w");
    this.state.note = "Cheat \u00b7 AI turn skipped";
    this.events.onHud?.();
    return true;
  }

  pocketWhiteCheat(): boolean {
    if (!this.canAim) return false;
    const coin = this.state.coins.find((c) => !c.pocketed && c.color === "white");
    if (!coin) return false;
    let target: readonly [number, number] = POCKETS[0] ?? [30, 30];
    let nearest = Infinity;
    for (const pocket of POCKETS) {
      const distance = Math.hypot(coin.x - pocket[0], coin.y - pocket[1]);
      if (distance < nearest) {
        nearest = distance;
        target = pocket;
      }
    }
    coin.pocketed = true;
    coin.x = target[0];
    coin.y = target[1];
    this.state.scores.w += 100;
    this.events.onPop?.("+100", 220, 300);
    this.state.note = "Cheat - white pocketed";
    if (isObjectiveMet(this.state, this.level)) {
      this.state.winner = "w";
      this.state.phase = "over";
      this.state.campaignResult = "win";
      this.recordWin();
      this.events.onHud?.();
      this.events.onEnd?.(this.result("objective"));
      return true;
    }
    this.events.onHud?.();
    return true;
  }

  markHelpSeen(): void {
    if (this.progress.seenHelp) return;
    this.progress.seenHelp = true;
    this.saveProgress();
  }

  /* ------------------------------- internals ------------------------------- */

  private freshState(level: CarromLevel): CarromState {
    const turn: Side = level.turn === "b" ? "b" : "w";
    return {
      coins: cloneCoins(level.coins),
      striker: makeStriker(turn),
      turn,
      turnId: 0,
      phase: "aim",
      scores: { w: 0, b: 0 },
      winner: null,
      note: level.note || objectiveText(level),
      levelId: level.id,
      levelName: level.name,
      levelMode: level.mode,
      shotsUsed: 0,
      shotsLimit: level.shots == null ? null : Number(level.shots),
      objective: level.objective,
    };
  }

  private strike(x: number, angle: number, power: number): void {
    const striker = this.state.striker;
    striker.x = clampX(x);
    striker.y = BASE_Y[this.state.turn];
    const velocity = shotVel(angle, power);
    striker.vx = velocity.vx;
    striker.vy = velocity.vy;
    this.snapshotBefore();
    if (this.state.turn === "w") this.state.shotsUsed = (Number(this.state.shotsUsed) || 0) + 1;
    this.state.phase = "sim";
    this.state.note = "";
    this.acc = 0;
    this.simTime = 0;
    this.events.onHud?.();
  }

  private snapshotBefore(): void {
    const own = this.state.turn === "w" ? "white" : "black";
    this.before = {
      o: clearedCount(this.state.coins, own),
      q: this.state.coins.filter((coin) => coin.pocketed && coin.queen).length,
      s: this.state.striker.pocketed,
    };
  }

  private pocketRadiusFor(body: Body): number {
    return this.cheats.magnet && (body.queen || body.color === "white") ? 27 : POCKET_R;
  }

  private respawn(side: Side): void {
    const striker = this.state.striker;
    striker.pocketed = false;
    striker.vx = 0;
    striker.vy = 0;
    striker.x = 220;
    striker.y = BASE_Y[side];
  }

  private resolveShot(): void {
    const side = this.state.turn;
    const own = side === "w" ? "white" : "black";
    const name = side === "w" ? "White" : "Black";
    const now: ShotSnapshot = {
      o: clearedCount(this.state.coins, own),
      q: this.state.coins.filter((coin) => coin.pocketed && coin.queen).length,
      s: this.state.striker.pocketed,
    };
    const dOwn = now.o - this.before.o;
    const dQueen = now.q - this.before.q;
    const foul = now.s && !this.before.s;
    const ignoreFoul = this.cheats.noFoul && side === "w";
    let extra = false;
    if (dOwn > 0) {
      this.state.scores[side] += 100 * dOwn;
      this.events.onPop?.(`+${100 * dOwn}`, 220, side === "w" ? 300 : 140);
    }
    if (dQueen > 0) {
      this.state.scores[side] += 200;
      this.events.onPop?.("Queen +200", 220, side === "w" ? 278 : 162);
    }
    if (foul && !ignoreFoul) {
      this.state.scores[side] = Math.max(0, this.state.scores[side] - 50);
      this.state.note = `${name} foul -50`;
    } else if (dOwn + dQueen > 0) {
      extra = true;
      this.state.note = `${name}${dQueen > 0 ? " - queen +200" : ` +${100 * dOwn}`} - extra turn`;
    } else {
      this.state.note = `${name} - no pocket`;
    }
    if (foul && ignoreFoul) this.state.note += " - foul ignored";

    const level = this.level;
    const won = isObjectiveMet(this.state, level);
    const failed = !won && objectiveFailed(this.state, level);
    if (won) {
      this.state.winner = "w";
      this.state.phase = "over";
      this.state.campaignResult = "win";
      this.recordWin();
      this.events.onHud?.();
      this.events.onEnd?.(this.result("objective"));
      return;
    }
    if (failed) {
      this.state.winner = "b";
      this.state.phase = "over";
      this.state.campaignResult = "lose";
      this.state.note = "Out of shots";
      this.events.onHud?.();
      this.events.onEnd?.(this.result("out-of-shots"));
      return;
    }
    if (level.mode === "trick") {
      this.state.turn = "w";
      this.state.turnId += 1;
      this.respawn("w");
      this.state.phase = "aim";
      const left = (Number(level.shots) || 0) - (Number(this.state.shotsUsed) || 0);
      if (left >= 0) {
        this.state.note = `${this.state.note ? `${this.state.note} | ` : ""}${left} shot${left === 1 ? "" : "s"} left`;
      }
      this.events.onHud?.();
      return;
    }
    const wTotal = this.state.coins.filter((coin) => !coin.queen && coin.color === "white").length;
    const bTotal = this.state.coins.filter((coin) => !coin.queen && coin.color === "black").length;
    const wDone = wTotal > 0 && clearedCount(this.state.coins, "white") >= wTotal;
    const bDone = bTotal > 0 && clearedCount(this.state.coins, "black") >= bTotal;
    if (wDone || bDone) {
      const playerWon = wDone;
      this.state.winner = playerWon ? "w" : "b";
      this.state.phase = "over";
      this.state.campaignResult = playerWon ? "win" : "lose";
      if (playerWon) {
        this.recordWin();
      }
      this.events.onHud?.();
      this.events.onEnd?.(this.result("duel"));
      return;
    }
    if (!extra) this.state.turn = side === "w" ? "b" : "w";
    this.state.turnId += 1;
    this.respawn(this.state.turn);
    this.state.phase = "aim";
    this.events.onHud?.();
  }

  private recordWin(): void {
    if (this.practice) return;
    this.finishBest();
    this.unlockNext();
    this.saveProgress();
  }

  private finishBest(): void {
    this.progress.bestScore = Math.max(this.progress.bestScore, Number(this.state.scores.w) || 0);
  }

  private unlockNext(): void {
    this.progress.unlocked = Math.max(
      this.progress.unlocked,
      Math.min(CAMPAIGN_LEVELS + 999, this.levelIndex + 1),
    );
  }

  private result(reason: CarromRoundResult["reason"]): CarromRoundResult {
    return {
      level: this.levelIndex,
      name: this.level.name,
      won: this.state.campaignResult === "win",
      campaignComplete: this.state.campaignResult === "win" && this.levelIndex === CAMPAIGN_LEVELS,
      score: this.state.scores.w,
      best: this.progress.bestScore,
      shotsUsed: this.state.shotsUsed,
      shotsLimit: this.state.shotsLimit,
      reason,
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

export function freshProgress(): CarromProgress {
  return { schema: SCHEMA, unlocked: 1, bestScore: 0, seenHelp: false };
}

export function loadProgress(): CarromProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<CarromProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      unlocked: clampLevel(Number(raw.unlocked) || 1),
      bestScore: Math.max(0, Number(raw.bestScore) || 0),
      seenHelp: Boolean(raw.seenHelp),
    };
  } catch {
    return freshProgress();
  }
}
